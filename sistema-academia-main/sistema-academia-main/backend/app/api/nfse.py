from fastapi import APIRouter, HTTPException, Header, Query
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from decimal import Decimal
import uuid

from app.core.supabase import get_supabase
from app.data.mock_data import (
    STUDENTS,
    FINANCIAL_TRANSACTIONS,
    NFSE_COMPANY_CONFIG,
    NFSE_BATCHES,
    NFSE_ITEMS
)
from app.services.nfse_engine.validation import (
    validate_cpf,
    validate_amount,
    validate_competence,
    validate_ctribnac,
    validate_city_ibge,
    generate_idempotency_key,
    mask_cpf,
    clean_cpf,
    EXPECTED_CTRIBNAC,
    SAO_GONCALO_IBGE
)
from app.services.nfse_engine.dps_generator import generate_dps_xml
from app.services.nfse_engine.signer import cert_manager
from app.services.nfse_engine.sefin_client import SefinNacionalClient

router = APIRouter(prefix="/nfse", tags=["Notas Fiscais (NFS-e Nacional)"])

def verify_admin_access(role: Optional[str]):
    """Garante que apenas administradores tenham acesso às rotas fiscais."""
    if role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Acesso negado: O módulo fiscal de emissão de NFS-e é restrito exclusivamente aos administradores."
        )

# ========================================================
# SCHEMAS PYDANTIC
# ========================================================

class CompanyConfigUpdate(BaseModel):
    cnpj: str
    corporate_name: str
    trade_name: str
    municipal_inscription: Optional[str] = None
    ibge_city_code: str = SAO_GONCALO_IBGE
    simple_national_regime: str = "optante"
    default_ctribnac: str = EXPECTED_CTRIBNAC
    default_service_desc: str
    iss_rate: float = 2.0
    environment: str = "homologation"

class BatchCreate(BaseModel):
    competence: str # YYYY-MM
    selected_student_ids: List[str]
    notes: Optional[str] = None

class BatchApprove(BaseModel):
    approver_name: str
    notes: Optional[str] = None

class ItemUpdate(BaseModel):
    student_name: Optional[str] = None
    student_cpf: Optional[str] = None
    amount: Optional[float] = None
    ctribnac: Optional[str] = None
    service_description: Optional[str] = None

# ========================================================
# ENDPOINTS: CONFIGURAÇÃO FISCAL E CERTIFICADO
# ========================================================

@router.get("/config")
def get_company_config(x_user_role: Optional[str] = Header(default="admin")):
    verify_admin_access(x_user_role)
    supabase = get_supabase()
    if supabase:
        try:
            res = supabase.table("nfse_company_config").select("*").limit(1).execute()
            if res.data:
                cfg = res.data[0]
                cfg["certificate_status"] = cert_manager.get_certificate_status()
                return cfg
        except Exception:
            pass
            
    cfg = dict(NFSE_COMPANY_CONFIG)
    cfg["certificate_status"] = cert_manager.get_certificate_status()
    return cfg

@router.put("/config")
def update_company_config(data: CompanyConfigUpdate, x_user_role: Optional[str] = Header(default="admin")):
    verify_admin_access(x_user_role)
    
    # Valida código de tributação e IBGE
    is_valid_city, city_err = validate_city_ibge(data.ibge_city_code)
    if not is_valid_city:
        raise HTTPException(status_code=400, detail=city_err)
        
    is_valid_trib, trib_msg, has_alert = validate_ctribnac(data.default_ctribnac)
    if not is_valid_trib:
        raise HTTPException(status_code=400, detail=trib_msg)
        
    updated = data.model_dump()
    for k, v in updated.items():
        NFSE_COMPANY_CONFIG[k] = v
        
    supabase = get_supabase()
    if supabase:
        try:
            supabase.table("nfse_company_config").upsert(updated).execute()
        except Exception:
            pass
            
    res_obj = dict(NFSE_COMPANY_CONFIG)
    res_obj["alert"] = trib_msg if has_alert else None
    return res_obj

@router.get("/certificate-status")
def get_certificate_info(x_user_role: Optional[str] = Header(default="admin")):
    verify_admin_access(x_user_role)
    return cert_manager.get_certificate_status()

# ========================================================
# ENDPOINT: CONSULTA DE ALUNOS E MENSALIDADES ELEGÍVEIS
# ========================================================

@router.get("/eligible-students")
def get_eligible_students(
    competence: str = Query(..., description="Competência no formato YYYY-MM"),
    x_user_role: Optional[str] = Header(default="admin")
):
    verify_admin_access(x_user_role)
    
    is_valid_comp, comp_fmt, comp_err = validate_competence(competence)
    if not is_valid_comp:
        raise HTTPException(status_code=400, detail=comp_err)
        
    # Identifica IDs de obrigações já faturadas ou em lote para a competência
    already_issued_keys = set()
    for item in NFSE_ITEMS:
        # Se o item pertence à competência e já foi emitido ou está em lote ativo
        if item.get("status") in ("issued", "approved", "processing", "in_review", "to_confirm"):
            already_issued_keys.add(f"{item.get('student_id')}_{competence}")
            
    results = []
    for student in STUDENTS:
        if student.get("status") == "suspended":
            continue
            
        s_id = student["id"]
        cpf_raw = student.get("cpf") or ""
        is_cpf_valid, cpf_msg = validate_cpf(cpf_raw)
        
        # Procura transação financeira correspondente para a competência
        tx = next((
            t for t in FINANCIAL_TRANSACTIONS 
            if t.get("student_id") == s_id and t.get("type") == "income" and t.get("category") == "Mensalidade"
        ), None)
        
        tx_id = tx["id"] if tx else f"tx-gen-{s_id}-{comp_fmt}"
        amount = tx["amount"] if tx else student.get("monthly_fee", 199.90)
        
        # Chave de idempotência prevista
        cnpj_clean = clean_cpf(NFSE_COMPANY_CONFIG["cnpj"])
        idempotency_key = generate_idempotency_key(cnpj_clean, tx_id, comp_fmt)
        
        # Checa duplicidade
        already_billed = f"{s_id}_{comp_fmt}" in already_issued_keys
        
        # Identifica se já existe item de lote para este aluno nesta competência
        existing_item = next((
            it for it in NFSE_ITEMS 
            if it.get("student_id") == s_id and comp_fmt in it.get("idempotency_key", "")
        ), None)
        
        item_status = existing_item.get("status") if existing_item else ("already_billed" if already_billed else "pending")
        
        results.append({
            "student_id": s_id,
            "student_name": student["name"],
            "student_cpf": cpf_raw,
            "student_cpf_masked": mask_cpf(cpf_raw),
            "is_cpf_valid": is_cpf_valid,
            "cpf_validation_message": cpf_msg,
            "plan": student.get("plan", "Padrão"),
            "amount": amount,
            "competence": comp_fmt,
            "transaction_id": tx_id,
            "idempotency_key": idempotency_key,
            "status": item_status,
            "existing_batch_id": existing_item.get("batch_id") if existing_item else None,
            "can_issue": is_cpf_valid and not already_billed and not existing_item
        })
        
    return results

# ========================================================
# ENDPOINTS: LOTES DE EMISSÃO (BATCHES)
# ========================================================

@router.get("/batches")
def list_batches(
    competence: Optional[str] = None,
    status: Optional[str] = None,
    x_user_role: Optional[str] = Header(default="admin")
):
    verify_admin_access(x_user_role)
    results = NFSE_BATCHES
    if competence:
        results = [b for b in results if b["competence"] == competence]
    if status and status != "all":
        results = [b for b in results if b["status"] == status]
    return results

@router.post("/batches", status_code=201)
def create_batch(data: BatchCreate, x_user_role: Optional[str] = Header(default="admin")):
    verify_admin_access(x_user_role)
    
    is_valid_comp, comp_fmt, comp_err = validate_competence(data.competence)
    if not is_valid_comp:
        raise HTTPException(status_code=400, detail=comp_err)
        
    if not data.selected_student_ids:
        raise HTTPException(status_code=400, detail="Selecione ao menos um aluno para compor o lote de emissão.")
        
    # Criação do cabeçalho do lote
    batch_id = f"batch-{comp_fmt}-{str(uuid.uuid4())[:8]}"
    batch_number = f"LOTE-{comp_fmt.replace('-', '')}-{len(NFSE_BATCHES) + 1:03d}"
    
    company_cnpj_clean = clean_cpf(NFSE_COMPANY_CONFIG["cnpj"])
    next_dps = NFSE_COMPANY_CONFIG.get("next_dps_number", 100)
    
    batch_items = []
    total_amount = Decimal("0.00")
    
    for s_id in data.selected_student_ids:
        student = next((s for s in STUDENTS if s["id"] == s_id), None)
        if not student:
            continue
            
        # Busca transação financeira original para amarração e idempotência
        tx = next((
            t for t in FINANCIAL_TRANSACTIONS 
            if t.get("student_id") == s_id and t.get("category") == "Mensalidade"
        ), None)
        tx_id = tx["id"] if tx else f"tx-{s_id}-{comp_fmt}"
        
        # Idempotência estrita: se já existir item com essa chave, bloqueia duplicidade no banco
        idem_key = generate_idempotency_key(company_cnpj_clean, tx_id, comp_fmt)
        if any(it["idempotency_key"] == idem_key for it in NFSE_ITEMS):
            raise HTTPException(
                status_code=409,
                detail=f"Violação de idempotência: A obrigação de mensalidade do aluno '{student['name']}' já possui nota em lote para a competência {comp_fmt}."
            )
            
        is_val_amt, amt_dec, amt_err = validate_amount(student.get("monthly_fee", 199.90))
        if not is_val_amt:
            raise HTTPException(status_code=400, detail=f"Erro de valor para o aluno {student['name']}: {amt_err}")
            
        total_amount += amt_dec
        
        dps_id = f"DPS{SAO_GONCALO_IBGE}1{company_cnpj_clean}00001{str(next_dps).zfill(15)}"
        
        item_obj = {
            "id": f"item-{str(uuid.uuid4())[:8]}",
            "batch_id": batch_id,
            "transaction_id": tx_id,
            "student_id": s_id,
            "idempotency_key": idem_key,
            "student_name": student["name"],
            "student_cpf": student["cpf"],
            "amount": float(amt_dec),
            "ctribnac": NFSE_COMPANY_CONFIG.get("default_ctribnac", EXPECTED_CTRIBNAC),
            "service_description": (
                f"Prestação de serviços de atividades físicas, musculação e natação - "
                f"Competência {comp_fmt} - Aluno: {student['name']}"
            ),
            "dps_series": "1",
            "dps_number": next_dps,
            "dps_id": dps_id,
            "status": "in_review",
            "nfse_number": None,
            "nfse_key": None,
            "verification_code": None,
            "error_message": None,
            "transmitted_at": None,
            "created_at": datetime.now().isoformat()
        }
        
        batch_items.append(item_obj)
        next_dps += 1

    NFSE_COMPANY_CONFIG["next_dps_number"] = next_dps

    new_batch = {
        "id": batch_id,
        "batch_number": batch_number,
        "competence": comp_fmt,
        "status": "in_review",
        "total_items": len(batch_items),
        "total_amount": float(total_amount),
        "created_by": "Caroline Mendonça (Admin)",
        "approved_by": None,
        "approved_at": None,
        "notes": data.notes or f"Lote de emissão gerado para a competência {comp_fmt}",
        "created_at": datetime.now().isoformat()
    }
    
    NFSE_BATCHES.insert(0, new_batch)
    for it in batch_items:
        NFSE_ITEMS.insert(0, it)
        
    return {
        "batch": new_batch,
        "items": batch_items,
        "message": f"Lote {batch_number} criado com sucesso com {len(batch_items)} itens para revisão."
    }

@router.get("/batches/{batch_id}")
def get_batch_details(batch_id: str, x_user_role: Optional[str] = Header(default="admin")):
    verify_admin_access(x_user_role)
    
    batch = next((b for b in NFSE_BATCHES if b["id"] == batch_id), None)
    if not batch:
        raise HTTPException(status_code=404, detail="Lote de emissão não encontrado")
        
    items = [it for it in NFSE_ITEMS if it["batch_id"] == batch_id]
    
    # Processa máscara e validações para interface
    for item in items:
        item["student_cpf_masked"] = mask_cpf(item.get("student_cpf", ""))
        is_cpf_val, cpf_err = validate_cpf(item.get("student_cpf", ""))
        item["is_cpf_valid"] = is_cpf_val
        item["cpf_error"] = cpf_err if not is_cpf_val else None
        
    return {
        "batch": batch,
        "items": items
    }

@router.put("/items/{item_id}")
def update_batch_item(item_id: str, data: ItemUpdate, x_user_role: Optional[str] = Header(default="admin")):
    verify_admin_access(x_user_role)
    
    item = next((it for it in NFSE_ITEMS if it["id"] == item_id), None)
    if not item:
        raise HTTPException(status_code=404, detail="Item do lote não encontrado")
        
    # Regra de ouro: se o lote ou o item já foi aprovado ou emitido, bloqueia edição!
    batch = next((b for b in NFSE_BATCHES if b["id"] == item["batch_id"]), None)
    if batch and batch.get("status") in ("approved", "processing", "completed"):
        raise HTTPException(
            status_code=400,
            detail="Não é permitido alterar itens de um lote que já foi formalmente aprovado ou processado."
        )
        
    if data.student_name is not None:
        item["student_name"] = data.student_name.strip()
    if data.student_cpf is not None:
        is_cpf_val, cpf_msg = validate_cpf(data.student_cpf)
        if not is_cpf_val:
            raise HTTPException(status_code=400, detail=cpf_msg)
        item["student_cpf"] = clean_cpf(data.student_cpf)
    if data.amount is not None:
        is_val_amt, amt_dec, amt_err = validate_amount(data.amount)
        if not is_val_amt:
            raise HTTPException(status_code=400, detail=amt_err)
        item["amount"] = float(amt_dec)
    if data.ctribnac is not None:
        is_val_c, c_msg, _ = validate_ctribnac(data.ctribnac)
        if not is_val_c:
            raise HTTPException(status_code=400, detail=c_msg)
        item["ctribnac"] = data.ctribnac.strip()
    if data.service_description is not None:
        item["service_description"] = data.service_description.strip()
        
    item["updated_at"] = datetime.now().isoformat()
    return item

# ========================================================
# ENDPOINT: APROVAÇÃO EXPLÍCITA MANUAL DO LOTE
# ========================================================

@router.post("/batches/{batch_id}/approve")
def approve_batch(batch_id: str, data: BatchApprove, x_user_role: Optional[str] = Header(default="admin")):
    verify_admin_access(x_user_role)
    
    batch = next((b for b in NFSE_BATCHES if b["id"] == batch_id), None)
    if not batch:
        raise HTTPException(status_code=404, detail="Lote de emissão não encontrado")
        
    if batch.get("status") == "approved":
        raise HTTPException(status_code=400, detail="Este lote já se encontra aprovado.")
        
    if batch.get("status") in ("processing", "completed"):
        raise HTTPException(status_code=400, detail="Lote já em processamento ou concluído.")
        
    items = [it for it in NFSE_ITEMS if it["batch_id"] == batch_id]
    if not items:
        raise HTTPException(status_code=400, detail="Não é possível aprovar um lote sem itens.")
        
    # Validação rigorosa pré-aprovação: nenhum item pode ter pendência cadastral
    for item in items:
        is_cpf_val, cpf_err = validate_cpf(item.get("student_cpf", ""))
        if not is_cpf_val:
            raise HTTPException(
                status_code=400,
                detail=f"Aprovação bloqueada: O aluno '{item['student_name']}' possui pendência fiscal no CPF: {cpf_err}"
            )
        is_val_amt, _, amt_err = validate_amount(item.get("amount"))
        if not is_val_amt:
            raise HTTPException(
                status_code=400,
                detail=f"Aprovação bloqueada: Valor inválido no item de '{item['student_name']}': {amt_err}"
            )
            
    # SNAPSHOT IMUTÁVEL: congela os dados no estado aprovado
    now_str = datetime.now().isoformat()
    for item in items:
        item["status"] = "approved"
        item["approved_at"] = now_str
        
    batch["status"] = "approved"
    batch["approved_by"] = data.approver_name
    batch["approved_at"] = now_str
    if data.notes:
        batch["notes"] = f"{batch.get('notes', '')}\n[Aprovação]: {data.notes}".strip()
        
    return {
        "batch": batch,
        "message": (
            f"Lote {batch['batch_number']} aprovado formalmente com sucesso por {data.approver_name}. "
            "Snapshot imutável gravado. Pronto para transmissão fiscal."
        )
    }

# ========================================================
# ENDPOINT: TRANSMISSÃO FISCAL PARA O SISTEMA NACIONAL
# ========================================================

@router.post("/batches/{batch_id}/transmit")
def transmit_batch(batch_id: str, x_user_role: Optional[str] = Header(default="admin")):
    """
    Executa a transmissão fiscal do lote para o Sistema Nacional da NFS-e.
    Regra de Ouro: Exige aprovação prévia obrigatória. Não transmite em rascunho.
    """
    verify_admin_access(x_user_role)
    
    batch = next((b for b in NFSE_BATCHES if b["id"] == batch_id), None)
    if not batch:
        raise HTTPException(status_code=404, detail="Lote não encontrado")
        
    if batch.get("status") != "approved":
        raise HTTPException(
            status_code=400,
            detail=f"Ação bloqueada: O lote deve estar formalmente APROVADO para ser transmitido. Status atual: {batch.get('status')}"
        )
        
    batch["status"] = "processing"
    items = [it for it in NFSE_ITEMS if it["batch_id"] == batch_id]
    
    is_prod = NFSE_COMPANY_CONFIG.get("environment") == "production"
    client = SefinNacionalClient(is_production=is_prod)
    
    success_count = 0
    rejected_count = 0
    to_confirm_count = 0
    
    for item in items:
        if item.get("status") == "issued":
            success_count += 1
            continue
            
        item["status"] = "processing"
        
        # 1. Geração do XML canônico da DPS
        student_data = {
            "name": item["student_name"],
            "cpf": item["student_cpf"]
        }
        
        dps_dict = generate_dps_xml(
            company_config=NFSE_COMPANY_CONFIG,
            student_data=student_data,
            competence=batch["competence"],
            amount=Decimal(str(item["amount"])),
            dps_number=item["dps_number"],
            dps_series=item.get("dps_series", "1"),
            service_description=item.get("service_description"),
            is_production=is_prod
        )
        
        item["xml_dps"] = dps_dict["xml_content"]
        
        # 2. Assinatura Digital ICP-Brasil
        signed_xml, is_real_cert, sign_msg = cert_manager.sign_dps_xml(
            dps_dict["xml_content"],
            dps_dict["dps_id"]
        )
        
        # 3. Transmissão resiliente para a Sefin Nacional
        trans_res = client.transmit_dps(dps_dict["dps_id"], signed_xml)
        
        # 4. Atualização segura dos dados do item
        res_status = trans_res.get("status", "to_confirm")
        item["status"] = res_status
        item["api_response"] = trans_res.get("api_response")
        item["transmitted_at"] = trans_res.get("transmitted_at", datetime.now().isoformat())
        
        if res_status == "issued":
            item["nfse_number"] = trans_res.get("nfse_number")
            item["nfse_key"] = trans_res.get("nfse_key")
            item["verification_code"] = trans_res.get("verification_code")
            item["error_message"] = None
            success_count += 1
        elif res_status == "rejected":
            item["error_message"] = trans_res.get("error_message")
            rejected_count += 1
        else:
            # to_confirm
            item["error_message"] = trans_res.get("error_message")
            to_confirm_count += 1

    # Atualiza status consolidado do lote
    if rejected_count == 0 and to_confirm_count == 0:
        batch["status"] = "completed"
    elif to_confirm_count > 0:
        batch["status"] = "processing" # ainda requer reconciliação
    else:
        batch["status"] = "error"
        
    return {
        "batch": batch,
        "summary": {
            "total": len(items),
            "issued": success_count,
            "rejected": rejected_count,
            "to_confirm": to_confirm_count
        },
        "message": f"Transmissão concluída: {success_count} emitidas com sucesso, {rejected_count} rejeitadas, {to_confirm_count} aguardando confirmação."
    }

# ========================================================
# ENDPOINT: RECONCILIAÇÃO E DOWNLOAD DE DOCUMENTOS
# ========================================================

@router.post("/items/{item_id}/reconcile")
def reconcile_item(item_id: str, x_user_role: Optional[str] = Header(default="admin")):
    """
    Reconcilia um item cujo resultado anterior ficou como 'to_confirm' (timeout/indisponibilidade).
    Consulta o Sefin Nacional sem disparar nova emissão duplicada.
    """
    verify_admin_access(x_user_role)
    
    item = next((it for it in NFSE_ITEMS if it["id"] == item_id), None)
    if not item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
        
    is_prod = NFSE_COMPANY_CONFIG.get("environment") == "production"
    client = SefinNacionalClient(is_production=is_prod)
    
    rec_res = client.reconcile_dps(item["dps_id"])
    
    if rec_res.get("reconciled") and rec_res.get("status") == "issued":
        item["status"] = "issued"
        item["nfse_number"] = rec_res.get("nfse_number")
        item["nfse_key"] = rec_res.get("nfse_key")
        item["verification_code"] = rec_res.get("verification_code")
        item["error_message"] = None
    elif rec_res.get("reconciled") and rec_res.get("status") == "draft":
        item["status"] = "in_review"
        item["error_message"] = "Reconciliação confirmou que a DPS não foi recebida. Item liberado para nova revisão."
        
    return {
        "item": item,
        "message": rec_res.get("message")
    }

@router.get("/items/{item_id}/xml")
def get_item_xml(item_id: str, x_user_role: Optional[str] = Header(default="admin")):
    verify_admin_access(x_user_role)
    
    item = next((it for it in NFSE_ITEMS if it["id"] == item_id), None)
    if not item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
        
    xml_content = item.get("xml_dps")
    if not xml_content:
        # Se ainda não foi gerado, gera em memória
        student_data = {"name": item["student_name"], "cpf": item["student_cpf"]}
        dps_dict = generate_dps_xml(
            company_config=NFSE_COMPANY_CONFIG,
            student_data=student_data,
            competence="2026-10",
            amount=Decimal(str(item["amount"])),
            dps_number=item["dps_number"],
            dps_series=item.get("dps_series", "1")
        )
        xml_content = dps_dict["xml_content"]
        
    return {
        "item_id": item_id,
        "dps_id": item["dps_id"],
        "xml_content": xml_content,
        "filename": f"{item['dps_id']}.xml"
    }
