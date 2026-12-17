from fastapi import APIRouter, HTTPException, Header
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime
from app.data.mock_data import FINANCIAL_TRANSACTIONS, STUDENTS
from app.core.sqlite_db import (
    init_payments_db,
    upsert_payment,
    upsert_payment_batch,
    delete_payment,
    list_payments_by_year,
    list_kw_payments,
    lock_months_from,
    list_available_years,
    sync_students_payments_from_db,
    LABEL_TO_MONTH,
    MONTH_LABELS,
)

router = APIRouter(prefix="/financial", tags=["Financeiro & Controle de Pagamentos"])

# Garante que SQLite esteja inicializado e sincronizado com STUDENTS ao subir o backend
init_payments_db()
sync_students_payments_from_db(STUDENTS, year=2026)


def verify_admin_access(role: Optional[str]):
    if role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Acesso negado: O módulo financeiro é restrito exclusivamente aos administradores.",
        )


class TransactionCreate(BaseModel):
    description: str
    type: str  # income ou expense
    category: str
    amount: float
    status: str = "paid"
    due_date: str
    student_id: Optional[str] = None


class AnnualPaymentUpdate(BaseModel):
    month: str
    value: Optional[str] = None
    year: int = 2026


class PaymentRecordCreate(BaseModel):
    student_id: str
    month_ref: int
    year_ref: int
    payment_date: Optional[str] = None
    amount_paid: float
    payment_method: str = "PIX"
    status: str = "Pago"
    notes: Optional[str] = None


class PaymentBatchCreate(BaseModel):
    student_id: str
    year_ref: int
    months: List[int]
    payment_date: Optional[str] = None
    amount_paid: float
    payment_method: str = "PIX"
    status: str = "Pago"
    notes: Optional[str] = None


class PaymentLockRequest(BaseModel):
    student_id: str
    year_ref: int
    month_ref: int
    lock_following: bool = True
    notes: Optional[str] = "Mensalidade trancada"


def _sync_student_and_tx(student_id: str, year_ref: int, month_ref: int, status: Optional[str], payment_date: Optional[str], amount: Optional[float] = None):
    student = next((s for s in STUDENTS if s["id"] == student_id), None)
    if not student:
        return
    if year_ref == 2026:
        m_label = MONTH_LABELS.get(month_ref)
        if m_label:
            if not student.get("payments_2026"):
                student["payments_2026"] = {m: None for m in MONTH_LABELS.values()}
            student["payments_2026"][m_label] = status

        if month_ref == 12:
            if status == "Trancado":
                student["status"] = "suspended"
                student["month_status"] = "Trancado"
            elif status == "Pago":
                student["status"] = "active"
                student["month_status"] = "Pago (Dez)"
            elif status == "Pendente":
                student["status"] = "overdue" if (not student.get("due_day_missing") and student.get("due_day", 10) < 15) else "active"
                student["month_status"] = "Pendente (Dez)"
            else:
                student["status"] = "overdue" if (not student.get("due_day_missing") and student.get("due_day", 10) < 15) else "active"
                student["month_status"] = "Atrasado (Dez)" if student["status"] == "overdue" else "A Vencer (Dez)"

            for tx in FINANCIAL_TRANSACTIONS:
                if tx.get("student_id") == student_id and tx.get("type") == "income":
                    if status == "Trancado":
                        tx["status"] = "cancelled"
                        tx["paid_at"] = None
                    elif status == "Pago":
                        tx["status"] = "paid"
                        tx["paid_at"] = f"{payment_date or datetime.now().strftime('%Y-%m-%d')}T10:00:00"
                        if amount is not None:
                            tx["amount"] = float(amount)
                    else:
                        tx["status"] = "overdue" if student["status"] == "overdue" else "pending"
                        tx["paid_at"] = None


@router.get("/annual-payments")
def get_annual_payments(year: int = 2026):
    """Retorna todos os pagamentos salvos no SQLite para o ano selecionado e totais consolidados."""
    payments = list_payments_by_year(year)
    available_years = list_available_years()
    total_paid = round(sum(p["amount_paid"] for p in payments if p["status"] == "Pago"), 2)
    total_pending = round(sum(p["amount_paid"] for p in payments if p["status"] == "Pendente"), 2)
    return {
        "year": year,
        "available_years": available_years,
        "payments": payments,
        "summary": {
            "total_paid": total_paid,
            "total_pending": total_pending,
            "count_paid": sum(1 for p in payments if p["status"] == "Pago"),
            "count_pending": sum(1 for p in payments if p["status"] == "Pendente"),
            "count_locked": sum(1 for p in payments if p["status"] == "Trancado"),
        },
    }


@router.get("/kw-payments")
def get_kw_payments():
    """Retorna os pagamentos exatamente no formato das colunas K a W (dez/26 + JAN a DEZ 2027)."""
    payments = list_kw_payments()
    columns = [{"key": "2026-12", "label": "dez/26", "year_ref": 2026, "month_ref": 12}]
    for m_num, m_label in MONTH_LABELS.items():
        columns.append({
            "key": f"2027-{m_num:02d}",
            "label": m_label,
            "year_ref": 2027,
            "month_ref": m_num,
        })
    return {
        "columns": columns,
        "payments": payments,
    }


@router.post("/annual-payments/lock")
def lock_student_payments(data: PaymentLockRequest):
    """Marca um mês (e opcionalmente os seguintes até DEZ/2027) como Trancado (traço vermelho)."""
    if not (1 <= data.month_ref <= 12):
        raise HTTPException(status_code=400, detail="Mês inválido")
    student = next((s for s in STUDENTS if s["id"] == data.student_id), None)
    if not student:
        raise HTTPException(status_code=404, detail="Aluno não encontrado")

    saved = lock_months_from(
        student_id=student["id"],
        student_name=student["name"],
        ficha=student.get("registration_number") or student.get("ficha") or "",
        start_year=data.year_ref,
        start_month=data.month_ref,
        lock_following=data.lock_following,
        observacao=data.notes or "Mensalidade trancada",
    )
    for item in saved:
        _sync_student_and_tx(student["id"], item["year_ref"], item["month_ref"], "Trancado", None, 0.0)
    if data.lock_following:
        student["status"] = "suspended"
        student["month_status"] = "Trancado"
    return {"locked_count": len(saved), "payments": saved}


@router.post("/annual-payments")
def save_annual_payment(data: PaymentRecordCreate):
    """Registra ou atualiza um pagamento no SQLite (com ano_referencia)."""
    if not (1 <= data.month_ref <= 12):
        raise HTTPException(status_code=400, detail="Mês de referência deve estar entre 1 e 12.")
    student = next((s for s in STUDENTS if s["id"] == data.student_id), None)
    if not student:
        raise HTTPException(status_code=404, detail="Aluno não encontrado")

    saved = upsert_payment(
        student_id=student["id"],
        student_name=student["name"],
        ficha=student.get("registration_number") or student.get("ficha") or "",
        mes_referencia=data.month_ref,
        ano_referencia=data.year_ref,
        data_pagamento=data.payment_date or datetime.now().strftime("%Y-%m-%d"),
        valor_pago=data.amount_paid,
        forma_pagamento=data.payment_method,
        status=data.status,
        observacao=data.notes,
    )
    _sync_student_and_tx(
        student["id"],
        data.year_ref,
        data.month_ref,
        data.status,
        saved.get("payment_date"),
        data.amount_paid,
    )
    return saved


@router.post("/annual-payments/batch")
def save_annual_payment_batch(data: PaymentBatchCreate):
    """Lançamento rápido retroativo: registra vários meses de um ano de uma só vez no SQLite."""
    if not data.months:
        raise HTTPException(status_code=400, detail="Selecione ao menos um mês.")
    student = next((s for s in STUDENTS if s["id"] == data.student_id), None)
    if not student:
        raise HTTPException(status_code=404, detail="Aluno não encontrado")

    saved_list = upsert_payment_batch(
        student_id=student["id"],
        student_name=student["name"],
        ficha=student.get("registration_number") or student.get("ficha") or "",
        meses=data.months,
        ano_referencia=data.year_ref,
        data_pagamento=data.payment_date or datetime.now().strftime("%Y-%m-%d"),
        valor_pago=data.amount_paid,
        forma_pagamento=data.payment_method,
        status=data.status,
        observacao=data.notes,
    )
    for item in saved_list:
        _sync_student_and_tx(
            student["id"],
            data.year_ref,
            item["month_ref"],
            data.status,
            item.get("payment_date"),
            data.amount_paid,
        )
    return {"saved_count": len(saved_list), "payments": saved_list}


@router.delete("/annual-payments/{student_id}/{year_ref}/{month_ref}")
def remove_annual_payment(student_id: str, year_ref: int, month_ref: int):
    """Remove um pagamento do SQLite para retornar o mês ao estado em aberto."""
    removed = delete_payment(student_id, year_ref, month_ref)
    _sync_student_and_tx(student_id, year_ref, month_ref, None, None)
    return {"removed": removed, "student_id": student_id, "year_ref": year_ref, "month_ref": month_ref}


@router.put("/annual-payments/{student_id}")
def update_annual_payment(
    student_id: str,
    data: AnnualPaymentUpdate,
    x_user_role: Optional[str] = Header(default="admin"),
):
    verify_admin_access(x_user_role)
    student = next((s for s in STUDENTS if s["id"] == student_id), None)
    if not student:
        raise HTTPException(status_code=404, detail="Aluno não encontrado")

    m_num = LABEL_TO_MONTH.get(data.month.upper())
    if not m_num:
        raise HTTPException(status_code=400, detail="Mês inválido")

    if data.value:
        upsert_payment(
            student_id=student["id"],
            student_name=student["name"],
            ficha=student.get("registration_number") or "",
            mes_referencia=m_num,
            ano_referencia=data.year,
            data_pagamento=datetime.now().strftime("%Y-%m-%d"),
            valor_pago=student.get("monthly_fee", 160.0),
            forma_pagamento="PIX",
            status="Pago",
            observacao="Marcado como pago na grade anual",
        )
        _sync_student_and_tx(student_id, data.year, m_num, "Pago", datetime.now().strftime("%Y-%m-%d"))
    else:
        delete_payment(student_id, data.year, m_num)
        _sync_student_and_tx(student_id, data.year, m_num, None, None)

    return {"student_id": student_id, "payments_2026": student.get("payments_2026", {})}


@router.get("/summary")
def get_financial_summary(x_user_role: Optional[str] = Header(default="admin")):
    verify_admin_access(x_user_role)

    incomes = [t for t in FINANCIAL_TRANSACTIONS if t["type"] == "income"]
    expenses = [t for t in FINANCIAL_TRANSACTIONS if t["type"] == "expense"]

    total_received = sum(t["amount"] for t in incomes if t["status"] == "paid")
    total_overdue = sum(t["amount"] for t in incomes if t["status"] == "overdue")
    total_pending = sum(t["amount"] for t in incomes if t["status"] == "pending")
    total_expenses = sum(t["amount"] for t in expenses)
    balance = total_received - total_expenses

    categories = {}
    for e in expenses:
        cat = e["category"]
        categories[cat] = categories.get(cat, 0) + e["amount"]

    return {
        "total_received": round(total_received, 2),
        "total_overdue": round(total_overdue, 2),
        "total_pending": round(total_pending, 2),
        "total_expenses": round(total_expenses, 2),
        "balance": round(balance, 2),
        "expense_breakdown": [{"category": k, "amount": round(v, 2)} for k, v in categories.items()],
    }


@router.get("/transactions")
def list_transactions(
    type: Optional[str] = None,
    status: Optional[str] = None,
    x_user_role: Optional[str] = Header(default="admin"),
):
    verify_admin_access(x_user_role)
    results = FINANCIAL_TRANSACTIONS
    if type and type != "all":
        results = [t for t in results if t["type"] == type]
    if status and status != "all":
        results = [t for t in results if t["status"] == status]
    return results


@router.post("/transactions", status_code=201)
def create_transaction(data: TransactionCreate, x_user_role: Optional[str] = Header(default="admin")):
    verify_admin_access(x_user_role)
    new_t = data.model_dump()
    new_t["id"] = f"tx{len(FINANCIAL_TRANSACTIONS) + 1:03d}"
    if new_t["status"] == "paid":
        new_t["paid_at"] = datetime.now().isoformat()
    else:
        new_t["paid_at"] = None
    FINANCIAL_TRANSACTIONS.insert(0, new_t)
    return new_t


@router.put("/transactions/{tx_id}/pay")
def mark_transaction_paid(tx_id: str, x_user_role: Optional[str] = Header(default="admin")):
    verify_admin_access(x_user_role)
    for t in FINANCIAL_TRANSACTIONS:
        if t["id"] == tx_id:
            t["status"] = "paid"
            t["paid_at"] = datetime.now().isoformat()
            return {"message": "Transação liquidada com sucesso", "transaction": t}
    raise HTTPException(status_code=404, detail="Transação não encontrada")
