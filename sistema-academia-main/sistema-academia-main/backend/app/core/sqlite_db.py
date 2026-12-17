import os
import sqlite3
from typing import Dict, List, Optional, Any

DB_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "acqua_planet.db",
)

MONTH_LABELS = {
    1: "JAN",
    2: "FEV",
    3: "MARÇ",
    4: "ABR",
    5: "MAI",
    6: "JUN",
    7: "JUL",
    8: "AGO",
    9: "SET",
    10: "OUT",
    11: "NOV",
    12: "DEZ",
}
LABEL_TO_MONTH = {v: k for k, v in MONTH_LABELS.items()}
LABEL_TO_MONTH["MAR"] = 3


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_payments_db() -> None:
    """Inicializa a tabela SQLite de pagamentos e garante a coluna ano_referencia."""
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS pagamentos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id TEXT NOT NULL,
                student_name TEXT,
                ficha TEXT,
                mes_referencia INTEGER NOT NULL CHECK (mes_referencia BETWEEN 1 AND 12),
                ano_referencia INTEGER NOT NULL,
                data_pagamento TEXT,
                valor_pago REAL NOT NULL DEFAULT 0.0,
                forma_pagamento TEXT NOT NULL DEFAULT 'PIX',
                status TEXT NOT NULL DEFAULT 'Pago',
                observacao TEXT,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
                UNIQUE (student_id, ano_referencia, mes_referencia)
            )
            """
        )
        # Caso exista uma tabela antiga sem ano_referencia, aplica migração segura
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(pagamentos)").fetchall()]
        if "ano_referencia" not in cols:
            conn.execute(
                "ALTER TABLE pagamentos ADD COLUMN ano_referencia INTEGER NOT NULL DEFAULT 2026"
            )
        conn.execute(
            """
            CREATE UNIQUE INDEX IF NOT EXISTS idx_pagamentos_student_ano_mes
            ON pagamentos (student_id, ano_referencia, mes_referencia)
            """
        )


def upsert_payment(
    student_id: str,
    student_name: str,
    ficha: str,
    mes_referencia: int,
    ano_referencia: int,
    data_pagamento: Optional[str],
    valor_pago: float,
    forma_pagamento: str,
    status: str = "Pago",
    observacao: Optional[str] = None,
) -> Dict[str, Any]:
    init_payments_db()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO pagamentos (
                student_id, student_name, ficha, mes_referencia, ano_referencia,
                data_pagamento, valor_pago, forma_pagamento, status, observacao, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(student_id, ano_referencia, mes_referencia) DO UPDATE SET
                student_name = excluded.student_name,
                ficha = excluded.ficha,
                data_pagamento = excluded.data_pagamento,
                valor_pago = excluded.valor_pago,
                forma_pagamento = excluded.forma_pagamento,
                status = excluded.status,
                observacao = excluded.observacao,
                updated_at = CURRENT_TIMESTAMP
            """,
            (
                student_id,
                student_name,
                ficha,
                mes_referencia,
                ano_referencia,
                data_pagamento,
                float(valor_pago),
                forma_pagamento,
                status,
                observacao,
            ),
        )
        row = conn.execute(
            """
            SELECT * FROM pagamentos
            WHERE student_id = ? AND ano_referencia = ? AND mes_referencia = ?
            """,
            (student_id, ano_referencia, mes_referencia),
        ).fetchone()
        return _row_to_dict(row)


def upsert_payment_batch(
    student_id: str,
    student_name: str,
    ficha: str,
    meses: List[int],
    ano_referencia: int,
    data_pagamento: Optional[str],
    valor_pago: float,
    forma_pagamento: str,
    status: str = "Pago",
    observacao: Optional[str] = None,
) -> List[Dict[str, Any]]:
    init_payments_db()
    saved: List[Dict[str, Any]] = []
    with get_connection() as conn:
        for mes in meses:
            if not (1 <= mes <= 12):
                continue
            conn.execute(
                """
                INSERT INTO pagamentos (
                    student_id, student_name, ficha, mes_referencia, ano_referencia,
                    data_pagamento, valor_pago, forma_pagamento, status, observacao, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(student_id, ano_referencia, mes_referencia) DO UPDATE SET
                    student_name = excluded.student_name,
                    ficha = excluded.ficha,
                    data_pagamento = excluded.data_pagamento,
                    valor_pago = excluded.valor_pago,
                    forma_pagamento = excluded.forma_pagamento,
                    status = excluded.status,
                    observacao = excluded.observacao,
                    updated_at = CURRENT_TIMESTAMP
                """,
                (
                    student_id,
                    student_name,
                    ficha,
                    mes,
                    ano_referencia,
                    data_pagamento,
                    float(valor_pago),
                    forma_pagamento,
                    status,
                    observacao,
                ),
            )
            row = conn.execute(
                """
                SELECT * FROM pagamentos
                WHERE student_id = ? AND ano_referencia = ? AND mes_referencia = ?
                """,
                (student_id, ano_referencia, mes),
            ).fetchone()
            if row:
                saved.append(_row_to_dict(row))
    return saved


def delete_payment(student_id: str, ano_referencia: int, mes_referencia: int) -> bool:
    init_payments_db()
    with get_connection() as conn:
        cur = conn.execute(
            "DELETE FROM pagamentos WHERE student_id = ? AND ano_referencia = ? AND mes_referencia = ?",
            (student_id, ano_referencia, mes_referencia),
        )
        return cur.rowcount > 0


def list_payments_by_year(ano_referencia: int) -> List[Dict[str, Any]]:
    init_payments_db()
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT * FROM pagamentos
            WHERE ano_referencia = ?
            ORDER BY student_id, mes_referencia
            """,
            (ano_referencia,),
        ).fetchall()
        return [_row_to_dict(r) for r in rows]


def list_kw_payments() -> List[Dict[str, Any]]:
    """Retorna os pagamentos no recorte das colunas K a W da planilha (dez/26 + JAN a DEZ de 2027)."""
    init_payments_db()
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT * FROM pagamentos
            WHERE (ano_referencia = 2026 AND mes_referencia = 12)
               OR ano_referencia = 2027
            ORDER BY ano_referencia, mes_referencia, student_id
            """
        ).fetchall()
        return [_row_to_dict(r) for r in rows]


def lock_months_from(
    student_id: str,
    student_name: str,
    ficha: str,
    start_year: int,
    start_month: int,
    lock_following: bool = True,
    observacao: Optional[str] = "Mensalidade trancada",
) -> List[Dict[str, Any]]:
    """Marca um mês (e opcionalmente os seguintes até DEZ/2027) como Trancado."""
    init_payments_db()
    targets: List[tuple] = []
    if not lock_following:
        targets.append((start_year, start_month))
    else:
        # Sequência K..W: 2026-12 seguido de 2027-01..2027-12 (ou até o fim do ano informado se > 2027)
        end_year = max(2027, start_year)
        y, m = start_year, start_month
        while (y < end_year) or (y == end_year and m <= 12):
            targets.append((y, m))
            m += 1
            if m > 12:
                m = 1
                y += 1

    saved: List[Dict[str, Any]] = []
    with get_connection() as conn:
        for y_ref, m_ref in targets:
            conn.execute(
                """
                INSERT INTO pagamentos (
                    student_id, student_name, ficha, mes_referencia, ano_referencia,
                    data_pagamento, valor_pago, forma_pagamento, status, observacao, updated_at
                )
                VALUES (?, ?, ?, ?, ?, NULL, 0.0, 'Trancado', 'Trancado', ?, CURRENT_TIMESTAMP)
                ON CONFLICT(student_id, ano_referencia, mes_referencia) DO UPDATE SET
                    student_name = excluded.student_name,
                    ficha = excluded.ficha,
                    data_pagamento = NULL,
                    valor_pago = 0.0,
                    forma_pagamento = 'Trancado',
                    status = 'Trancado',
                    observacao = excluded.observacao,
                    updated_at = CURRENT_TIMESTAMP
                """,
                (student_id, student_name, ficha, m_ref, y_ref, observacao),
            )
            row = conn.execute(
                "SELECT * FROM pagamentos WHERE student_id = ? AND ano_referencia = ? AND mes_referencia = ?",
                (student_id, y_ref, m_ref),
            ).fetchone()
            if row:
                saved.append(_row_to_dict(row))
    return saved


def list_available_years() -> List[int]:
    init_payments_db()
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT DISTINCT ano_referencia FROM pagamentos ORDER BY ano_referencia"
        ).fetchall()
        years = {int(r["ano_referencia"]) for r in rows}
    years.update({2024, 2025, 2026, 2027})
    return sorted(years)


def sync_students_payments_from_db(students: List[Dict[str, Any]], year: int = 2026) -> None:
    """Sincroniza o dicionário payments_2026 e status de trancamento em STUDENTS com o SQLite."""
    rows = list_payments_by_year(year)
    by_student: Dict[str, Dict[str, str]] = {}
    for r in rows:
        label = MONTH_LABELS.get(r["month_ref"])
        if label:
            by_student.setdefault(r["student_id"], {})[label] = r["status"]

    for s in students:
        if s["id"] in by_student:
            if not s.get("payments_2026"):
                s["payments_2026"] = {m: None for m in MONTH_LABELS.values()}
            for m_label, st_val in by_student[s["id"]].items():
                s["payments_2026"][m_label] = st_val
            if by_student[s["id"]].get("DEZ") == "Trancado":
                s["status"] = "suspended"
                s["month_status"] = "Trancado"
            elif by_student[s["id"]].get("DEZ") == "Pago":
                s["status"] = "active"
                s["month_status"] = "Pago (Dez)"


def _row_to_dict(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "student_id": row["student_id"],
        "student_name": row["student_name"],
        "ficha": row["ficha"],
        "month_ref": row["mes_referencia"],
        "month_label": MONTH_LABELS.get(row["mes_referencia"], str(row["mes_referencia"])),
        "year_ref": row["ano_referencia"],
        "payment_date": row["data_pagamento"],
        "amount_paid": float(row["valor_pago"]),
        "payment_method": row["forma_pagamento"],
        "status": row["status"],
        "notes": row["observacao"],
        "updated_at": row["updated_at"],
    }

