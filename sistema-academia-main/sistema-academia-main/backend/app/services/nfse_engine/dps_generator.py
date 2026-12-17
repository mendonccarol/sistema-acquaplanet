import re
import gzip
import base64
from datetime import datetime
from decimal import Decimal
from typing import Dict, Any
import xml.etree.ElementTree as ET

from app.services.nfse_engine.validation import (
    clean_cpf,
    validate_amount,
    validate_competence,
    EXPECTED_CTRIBNAC,
    SAO_GONCALO_IBGE
)

def build_dps_id(c_loc_emi: str, cnpj: str, serie: str, n_dps: int) -> str:
    """
    Gera o identificador oficial do elemento infDPS conforme o manual do SNNFSE.
    Formato: DPS + cLocEmi (7) + tpInsc (1=CNPJ) + CNPJ (14) + serie (5) + nDPS (15)
    Total: 45 caracteres.
    """
    loc = re.sub(r"\D", "", c_loc_emi).zfill(7)[:7]
    clean_cnpj = re.sub(r"\D", "", cnpj).zfill(14)[:14]
    clean_serie = re.sub(r"\D", "", str(serie)).zfill(5)[:5]
    clean_ndps = str(n_dps).zfill(15)[:15]
    
    return f"DPS{loc}1{clean_cnpj}{clean_serie}{clean_ndps}"

def sanitize_xml_text(text: str) -> str:
    """Remove caracteres de controle proibidos em XML e sanitiza entidades básicas."""
    if not text:
        return ""
    # Permite caracteres imprimíveis e acentuação padrão
    cleaned = re.sub(r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]", "", text)
    return cleaned.strip()

def generate_dps_xml(
    company_config: Dict[str, Any],
    student_data: Dict[str, Any],
    competence: str,
    amount: Decimal,
    dps_number: int,
    dps_series: str = "1",
    service_description: str = None,
    is_production: bool = False
) -> Dict[str, Any]:
    """
    Gera o XML da DPS em conformidade com o padrão nacional da NFS-e.
    Retorna um dicionário contendo o XML em string, o Id da DPS e os metadados.
    """
    # 1. Validações preliminares
    cpf = clean_cpf(student_data.get("cpf", ""))
    student_name = sanitize_xml_text(student_data.get("name", ""))
    c_loc_emi = re.sub(r"\D", "", company_config.get("ibge_city_code", SAO_GONCALO_IBGE))
    cnpj = re.sub(r"\D", "", company_config.get("cnpj", ""))
    
    ctribnac_raw = company_config.get("default_ctribnac", EXPECTED_CTRIBNAC)
    ctribnac = re.sub(r"\D", "", ctribnac_raw).zfill(6)[:6]
    
    if not service_description:
        service_description = (
            f"Prestação de serviços de atividades físicas, musculação e natação - "
            f"Competência {competence} - Aluno: {student_name}"
        )
    service_description = sanitize_xml_text(service_description)
    
    tp_amb = "1" if is_production else "2" # 1 = Produção, 2 = Produção Restrita (Homologação)
    dh_emi = datetime.now().astimezone().strftime("%Y-%m-%dT%H:%M:%S%z")
    # Formata timezone para +HH:MM ou -HH:MM
    if len(dh_emi) > 2 and dh_emi[-2] != ":":
        dh_emi = dh_emi[:-2] + ":" + dh_emi[-2:]
        
    comp_date = f"{competence}-01" if len(competence) == 7 else competence
    
    # Monta Id oficial da DPS
    dps_id = build_dps_id(c_loc_emi, cnpj, dps_series, dps_number)
    
    # 2. Construção da árvore XML
    # Namespace oficial do Sistema Nacional da NFS-e
    ns = "http://www.sped.fazenda.gov.br/nfse"
    dps_elem = ET.Element("DPS", xmlns=ns, versao="1.00")
    inf_dps = ET.SubElement(dps_elem, "infDPS", Id=dps_id)
    
    # Dados de controle
    ET.SubElement(inf_dps, "tpAmb").text = tp_amb
    ET.SubElement(inf_dps, "dhEmi").text = dh_emi
    ET.SubElement(inf_dps, "verAplic").text = "AcquaPlanet-NFS-e-1.0"
    ET.SubElement(inf_dps, "serie").text = str(dps_series)
    ET.SubElement(inf_dps, "nDPS").text = str(dps_number)
    ET.SubElement(inf_dps, "dCompet").text = comp_date
    ET.SubElement(inf_dps, "tpEmit").text = "1" # 1 = Prestador
    ET.SubElement(inf_dps, "cLocEmi").text = c_loc_emi
    
    # Prestador
    prest = ET.SubElement(inf_dps, "prest")
    ET.SubElement(prest, "CNPJ").text = cnpj
    
    # Tomador (Pessoa Física)
    toma = ET.SubElement(inf_dps, "toma")
    ET.SubElement(toma, "CPF").text = cpf
    ET.SubElement(toma, "xNome").text = student_name
    
    # Serviço prestado (Ordem rigorosa de tags exigida pelo XSD nacional)
    serv = ET.SubElement(inf_dps, "serv")
    loc_prest = ET.SubElement(serv, "locPrest")
    ET.SubElement(loc_prest, "cLocPrestacao").text = c_loc_emi
    
    c_serv = ET.SubElement(serv, "cServ")
    ET.SubElement(c_serv, "cTribNac").text = ctribnac
    ET.SubElement(c_serv, "xDescServ").text = service_description
    
    # Valores e Tributação
    valores = ET.SubElement(inf_dps, "valores")
    v_serv_prest = ET.SubElement(valores, "vServPrest")
    ET.SubElement(v_serv_prest, "vServ").text = f"{amount:.2f}"
    
    trib = ET.SubElement(valores, "trib")
    trib_mun = ET.SubElement(trib, "tribMun")
    ET.SubElement(trib_mun, "tribISSQN").text = "1" # 1 = Operação tributável
    ET.SubElement(trib_mun, "tpRetISSQN").text = "1" # 1 = Não retido
    
    xml_declaration = '<?xml version="1.0" encoding="UTF-8"?>\n'
    xml_body = ET.tostring(dps_elem, encoding="utf-8").decode("utf-8")
    full_xml = xml_declaration + xml_body
    
    return {
        "dps_id": dps_id,
        "dps_series": str(dps_series),
        "dps_number": dps_number,
        "xml_content": full_xml,
        "student_name": student_name,
        "student_cpf": cpf,
        "amount": amount,
        "competence": competence,
        "dh_emi": dh_emi
    }

def compress_and_encode_dps(xml_string: str) -> str:
    """
    Compacta a DPS em GZip e converte em Base64, 
    formato exigido pelo endpoint REST da Sefin Nacional (POST /dps).
    """
    xml_bytes = xml_string.encode("utf-8")
    compressed = gzip.compress(xml_bytes)
    encoded = base64.b64encode(compressed).decode("ascii")
    return encoded
