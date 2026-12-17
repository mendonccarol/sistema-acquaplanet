import re
from decimal import Decimal, InvalidOperation
from datetime import datetime
import hashlib
from typing import Tuple, Optional

# Código de tributação nacional informado pelo responsável pelo negócio
EXPECTED_CTRIBNAC = "06.04.01"
SAO_GONCALO_IBGE = "3304904"

def clean_cpf(cpf: str) -> str:
    """Remove caracteres não numéricos do CPF."""
    if not cpf:
        return ""
    return re.sub(r"\D", "", cpf)

def mask_cpf(cpf: str) -> str:
    """Mascara o CPF para exibição segura: 123.***.***-45."""
    nums = clean_cpf(cpf)
    if len(nums) != 11:
        return cpf or ""
    return f"{nums[:3]}.***.***-{nums[-2:]}"

def validate_cpf(cpf: str) -> Tuple[bool, str]:
    """
    Valida CPF utilizando o algoritmo oficial dos dígitos verificadores (módulo 11).
    Retorna (is_valid, error_message).
    """
    nums = clean_cpf(cpf)
    if not nums:
        return False, "CPF não informado"
    if len(nums) != 11:
        return False, f"CPF deve conter exatamente 11 dígitos numéricos (encontrados {len(nums)})"
    
    # Bloqueia sequências de dígitos repetidos conhecidos (ex: 111.111.111-11)
    if nums in [str(i) * 11 for i in range(10)]:
        return False, "CPF inválido (dígitos repetidos não permitidos)"
    
    # Primeiro dígito verificador
    soma = sum(int(nums[i]) * (10 - i) for i in range(9))
    resto = soma % 11
    d1 = 0 if resto < 2 else 11 - resto
    if d1 != int(nums[9]):
        return False, "Dígito verificador do CPF inválido (primeiro dígito incorreto)"
    
    # Segundo dígito verificador
    soma = sum(int(nums[i]) * (11 - i) for i in range(10))
    resto = soma % 11
    d2 = 0 if resto < 2 else 11 - resto
    if d2 != int(nums[10]):
        return False, "Dígito verificador do CPF inválido (segundo dígito incorreto)"
        
    return True, ""

def validate_amount(amount: any) -> Tuple[bool, Decimal, str]:
    """
    Valida valores monetários garantindo precisão decimal estrita (nunca float puro).
    Retorna (is_valid, decimal_value, error_message).
    """
    if amount is None:
        return False, Decimal("0.00"), "Valor monetário não pode ser nulo"
    
    try:
        # Converte para string antes de Decimal se vier numérico
        if isinstance(amount, (float, int)):
            dec_str = f"{amount:.2f}"
        else:
            dec_str = str(amount).strip().replace("R$", "").replace(" ", "").replace(",", ".")
            
        val = Decimal(dec_str).quantize(Decimal("0.01"))
        
        if val <= Decimal("0.00"):
            return False, val, "O valor da prestação deve ser estritamente positivo (maior que zero)"
            
        return True, val, ""
    except (InvalidOperation, ValueError, TypeError) as e:
        return False, Decimal("0.00"), f"Valor monetário inválido: {e}"

def validate_competence(competence: str) -> Tuple[bool, str, str]:
    """
    Valida a competência no formato YYYY-MM.
    Retorna (is_valid, formatted_competence, error_message).
    """
    if not competence:
        return False, "", "Competência não informada"
    
    comp_clean = competence.strip()
    match = re.match(r"^(\d{4})-(\d{2})$", comp_clean)
    if not match:
        return False, "", "Formato de competência inválido. Utilize o formato AAAA-MM (ex: 2026-10)"
    
    year, month = int(match.group(1)), int(match.group(2))
    if not (1 <= month <= 12):
        return False, "", f"Mês de competência inválido: {month:02d}. Deve estar entre 01 e 12."
    if not (2020 <= year <= 2050):
        return False, "", f"Ano de competência fora do intervalo razoável: {year}."
        
    return True, f"{year:04d}-{month:02d}", ""

def validate_ctribnac(code: str) -> Tuple[bool, str, bool]:
    """
    Valida código de tributação nacional.
    Preserva '06.04.01' como padrão da academia.
    Retorna (is_valid, message, has_divergence_alert).
    """
    if not code:
        return False, "Código de tributação nacional não informado", True
    
    code_clean = code.strip()
    # Padrão oficial nacional: 6 ou 7 dígitos separados por ponto ou diretos (ex: 06.04.01)
    normalized = re.sub(r"\D", "", code_clean)
    if len(normalized) != 6:
        return False, f"Código de tributação deve conter 6 dígitos (encontrados {len(normalized)})", True
    
    formatted = f"{normalized[:2]}.{normalized[2:4]}.{normalized[4:6]}"
    
    if formatted != EXPECTED_CTRIBNAC:
        return True, (
            f"Alerta de divergência: O código informado '{formatted}' difere do código padrão homologado "
            f"da academia ('{EXPECTED_CTRIBNAC}' - Natação, Musculação e Ginástica). "
            f"Confirmação explícita do responsável fiscal é obrigatória."
        ), True
        
    return True, "Código de tributação nacional 06.04.01 validado com sucesso.", False

def validate_city_ibge(code: str) -> Tuple[bool, str]:
    """Valida o código de município IBGE (7 dígitos)."""
    if not code:
        return False, "Código de município IBGE não informado"
    nums = re.sub(r"\D", "", code)
    if len(nums) != 7:
        return False, f"Código IBGE deve conter exatamente 7 dígitos (encontrados {len(nums)})"
    return True, nums

def generate_idempotency_key(company_cnpj: str, transaction_id: str, competence: str) -> str:
    """
    Gera chave de idempotência determinística e única para impedir fisicamente 
    qualquer duplicidade de emissão no banco de dados.
    """
    raw = f"{company_cnpj}_{transaction_id}_{competence}".strip()
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()
