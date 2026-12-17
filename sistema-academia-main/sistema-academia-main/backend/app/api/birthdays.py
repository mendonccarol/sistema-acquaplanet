from fastapi import APIRouter
from typing import Optional
from app.data.mock_data import BIRTHDAYS

router = APIRouter(prefix="/birthdays", tags=["Aniversariantes"])


@router.get("")
def list_birthdays(month: Optional[int] = None, search: Optional[str] = None):
    results = BIRTHDAYS
    if month is not None:
        if month == 0:
            results = [b for b in results if b.get("month") is None]
        else:
            results = [b for b in results if b.get("month") == month]
    if search and search.strip().lower() not in ("undefined", "null", ""):
        q = search.strip().lower()
        results = [
            b for b in results
            if q in (b.get("name") or "").lower()
            or q in (b.get("ficha") or "").lower()
            or q in (b.get("phone") or "").lower()
        ]
    return results

