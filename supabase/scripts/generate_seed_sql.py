# -*- coding: utf-8 -*-
"""
Gera o arquivo local `supabase/seed_data.local.sql` contendo todos os dados reais
do sistema atual (mock_data.py + acqua_planet.db) prontos para importar no SQL Editor
do Supabase após executar `supabase/migrations/001_initial_schema.sql`.

O arquivo gerado termina em `.local.sql` e fica ignorado pelo `.gitignore` para evitar
exposição de dados pessoais (LGPD) no repositório Git.
"""

import json
import os
import sqlite3
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "sistema-academia-main" / "sistema-academia-main" / "backend"
OUTPUT_FILE = ROOT_DIR / "supabase" / "seed_data.local.sql"

sys.path.insert(0, str(BACKEND_DIR))
from app.data import mock_data  # noqa: E402


def sql_str(value) -> str:
    if value is None:
        return "NULL"
    s = str(value).replace("'", "''")
    return f"'{s}'"


def sql_num(value, default=0) -> str:
    if value is None:
        return "NULL" if default is None else str(default)
    return str(value)


def sql_bool(value) -> str:
    return "TRUE" if bool(value) else "FALSE"


def sql_text_array(values) -> str:
    if not values:
        return "'{}'::text[]"
    items = [sql_str(v) for v in values if v is not None]
    if not items:
        return "'{}'::text[]"
    return f"ARRAY[{', '.join(items)}]::text[]"


def sql_jsonb(value) -> str:
    raw = json.dumps(value if value is not None else {}, ensure_ascii=False)
    escaped = raw.replace("'", "''")
    return f"'{escaped}'::jsonb"


def main() -> None:
    lines: list[str] = [
        "-- =============================================================================",
        "-- Carga inicial de dados reais - Acqua Planet",
        "-- Execute no Supabase SQL Editor APÓS rodar 001_initial_schema.sql",
        "-- ATENÇÃO: contém dados pessoais de alunos (NÃO versionar no Git)",
        "-- =============================================================================",
        "BEGIN;",
        "",
    ]

    # 1. Students
    valid_student_ids = set()
    lines.append("-- 1. ALUNOS")
    for s in mock_data.STUDENTS:
        sid = s["id"]
        valid_student_ids.add(sid)
        lines.append(
            "INSERT INTO public.students ("
            "id, registration_number, ficha, name, email, phone, cpf, address, "
            "birth_date, birth_day, birth_month, birth_year, schedule_time, schedule_days, "
            "modality, modalities, plan, status, month_status, monthly_fee, due_day, "
            "due_day_missing, emergency_contact, medical_notes, medical_certificate, "
            "notes, needs_review, pending_fields, payments_2026, enrolled_at"
            ") VALUES ("
            f"{sql_str(sid)}, {sql_str(s.get('registration_number'))}, {sql_str(s.get('ficha'))}, "
            f"{sql_str(s.get('name', ''))}, {sql_str(s.get('email') or '')}, {sql_str(s.get('phone') or '')}, "
            f"{sql_str(s.get('cpf') or '')}, {sql_str(s.get('address'))}, "
            f"{sql_str(s.get('birth_date'))}, {sql_num(s.get('birth_day'), None)}, "
            f"{sql_num(s.get('birth_month'), None)}, {sql_num(s.get('birth_year'), None)}, "
            f"{sql_str(s.get('schedule_time'))}, {sql_str(s.get('schedule_days'))}, "
            f"{sql_str(s.get('modality'))}, {sql_text_array(s.get('modalities') or [])}, "
            f"{sql_str(s.get('plan') or 'Plano Acqua')}, {sql_str(s.get('status') or 'active')}, "
            f"{sql_str(s.get('month_status'))}, {sql_num(s.get('monthly_fee'), 180.0)}, "
            f"{sql_num(s.get('due_day'), 10)}, {sql_bool(s.get('due_day_missing'))}, "
            f"{sql_str(s.get('emergency_contact'))}, {sql_str(s.get('medical_notes'))}, "
            f"{sql_str(s.get('medical_certificate'))}, {sql_str(s.get('notes'))}, "
            f"{sql_bool(s.get('needs_review'))}, {sql_text_array(s.get('pending_fields') or [])}, "
            f"{sql_jsonb(s.get('payments_2026') or {})}, {sql_str(s.get('enrolled_at') or '2026-01-01')}"
            ") ON CONFLICT (id) DO NOTHING;"
        )
    lines.append("")

    # 2. Annual payments from SQLite (acqua_planet.db)
    db_path = BACKEND_DIR / "acqua_planet.db"
    payments_count = 0
    if db_path.exists():
        lines.append("-- 2. PAGAMENTOS ANUAIS (importados do SQLite acqua_planet.db)")
        conn = sqlite3.connect(str(db_path))
        conn.row_factory = sqlite3.Row
        rows = conn.execute("SELECT * FROM pagamentos ORDER BY ano_referencia, mes_referencia, student_id").fetchall()
        conn.close()
        for r in rows:
            if r["student_id"] not in valid_student_ids:
                continue
            payments_count += 1
            lines.append(
                "INSERT INTO public.annual_payments ("
                "student_id, student_name, ficha, month_ref, year_ref, "
                "payment_date, amount_paid, payment_method, status, notes"
                ") VALUES ("
                f"{sql_str(r['student_id'])}, {sql_str(r['student_name'])}, {sql_str(r['ficha'])}, "
                f"{sql_num(r['mes_referencia'])}, {sql_num(r['ano_referencia'])}, "
                f"{sql_str(r['data_pagamento'])}, {sql_num(r['valor_pago'], 0.0)}, "
                f"{sql_str(r['forma_pagamento'] or 'PIX')}, {sql_str(r['status'] or 'Pago')}, "
                f"{sql_str(r['observacao'])}"
                ") ON CONFLICT (student_id, year_ref, month_ref) DO NOTHING;"
            )
        lines.append("")

    # 3. Classes
    lines.append("-- 3. TURMAS")
    for c in mock_data.CLASSES:
        lines.append(
            "INSERT INTO public.classes ("
            "id, title, modality, instructor_id, instructor_name, location, "
            "days_of_week, start_time, end_time, max_capacity, enrolled_count, "
            "students_enrolled, sheet_occupants, vacancy_ref"
            ") VALUES ("
            f"{sql_str(c['id'])}, {sql_str(c['title'])}, {sql_str(c['modality'])}, "
            f"{sql_str(c.get('instructor_id') or '')}, {sql_str(c.get('instructor_name') or '')}, "
            f"{sql_str(c.get('location') or '')}, {sql_str(c.get('days_of_week') or '')}, "
            f"{sql_str(c.get('start_time') or '')}, {sql_str(c.get('end_time') or '')}, "
            f"{sql_num(c.get('max_capacity'), 15)}, {sql_num(c.get('enrolled_count'), 0)}, "
            f"{sql_text_array(c.get('students_enrolled') or [])}, "
            f"{sql_text_array(c.get('sheet_occupants') or [])}, {sql_str(c.get('vacancy_ref'))}"
            ") ON CONFLICT (id) DO NOTHING;"
        )
    lines.append("")

    # 4. Vagas Hidro
    lines.append("-- 4. VAGAS HIDROGINÁSTICA")
    for idx, b in enumerate(mock_data.VAGAS_HIDRO):
        lines.append(
            "INSERT INTO public.hidro_vacancy_blocks ("
            "id, title, raw_title, time, pool, group_name, days, max_slots, "
            "occupied_by_day, free_by_day, peak_occupied, note, slots, sort_order"
            ") VALUES ("
            f"{sql_str(b['id'])}, {sql_str(b['title'])}, {sql_str(b.get('raw_title') or b['title'])}, "
            f"{sql_str(b['time'])}, {sql_str(b['pool'])}, {sql_str(b['group'])}, "
            f"{sql_text_array(b.get('days') or [])}, {sql_num(b.get('max_slots'), 10)}, "
            f"{sql_jsonb(b.get('occupied_by_day') or {})}, {sql_jsonb(b.get('free_by_day') or {})}, "
            f"{sql_num(b.get('peak_occupied'), 0)}, {sql_str(b.get('note'))}, "
            f"{sql_jsonb(b.get('slots') or [])}, {idx}"
            ") ON CONFLICT (id) DO NOTHING;"
        )
    lines.append("")

    # 5. Vagas Pilates
    lines.append("-- 5. VAGAS PILATES")
    for idx, p in enumerate(mock_data.VAGAS_PILATES):
        lines.append(
            "INSERT INTO public.pilates_vacancy_slots ("
            "id, modality, time, days, max_capacity, occupied_count, free_count, slots, sort_order"
            ") VALUES ("
            f"{sql_str(p['id'])}, {sql_str(p['modality'])}, {sql_str(p['time'])}, "
            f"{sql_str(p['days'])}, {sql_num(p.get('max_capacity'), 4)}, "
            f"{sql_num(p.get('occupied_count'), 0)}, {sql_num(p.get('free_count'), 0)}, "
            f"{sql_jsonb(p.get('slots') or [])}, {idx}"
            ") ON CONFLICT (id) DO NOTHING;"
        )
    lines.append("")

    # 6. Birthdays
    lines.append("-- 6. ANIVERSARIANTES")
    for b in mock_data.BIRTHDAYS:
        st_id = b.get("student_id")
        if st_id not in valid_student_ids:
            st_id = None
        lines.append(
            "INSERT INTO public.birthdays ("
            "id, name, birth_date, display_date, day, month, year, student_id, ficha, phone, modality"
            ") VALUES ("
            f"{sql_str(b['id'])}, {sql_str(b['name'])}, {sql_str(b.get('birth_date'))}, "
            f"{sql_str(b.get('display_date') or '')}, {sql_num(b.get('day'), None)}, "
            f"{sql_num(b.get('month'), None)}, {sql_num(b.get('year'), None)}, "
            f"{sql_str(st_id)}, {sql_str(b.get('ficha'))}, {sql_str(b.get('phone'))}, "
            f"{sql_str(b.get('modality'))}"
            ") ON CONFLICT (id) DO NOTHING;"
        )
    lines.append("")

    # 7. Financial Transactions (ignora despesas fictícias do protótipo antigo)
    lines.append("-- 7. TRANSAÇÕES FINANCEIRAS (somente receitas reais da planilha)")
    for tx in mock_data.FINANCIAL_TRANSACTIONS:
        if tx.get("type") == "expense":
            continue
        st_id = tx.get("student_id")
        if st_id not in valid_student_ids:
            st_id = None
        lines.append(
            "INSERT INTO public.financial_transactions ("
            "id, description, type, category, amount, status, due_date, paid_at, student_id"
            ") VALUES ("
            f"{sql_str(tx['id'])}, {sql_str(tx['description'])}, {sql_str(tx['type'])}, "
            f"{sql_str(tx['category'])}, {sql_num(tx['amount'], 0.0)}, {sql_str(tx['status'])}, "
            f"{sql_str(tx['due_date'])}, {sql_str(tx.get('paid_at'))}, {sql_str(st_id)}"
            ") ON CONFLICT (id) DO NOTHING;"
        )
    lines.append("")

    # 8. Workouts
    lines.append("-- 8. FICHAS DE TREINO")
    for w in mock_data.WORKOUTS:
        if w["student_id"] not in valid_student_ids:
            continue
        lines.append(
            "INSERT INTO public.workouts ("
            "id, student_id, student_name, instructor_id, instructor_name, "
            "title, modality, notes, exercises, created_at"
            ") VALUES ("
            f"{sql_str(w['id'])}, {sql_str(w['student_id'])}, {sql_str(w['student_name'])}, "
            f"{sql_str(w['instructor_id'])}, {sql_str(w['instructor_name'])}, "
            f"{sql_str(w['title'])}, {sql_str(w['modality'])}, {sql_str(w.get('notes'))}, "
            f"{sql_jsonb(w.get('exercises') or [])}, {sql_str(w.get('created_at') or '2026-01-01')}"
            ") ON CONFLICT (id) DO NOTHING;"
        )
    lines.append("")

    # 9. Check-ins
    lines.append("-- 9. CHECK-INS")
    for chk in mock_data.CHECK_INS:
        if chk["student_id"] not in valid_student_ids:
            continue
        lines.append(
            "INSERT INTO public.check_ins ("
            "id, student_id, student_name, checked_in_at, status, modality"
            ") VALUES ("
            f"{sql_str(chk['id'])}, {sql_str(chk['student_id'])}, {sql_str(chk['student_name'])}, "
            f"{sql_str(chk['checked_in_at'])}, {sql_str(chk['status'])}, {sql_str(chk.get('modality') or '')}"
            ") ON CONFLICT (id) DO NOTHING;"
        )
    lines.append("")

    lines.append("COMMIT;")
    lines.append("")

    os.makedirs(OUTPUT_FILE.parent, exist_ok=True)
    OUTPUT_FILE.write_text("\n".join(lines), encoding="utf-8")
    print(f"Seed gerado com sucesso em: {OUTPUT_FILE}")
    print(
        f"Totais: {len(mock_data.STUDENTS)} alunos, {payments_count} pagamentos, "
        f"{len(mock_data.CLASSES)} turmas, {len(mock_data.VAGAS_HIDRO)} blocos hidro, "
        f"{len(mock_data.VAGAS_PILATES)} horarios pilates, {len(mock_data.BIRTHDAYS)} aniversariantes, "
        f"{len(mock_data.FINANCIAL_TRANSACTIONS)} transacoes."
    )


if __name__ == "__main__":
    main()
