import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.data.mock_data import NFSE_BATCHES, NFSE_ITEMS

client = TestClient(app)

def test_admin_access_required():
    """Garante que usuários sem perfil de admin (ex: professor) recebem 403 Forbidden."""
    # Acesso como professor
    res = client.get("/api/nfse/batches", headers={"X-User-Role": "teacher"})
    assert res.status_code == 403
    assert "restrito exclusivamente aos administradores" in res.json()["detail"]

    # Acesso como admin
    res_admin = client.get("/api/nfse/batches", headers={"X-User-Role": "admin"})
    assert res_admin.status_code == 200

def test_get_eligible_students():
    """Testa consulta de alunos e obrigações elegíveis para faturamento na competência."""
    res = client.get("/api/nfse/eligible-students?competence=2026-10", headers={"X-User-Role": "admin"})
    assert res.status_code == 200
    data = res.json()
    assert isinstance(data, list)
    assert len(data) > 0
    # Verifica atributos de auditoria e mascaramento
    first = data[0]
    assert "student_name" in first
    assert "student_cpf_masked" in first
    assert "is_cpf_valid" in first
    assert "can_issue" in first

def test_cannot_transmit_unapproved_batch():
    """
    Regra de Ouro: Impossibilidade estrita de emitir sem aprovação explícita prévia.
    Tentativa de transmissão de lote em rascunho ou em revisão deve ser rejeitada.
    """
    # Lote de outubro está com status 'in_review'
    res = client.post("/api/nfse/batches/batch-2026-10-01/transmit", headers={"X-User-Role": "admin"})
    assert res.status_code == 400
    assert "formalmente APROVADO" in res.json()["detail"]

def test_approve_batch_explicitly_with_snapshot():
    """Testa o fluxo de aprovação explícita e geração do snapshot imutável."""
    res = client.post(
        "/api/nfse/batches/batch-2026-10-01/approve",
        json={"approver_name": "Carlos Silva (Admin)", "notes": "Auditoria de aprovação para testes"},
        headers={"X-User-Role": "admin"}
    )
    assert res.status_code == 200
    data = res.json()
    assert data["batch"]["status"] == "approved"
    assert data["batch"]["approved_by"] == "Carlos Silva (Admin)"

    # Agora que foi aprovado, a transmissão é permitida
    res_trans = client.post("/api/nfse/batches/batch-2026-10-01/transmit", headers={"X-User-Role": "admin"})
    assert res_trans.status_code == 200
    trans_data = res_trans.json()
    assert trans_data["summary"]["total"] >= 1
    assert trans_data["summary"]["issued"] >= 1

def test_cannot_edit_item_after_batch_approved():
    """Testa que os itens de um lote aprovado/processado tornam-se estritamente imutáveis."""
    # Tenta editar item do lote já aprovado
    res = client.put(
        "/api/nfse/items/item-001",
        json={"student_name": "Nome Alterado Indevidamente", "amount": 999.00},
        headers={"X-User-Role": "admin"}
    )
    assert res.status_code == 400
    assert "Não é permitido alterar itens de um lote que já foi formalmente aprovado" in res.json()["detail"]

def test_download_item_xml():
    """Testa a geração e download do XML canônico da DPS."""
    res = client.get("/api/nfse/items/item-001/xml", headers={"X-User-Role": "admin"})
    assert res.status_code == 200
    data = res.json()
    assert "xml_content" in data
    assert "<?xml" in data["xml_content"]
    assert "infDPS" in data["xml_content"]
