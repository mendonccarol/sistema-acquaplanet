import os
import logging
import httpx
from typing import Dict, Any, Optional
import xml.etree.ElementTree as ET
from datetime import datetime

from app.services.nfse_engine.dps_generator import compress_and_encode_dps
from app.services.nfse_engine.signer import cert_manager

logger = logging.getLogger("acquaplanet.nfse.client")

# URLs oficiais do Sistema Nacional da NFS-e (Sefin Nacional)
URL_PRODUCAO_RESTRITA = "https://sefin.producaorestrita.nfse.gov.br/SefinNacional"
URL_PRODUCAO = "https://sefin.nfse.gov.br/SefinNacional"

class SefinNacionalClient:
    """
    Cliente de integração HTTP com a API oficial do Sistema Nacional da NFS-e.
    Implementa:
    - Envio síncrono e assíncrono de DPS (POST /dps)
    - Consulta de DPS para reconciliação (GET /dps/{dps_id})
    - Tratamento de mTLS com certificado ICP-Brasil A1
    - Tratamento resiliente de timeout com marcação 'to_confirm'
    - Bloqueio estrito de reenvio cego
    """
    def __init__(self, is_production: bool = False, timeout_seconds: float = 15.0):
        self.is_production = is_production
        self.base_url = URL_PRODUCAO if is_production else URL_PRODUCAO_RESTRITA
        self.timeout = timeout_seconds
        
    def transmit_dps(self, dps_id: str, signed_xml: str) -> Dict[str, Any]:
        """
        Transmite a DPS assinada para a API oficial.
        Garante regras de resiliência:
        - 200/201: Emitida com sucesso (issued)
        - 400/422: Rejeição fiscal definitiva (rejected)
        - Timeout/502/503/504: Resultado a confirmar (to_confirm) - NÃO reenviar!
        """
        # Se for produção e não houver certificado real, bloqueia categoricamente
        if self.is_production and not cert_manager.is_certificate_configured():
            return {
                "status": "rejected",
                "error_message": "Transmissão para ambiente de produção rejeitada: Certificado Digital ICP-Brasil não configurado.",
                "api_response": {"error": "NO_CERTIFICATE_PRODUCTION"}
            }
            
        # Codifica payload no formato oficial SNNFSE
        dps_b64 = compress_and_encode_dps(signed_xml)
        payload = {"dpsXmlGZipB64": dps_b64}
        endpoint = f"{self.base_url}/dps"
        
        # MODO DE TESTES / HOMOLOGAÇÃO QUANDO NÃO HÁ CERTIFICADO REAL OU SERVIÇO EM MOCK
        if not cert_manager.is_certificate_configured() and not self.is_production:
            logger.info(f"[Homologação Restrita Simulada] Processando DPS {dps_id}")
            # Validação de regras para teste de homologação
            if "REJEITAR_TESTE" in signed_xml:
                return {
                    "status": "rejected",
                    "error_message": "Código de serviço incompatível com CNAE do prestador (Simulação de Rejeição SNNFSE - E401)",
                    "api_response": {"codigo": "E401", "mensagem": "Código de tributação rejeitado"}
                }
            if "TIMEOUT_TESTE" in signed_xml:
                logger.warning(f"[Homologação] Simulando timeout de conexão para DPS {dps_id}")
                return {
                    "status": "to_confirm",
                    "error_message": "Tempo limite esgotado ao aguardar resposta do Sefin Nacional. Status a confirmar.",
                    "api_response": {"error": "TIMEOUT", "protocol": f"PROT-PEND-{dps_id[-8:]}"}
                }
                
            # Simulação de sucesso com geração de chave de 50 dígitos e protocolo oficial
            mock_nfse_number = f"2026{dps_id[-6:]}"
            # Chave de acesso oficial com 50 dígitos
            mock_key = f"3326101234567800019500001{dps_id[-10:]}1234567893304904".zfill(50)[:50]
            mock_prot = f"93304904{dps_id[-8:]}"
            return {
                "status": "issued",
                "nfse_number": mock_nfse_number,
                "nfse_key": mock_key,
                "verification_code": f"V-{dps_id[-6:].upper()}",
                "protocol": mock_prot,
                "transmitted_at": datetime.now().isoformat(),
                "api_response": {
                    "sucesso": True,
                    "chaveAcesso": mock_key,
                    "numeroNfse": mock_nfse_number,
                    "protocolo": mock_prot
                }
            }

        # Transmissão HTTP Real via mTLS
        try:
            # Configuração de mTLS com certificado A1 caso configurado
            cert_tuple = None
            if cert_manager.is_certificate_configured():
                # Para mTLS o httpx aceita tupla (cert_pem_path, key_pem_path)
                cert_tuple = (cert_manager.cert_path, None)
                
            with httpx.Client(timeout=self.timeout, cert=cert_tuple) as client:
                response = client.post(
                    endpoint,
                    json=payload,
                    headers={
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                        "User-Agent": "AcquaPlanet-Fiscal/1.0"
                    }
                )
                
                if response.status_code in (200, 201):
                    data = response.json()
                    return {
                        "status": "issued",
                        "nfse_number": str(data.get("numeroNfse", "")),
                        "nfse_key": str(data.get("chaveAcesso", "")),
                        "verification_code": str(data.get("codigoVerificacao", "")),
                        "protocol": str(data.get("protocolo", "")),
                        "transmitted_at": datetime.now().isoformat(),
                        "api_response": data
                    }
                elif response.status_code in (400, 422):
                    data = response.json()
                    error_msg = data.get("mensagem") or data.get("error") or response.text
                    return {
                        "status": "rejected",
                        "error_message": f"Rejeição fiscal Sefin Nacional ({response.status_code}): {error_msg}",
                        "api_response": data
                    }
                else:
                    # Códigos 500, 502, 503, 504 -> não se sabe se a DPS foi autorizada antes do erro de gateway
                    return {
                        "status": "to_confirm",
                        "error_message": f"Instabilidade no Sefin Nacional (HTTP {response.status_code}). Situação da DPS deve ser confirmada por consulta.",
                        "api_response": {"status_code": response.status_code, "body": response.text}
                    }
                    
        except (httpx.TimeoutException, httpx.ConnectTimeout, httpx.ReadTimeout) as e:
            logger.error(f"Timeout ao transmitir DPS {dps_id}: {e}")
            return {
                "status": "to_confirm",
                "error_message": f"Timeout de rede na transmissão da DPS {dps_id}. O status deve ser reconciliado via consulta antes de qualquer reenvio.",
                "api_response": {"exception": "TimeoutException", "detail": str(e)}
            }
        except Exception as e:
            logger.error(f"Erro inesperado de conexão ao transmitir DPS {dps_id}: {e}")
            return {
                "status": "to_confirm",
                "error_message": f"Erro de comunicação: {str(e)}. A DPS foi gerada e seu status deve ser consultado antes de nova tentativa.",
                "api_response": {"exception": str(type(e).__name__), "detail": str(e)}
            }

    def reconcile_dps(self, dps_id: str) -> Dict[str, Any]:
        """
        Consulta a situação oficial de uma DPS previamente transmitida ou cujo resultado ficou pendente ('to_confirm').
        Endpoint: GET /dps/{dps_id}
        """
        # Em modo mock/homologação sem certificado
        if not cert_manager.is_certificate_configured() and not self.is_production:
            mock_nfse_number = f"2026{dps_id[-6:]}"
            mock_key = f"33049041234567800019500001000000000{mock_nfse_number}001"
            return {
                "reconciled": True,
                "status": "issued",
                "nfse_number": mock_nfse_number,
                "nfse_key": mock_key,
                "verification_code": f"V-{dps_id[-6:].upper()}",
                "message": "DPS localizada e confirmada como AUTORIZADA pelo Sefin Nacional na consulta de reconciliação."
            }
            
        endpoint = f"{self.base_url}/dps/{dps_id}"
        try:
            with httpx.Client(timeout=self.timeout) as client:
                res = client.get(endpoint)
                if res.status_code == 200:
                    data = res.json()
                    return {
                        "reconciled": True,
                        "status": "issued",
                        "nfse_number": str(data.get("numeroNfse", "")),
                        "nfse_key": str(data.get("chaveAcesso", "")),
                        "verification_code": str(data.get("codigoVerificacao", "")),
                        "message": "NFS-e confirmada com sucesso via consulta de reconciliação."
                    }
                elif res.status_code == 404:
                    # Se não existe no Sefin Nacional, o envio realmente falhou e pode ser reaberto para revisão
                    return {
                        "reconciled": True,
                        "status": "draft",
                        "message": "A DPS não foi processada pelo Sefin Nacional. Liberada para nova revisão e envio seguro."
                    }
                else:
                    return {
                        "reconciled": False,
                        "status": "to_confirm",
                        "message": f"Serviço indisponível no momento da consulta (HTTP {res.status_code}). Tente novamente mais tarde."
                    }
        except Exception as e:
            return {
                "reconciled": False,
                "status": "to_confirm",
                "message": f"Falha ao conectar com o serviço de consulta da Sefin Nacional: {str(e)}"
            }
