# -*- coding: utf-8 -*-
"""
Gera `frontend/.dev-data.json` (gitignorado) para o modo Preview Local em `npm run dev`.
Permite testar e ajustar toda a UI/UX localmente sem depender das credenciais do Supabase.
O arquivo é servido exclusivamente pelo middleware de DEV do Vite e NUNCA entra no build de produção (`dist/`).
"""

import json
import sqlite3
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "sistema-academia-main" / "sistema-academia-main" / "backend"
FRONTEND_DIR = ROOT_DIR / "sistema-academia-main" / "sistema-academia-main" / "frontend"
OUTPUT_FILE = FRONTEND_DIR / ".dev-data.json"

sys.path.insert(0, str(BACKEND_DIR))
from app.data import mock_data  # noqa: E402

MONTH_LABELS = {
    1: "JAN", 2: "FEV", 3: "MARÇ", 4: "ABR", 5: "MAI", 6: "JUN",
    7: "JUL", 8: "AGO", 9: "SET", 10: "OUT", 11: "NOV", 12: "DEZ",
}


def load_sqlite_payments():
    db_path = BACKEND_DIR / "acqua_planet.db"
    if not db_path.exists():
        return []
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    rows = conn.execute(
        "SELECT * FROM pagamentos ORDER BY ano_referencia, mes_referencia, student_id"
    ).fetchall()
    conn.close()
    result = []
    for r in rows:
        m_ref = int(r["mes_referencia"])
        result.append({
            "id": r["id"],
            "student_id": r["student_id"],
            "student_name": r["student_name"],
            "ficha": r["ficha"],
            "month_ref": m_ref,
            "month_label": MONTH_LABELS.get(m_ref, str(m_ref)),
            "year_ref": int(r["ano_referencia"]),
            "payment_date": r["data_pagamento"],
            "amount_paid": float(r["valor_pago"]),
            "payment_method": r["forma_pagamento"] or "PIX",
            "status": r["status"] or "Pago",
            "notes": r["observacao"],
            "updated_at": r["updated_at"],
        })
    return result


def main():
    payload = {
        "profiles": mock_data.PROFILES,
        "students": mock_data.STUDENTS,
        "annual_payments": load_sqlite_payments(),
        "classes": mock_data.CLASSES,
        "vagas_hidro": mock_data.VAGAS_HIDRO,
        "vagas_pilates": mock_data.VAGAS_PILATES,
        "birthdays": mock_data.BIRTHDAYS,
        "financial_transactions": [
            tx for tx in mock_data.FINANCIAL_TRANSACTIONS if tx.get("type") != "expense"
        ],
        "workouts": mock_data.WORKOUTS,
        "check_ins": mock_data.CHECK_INS,
        "nfse_config": mock_data.NFSE_COMPANY_CONFIG,
        "nfse_batches": mock_data.NFSE_BATCHES,
        "nfse_items": mock_data.NFSE_ITEMS,
    }
    OUTPUT_FILE.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"Dev preview data gerado em {OUTPUT_FILE} ({OUTPUT_FILE.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
