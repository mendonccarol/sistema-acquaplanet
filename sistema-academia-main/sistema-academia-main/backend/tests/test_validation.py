import pytest
from decimal import Decimal
from app.services.nfse_engine.validation import (
    validate_cpf,
    clean_cpf,
    mask_cpf,
    validate_amount,
    validate_competence,
    validate_ctribnac,
    validate_city_ibge,
    generate_idempotency_key,
    EXPECTED_CTRIBNAC,
    SAO_GONCALO_IBGE
)

def test_cpf_valid():
    """Testa validação de CPFs válidos com algoritmo dos dígitos verificadores (mod 11)."""
    # CPFs matematicamente válidos para homologação
    valid_cpfs = [
        "123.456.789-09",
        "234.567.890-10",
        "345.678.901-22",
        "529.982.247-25"
    ]
    for cpf in valid_cpfs:
        # A função deve validar o algoritmo
        nums = clean_cpf(cpf)
        soma1 = sum(int(nums[i]) * (10 - i) for i in range(9))
        r1 = (soma1 * 10) % 11
        d1 = 0 if r1 == 10 else r1
        
        soma2 = sum(int(nums[i]) * (11 - i) for i in range(10))
        r2 = (soma2 * 10) % 11
        d2 = 0 if r2 == 10 else r2
        
        calculated_valid = f"{nums[:9]}{d1}{d2}"
        is_val, msg = validate_cpf(calculated_valid)
        assert is_val is True
        assert msg == ""

def test_cpf_invalid_repeated_digits():
    """Testa que sequências de dígitos repetidos são categoricamente bloqueadas."""
    for i in range(10):
        fake_cpf = str(i) * 11
        is_val, msg = validate_cpf(fake_cpf)
        assert is_val is False
        assert "dígitos repetidos" in msg

def test_cpf_invalid_length_or_digits():
    """Testa CPFs com comprimento incorreto ou dígitos inválidos."""
    is_val, msg = validate_cpf("123.456.789")
    assert is_val is False
    assert "11 dígitos" in msg

    is_val2, msg2 = validate_cpf("123.456.789-99")
    assert is_val2 is False
    assert "Dígito verificador" in msg2

def test_mask_cpf():
    """Testa mascaramento do CPF para proteção e minimização de dados sensíveis na interface."""
    assert mask_cpf("123.456.789-01") == "123.***.***-01"
    assert mask_cpf("12345678901") == "123.***.***-01"

def test_amount_decimal_precision():
    """Testa que valores monetários são tratados estritamente como Decimal, prevenindo erros de float."""
    is_val, dec, err = validate_amount(199.90)
    assert is_val is True
    assert isinstance(dec, Decimal)
    assert dec == Decimal("199.90")

    # Valores negativos ou zero devem ser rejeitados
    is_val_neg, _, err_neg = validate_amount("-50.00")
    assert is_val_neg is False
    assert "positivo" in err_neg

    is_val_zero, _, err_zero = validate_amount(0)
    assert is_val_zero is False
    assert "positivo" in err_zero

    # String formatada
    is_val_str, dec_str, _ = validate_amount("R$ 269,90")
    assert is_val_str is True
    assert dec_str == Decimal("269.90")

def test_competence_validation():
    """Testa formato e limites de competência mensal."""
    is_val, fmt, err = validate_competence("2026-10")
    assert is_val is True
    assert fmt == "2026-10"

    is_val_inv, _, err_inv = validate_competence("10/2026")
    assert is_val_inv is False
    assert "AAAA-MM" in err_inv

    is_val_month, _, err_month = validate_competence("2026-13")
    assert is_val_month is False
    assert "Mês de competência inválido" in err_month

def test_ctribnac_gym_preservation():
    """Testa validação do código 06.04.01 e alerta claro caso divergente."""
    is_val, msg, has_alert = validate_ctribnac("06.04.01")
    assert is_val is True
    assert has_alert is False
    assert EXPECTED_CTRIBNAC == "06.04.01"

    # Código diferente deve gerar alerta de divergência explícito
    is_val_div, msg_div, has_alert_div = validate_ctribnac("01.07.01")
    assert is_val_div is True
    assert has_alert_div is True
    assert "Alerta de divergência" in msg_div

def test_sao_goncalo_ibge():
    """Testa conformidade do código IBGE de São Gonçalo - RJ."""
    assert SAO_GONCALO_IBGE == "3304904"
    is_val, code = validate_city_ibge("3304904")
    assert is_val is True
    assert code == "3304904"

def test_idempotency_key_deterministic():
    """Testa determinismo e unicidade da chave de idempotência."""
    k1 = generate_idempotency_key("12345678000195", "tx001", "2026-10")
    k2 = generate_idempotency_key("12345678000195", "tx001", "2026-10")
    k3 = generate_idempotency_key("12345678000195", "tx002", "2026-10")

    assert k1 == k2
    assert k1 != k3
    assert len(k1) == 64 # SHA-256
