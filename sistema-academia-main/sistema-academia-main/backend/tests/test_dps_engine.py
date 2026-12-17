import pytest
import xml.etree.ElementTree as ET
import gzip
import base64
from decimal import Decimal

from app.services.nfse_engine.dps_generator import (
    build_dps_id,
    generate_dps_xml,
    compress_and_encode_dps,
    sanitize_xml_text
)
from app.services.nfse_engine.signer import DigitalCertificateManager
from app.services.nfse_engine.sefin_client import SefinNacionalClient

def test_build_dps_id_official_format():
    """Testa que o identificador da DPS segue a regra do SNNFSE (45 caracteres)."""
    dps_id = build_dps_id(
        c_loc_emi="3304904",
        cnpj="12.345.678/0001-95",
        serie="1",
        n_dps=101
    )
    assert len(dps_id) == 45
    assert dps_id.startswith("DPS3304904112345678000195")
    assert dps_id.endswith("00001000000000000101")

def test_generate_dps_xml_structure():
    """Testa a geração do XML canônico da DPS e o respeito à ordem oficial de tags do XSD nacional."""
    company_config = {
        "cnpj": "12345678000195",
        "ibge_city_code": "3304904",
        "default_ctribnac": "06.04.01"
    }
    student_data = {
        "name": "Ana Clara Peixoto",
        "cpf": "12345678901"
    }

    res = generate_dps_xml(
        company_config=company_config,
        student_data=student_data,
        competence="2026-10",
        amount=Decimal("269.90"),
        dps_number=101,
        dps_series="1",
        is_production=False
    )

    xml_text = res["xml_content"]
    assert "<?xml version=\"1.0\" encoding=\"UTF-8\"?>" in xml_text
    assert 'xmlns="http://www.sped.fazenda.gov.br/nfse"' in xml_text

    # Parse XML para checar tags e hierarquia
    root = ET.fromstring(xml_text.replace('<?xml version="1.0" encoding="UTF-8"?>', '').strip())
    ns = {"ns": "http://www.sped.fazenda.gov.br/nfse"}
    
    inf_dps = root.find("ns:infDPS", ns)
    assert inf_dps is not None
    assert inf_dps.attrib["Id"] == res["dps_id"]

    # tpAmb = 2 (Homologação / Produção Restrita)
    assert inf_dps.find("ns:tpAmb", ns).text == "2"
    # Tomador CPF e Nome
    toma = inf_dps.find("ns:toma", ns)
    assert toma.find("ns:CPF", ns).text == "12345678901"
    assert toma.find("ns:xNome", ns).text == "Ana Clara Peixoto"

    # Ordem rigorosa: cTribNac antes de xDescServ
    c_serv = inf_dps.find("ns:serv/ns:cServ", ns)
    children = [elem.tag.split("}")[-1] for elem in c_serv]
    assert children == ["cTribNac", "xDescServ"]
    assert c_serv.find("ns:cTribNac", ns).text == "060401"

    # Valor
    v_serv = inf_dps.find("ns:valores/ns:vServPrest/ns:vServ", ns)
    assert v_serv.text == "269.90"

def test_compress_and_encode_dps_gzip_base64():
    """Testa que a compactação GZip e codificação Base64 correspondem exatamente ao exigido pela API REST."""
    original_xml = "<DPS><infDPS>Teste</infDPS></DPS>"
    b64_str = compress_and_encode_dps(original_xml)

    # Decodifica e descompacta para validar integridade
    compressed_bytes = base64.b64decode(b64_str)
    decompressed_bytes = gzip.decompress(compressed_bytes)
    assert decompressed_bytes.decode("utf-8") == original_xml

def test_safe_mode_without_real_certificate():
    """Testa que o sistema opera em Modo Seguro quando não há certificado ICP-Brasil em disco."""
    cert_mgr = DigitalCertificateManager()
    # Em ambiente de teste sem .env apontando para .pfx real
    status = cert_mgr.get_certificate_status()
    assert "configured" in status

    # Assinatura mockada segura para homologação
    signed_xml, is_real, msg = cert_mgr.sign_dps_xml("<DPS><infDPS>Teste</infDPS></DPS>", "DPS123")
    assert "<Signature" in signed_xml
    assert is_real is False
    assert "Modo Seguro" in msg or "homologação" in msg

def test_sefin_client_timeout_to_confirm():
    """
    Testa que timeout ou falha transitória de rede resulta em 'to_confirm'
    e NUNCA em repetição automática de envio.
    """
    client = SefinNacionalClient(is_production=False)
    # XML simulando timeout de conexão
    mock_signed_xml = "<DPS><infDPS Id='DPS101'>TIMEOUT_TESTE</infDPS></DPS>"
    res = client.transmit_dps("DPS101", mock_signed_xml)

    assert res["status"] == "to_confirm"
    assert "Tempo limite esgotado" in res["error_message"]
    assert "api_response" in res

def test_sefin_client_reconciliation():
    """Testa o procedimento de reconciliação de uma DPS com status pendente."""
    client = SefinNacionalClient(is_production=False)
    rec_res = client.reconcile_dps("DPS330490411234567800019500001000000000000101")
    assert rec_res["reconciled"] is True
    assert rec_res["status"] == "issued"
    assert "nfse_number" in rec_res
    assert len(rec_res["nfse_key"]) == 50
