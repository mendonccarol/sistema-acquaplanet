from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional
from app.data.mock_data import CLASSES, STUDENTS, VAGAS_HIDRO, VAGAS_PILATES

router = APIRouter(prefix="/classes", tags=["Turmas & Horários"])

class AttendanceMark(BaseModel):
    student_id: str
    present: bool

class VacancyAssign(BaseModel):
    slot_number: int
    day: Optional[str] = None
    student_name: Optional[str] = None

@router.get("/vacancies")
def get_vacancies():
    return {
        "hidro": VAGAS_HIDRO,
        "pilates": VAGAS_PILATES,
    }

@router.put("/vacancies/hidro/{block_id}")
def update_hidro_vacancy(block_id: str, data: VacancyAssign):
    for block in VAGAS_HIDRO:
        if block["id"] == block_id:
            if not data.day or data.day not in block["days"]:
                raise HTTPException(status_code=400, detail="Dia inválido para este bloco")
            for sl in block["slots"]:
                if sl["slot_number"] == data.slot_number:
                    sl["occupants"][data.day] = data.student_name.strip() if data.student_name else None
                    # Recalculate counts
                    block["occupied_by_day"] = {
                        d: sum(1 for item in block["slots"] if item["occupants"].get(d))
                        for d in block["days"]
                    }
                    block["free_by_day"] = {
                        d: block["max_slots"] - block["occupied_by_day"][d]
                        for d in block["days"]
                    }
                    block["peak_occupied"] = max(block["occupied_by_day"].values()) if block["occupied_by_day"] else 0
                    return block
            raise HTTPException(status_code=404, detail="Vaga não encontrada")
    raise HTTPException(status_code=404, detail="Bloco de hidroginástica não encontrado")

@router.put("/vacancies/pilates/{slot_id}")
def update_pilates_vacancy(slot_id: str, data: VacancyAssign):
    for block in VAGAS_PILATES:
        if block["id"] == slot_id:
            for sl in block["slots"]:
                if sl["slot_number"] == data.slot_number:
                    sl["student_name"] = data.student_name.strip() if data.student_name else None
                    block["occupied_count"] = sum(1 for item in block["slots"] if item.get("student_name"))
                    block["free_count"] = max(0, block["max_capacity"] - block["occupied_count"])
                    return block
            raise HTTPException(status_code=404, detail="Vaga não encontrada")
    raise HTTPException(status_code=404, detail="Horário de Pilates não encontrado")

@router.get("")
def list_classes(modality: Optional[str] = None):
    results = CLASSES
    if modality and modality != "all":
        results = [c for c in results if modality.lower() in c["modality"].lower()]
    return results

@router.get("/{class_id}")
def get_class(class_id: str):
    for c in CLASSES:
        if c["id"] == class_id:
            # Enriquecer com lista de alunos
            enrolled_students = [s for s in STUDENTS if s["id"] in c.get("students_enrolled", [])]
            return {**c, "students_details": enrolled_students}
    raise HTTPException(status_code=404, detail="Turma não encontrada")

@router.post("/{class_id}/enroll")
def enroll_student(class_id: str, student_id: str):
    for c in CLASSES:
        if c["id"] == class_id:
            if student_id in c["students_enrolled"]:
                return {"message": "Aluno já matriculado nesta turma"}
            if c["enrolled_count"] >= c["max_capacity"]:
                raise HTTPException(status_code=400, detail="Turma com capacidade máxima atingida")
            c["students_enrolled"].append(student_id)
            c["enrolled_count"] = len(c["students_enrolled"])
            return {"message": "Matrícula na turma efetuada com sucesso", "class": c}
    raise HTTPException(status_code=404, detail="Turma não encontrada")
