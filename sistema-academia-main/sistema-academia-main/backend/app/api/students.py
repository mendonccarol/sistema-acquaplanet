from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from typing import Optional, List
import uuid
from datetime import date
from app.data.mock_data import STUDENTS

router = APIRouter(prefix="/students", tags=["Alunos"])

class StudentCreate(BaseModel):
    name: str
    registration_number: Optional[str] = None
    ficha: Optional[str] = None
    email: Optional[str] = ""
    phone: Optional[str] = ""
    cpf: Optional[str] = ""
    address: Optional[str] = None
    birth_date: Optional[str] = None
    schedule_time: Optional[str] = None
    schedule_days: Optional[str] = None
    modality: Optional[str] = None
    plan: Optional[str] = "Plano Acqua"
    modalities: List[str] = ["Hidroginástica"]
    monthly_fee: float = 180.0
    due_day: int = 10
    emergency_contact: Optional[str] = None
    medical_notes: Optional[str] = None
    medical_certificate: Optional[str] = None
    notes: Optional[str] = None
    month_status: Optional[str] = None
    status: str = "active"
    needs_review: Optional[bool] = False
    pending_fields: Optional[List[str]] = []
    payments_2026: Optional[dict] = None

@router.get("")
def list_students(
    search: Optional[str] = None,
    status: Optional[str] = None,
    modality: Optional[str] = None
):
    results = STUDENTS
    # Protege contra strings literais "undefined" ou "null" enviadas por erro do frontend
    if search and search.strip().lower() not in ("undefined", "null", ""):
        s_lower = search.strip().lower()
        results = [
            s for s in results
            if s_lower in (s.get("name") or "").lower()
            or s_lower in (s.get("registration_number") or "").lower()
            or s_lower in (s.get("ficha") or "").lower()
            or s_lower in (s.get("id") or "").lower()
            or s_lower in (s.get("cpf") or "").lower()
            or s_lower in (s.get("phone") or "").lower()
            or s_lower in (s.get("email") or "").lower()
            or s_lower in (s.get("address") or "").lower()
            or s_lower in (s.get("notes") or "").lower()
            or s_lower in (s.get("modality") or "").lower()
        ]
    if status and status not in ("all", "undefined", "null", ""):
        if status == "review":
            results = [s for s in results if s.get("needs_review")]
        else:
            results = [s for s in results if s.get("status") == status]
    if modality and modality not in ("all", "undefined", "null", ""):
        results = [
            s for s in results
            if any(modality.lower() in m.lower() for m in (s.get("modalities") or []))
            or modality.lower() in (s.get("modality") or "").lower()
        ]
    return results

@router.get("/{student_id}")
def get_student(student_id: str):
    for s in STUDENTS:
        if s["id"] == student_id:
            return s
    raise HTTPException(status_code=404, detail="Aluno não encontrado")

@router.post("", status_code=201)
def create_student(data: StudentCreate):
    new_student = data.model_dump()
    new_student["id"] = f"s{len(STUDENTS) + 1:03d}"
    new_student["enrolled_at"] = str(date.today())
    STUDENTS.insert(0, new_student)
    return new_student

@router.put("/{student_id}")
def update_student(student_id: str, data: StudentCreate):
    for i, s in enumerate(STUDENTS):
        if s["id"] == student_id:
            updated = data.model_dump()
            updated["id"] = student_id
            updated["enrolled_at"] = s.get("enrolled_at", str(date.today()))
            STUDENTS[i] = updated
            return updated
    raise HTTPException(status_code=404, detail="Aluno não encontrado")

@router.delete("/{student_id}")
def delete_student(student_id: str):
    for i, s in enumerate(STUDENTS):
        if s["id"] == student_id:
            deleted = STUDENTS.pop(i)
            return {"message": f"Aluno {deleted['name']} removido com sucesso"}
    raise HTTPException(status_code=404, detail="Aluno não encontrado")
