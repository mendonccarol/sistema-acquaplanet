import openpyxl
import re
import unicodedata
import json
import datetime
import pprint
import os
import sys

ROOT_DIR = r'c:\Users\carol\OneDrive\Documentos\Projetos\sistema-academia-main'
EXCEL_PATH = os.path.join(ROOT_DIR, 'Cadastro (2).xlsx')
BACKEND_DIR = os.path.join(ROOT_DIR, 'sistema-academia-main', 'backend')
BACKEND_MOCK_PATH = os.path.join(BACKEND_DIR, 'app', 'data', 'mock_data.py')
FRONTEND_MOCK_PATH = os.path.join(ROOT_DIR, 'sistema-academia-main', 'frontend', 'src', 'services', 'mockData.ts')

sys.path.insert(0, BACKEND_DIR)
from app.core.sqlite_db import (
    DB_PATH,
    init_payments_db,
    get_connection,
    upsert_payment,
    MONTH_LABELS,
)

wb = openpyxl.load_workbook(EXCEL_PATH, data_only=True)


def norm_str(val):
    if val is None:
        return ''
    return re.sub(r'\s+', ' ', str(val)).strip()


def format_time_val(val):
    if val is None:
        return ''
    if isinstance(val, (datetime.time, datetime.datetime)):
        return f'{val.hour:02d}:{val.minute:02d}'
    s = norm_str(val)
    m = re.match(r'^(\d{1,2}):(\d{2}):00$', s)
    if m:
        return f'{int(m.group(1)):02d}:{m.group(2)}'
    return s


def parse_birth_val(val):
    """Returns (formatted_birth_date, day, month, year)."""
    if val is None:
        return (None, None, None, None)
    if isinstance(val, datetime.datetime):
        if val.year >= 2020:
            return (f'{val.day:02d}/{val.month:02d}', val.day, val.month, None)
        return (val.strftime('%Y-%m-%d'), val.day, val.month, val.year)
    s = norm_str(val)
    if not s or s == '00/00/00':
        return (None, None, None, None)
    m_full = re.match(r'^(\d{1,2})/(\d{1,2})/(\d{2,4})$', s)
    if m_full:
        d, m, y = int(m_full.group(1)), int(m_full.group(2)), int(m_full.group(3))
        if y < 100:
            y = 1900 + y if y > 25 else 2000 + y
        if y >= 2020:
            return (f'{d:02d}/{m:02d}', d, m, None)
        return (f'{y:04d}-{m:02d}-{d:02d}', d, m, y)
    m_short = re.match(r'^(\d{1,2})/(\d{1,2})$', s)
    if m_short:
        d, m = int(m_short.group(1)), int(m_short.group(2))
        return (f'{d:02d}/{m:02d}', d, m, None)
    return (s, None, None, None)


def format_ficha(val, fallback_idx):
    if val is None:
        return f'{fallback_idx:03d}'
    if isinstance(val, float):
        val = int(val)
    s = norm_str(val)
    if s.isdigit():
        return f'{int(s):03d}'
    return s


def clean_name_key(name):
    txt = unicodedata.normalize('NFKD', norm_str(name)).encode('ASCII', 'ignore').decode('ASCII')
    return re.sub(r'[^a-z0-9]+', ' ', txt.lower()).strip()


def clean_cpf_digits(cpf):
    return re.sub(r'\D', '', norm_str(cpf))


def parse_dec_payment(val):
    """Parses Column K (Dezembro/2026) value -> (paid: bool, payment_date: str | None, note: str | None)."""
    if val is None:
        return (False, None, None)
    if isinstance(val, datetime.datetime):
        return (True, val.strftime('%Y-%m-%d'), 'Pago conforme planilha Dez/2026')
    if isinstance(val, (int, float)):
        day = int(val)
        if 1 <= day <= 31:
            return (True, f'2026-12-{day:02d}', f'Pago dia {day:02d}/12/2026 (planilha)')
    s = norm_str(val)
    if not s:
        return (False, None, None)
    if s.isdigit():
        day = int(s)
        if 1 <= day <= 31:
            return (True, f'2026-12-{day:02d}', f'Pago dia {day:02d}/12/2026 (planilha)')
    return (True, '2026-12-01', f'Confirmado na planilha ({s})')


# ==============================================================================
# 0. ABA: NOTA FISCAL (para enriquecer valor exato da mensalidade e CPF)
# ==============================================================================
ws_nf = wb['NOTA FISCAL']
nf_by_cpf = {}
nf_by_name = {}
for r in range(4, ws_nf.max_row + 1):
    nm = norm_str(ws_nf.cell(r, 1).value)
    if not nm or nm.lower() == 'total geral':
        continue
    cpf_nf = norm_str(ws_nf.cell(r, 2).value)
    val_nf = ws_nf.cell(r, 3).value
    fee_nf = round(float(val_nf), 2) if isinstance(val_nf, (int, float)) else None
    entry = {'name': nm, 'cpf': cpf_nf, 'fee': fee_nf}
    if clean_cpf_digits(cpf_nf):
        nf_by_cpf[clean_cpf_digits(cpf_nf)] = entry
    nf_by_name[clean_name_key(nm)] = entry


# ==============================================================================
# 1. ABA: Cadastro_Geral_Acqua_Planet
# ==============================================================================
ws_cad = wb['Cadastro_Geral_Acqua_Planet']
MONTH_KEYS = ['JAN', 'FEV', 'MARÇ', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ']
TODAY_DAY = 15  # 2026-12-15

students = []
seeded_payments = []  # To seed SQLite

for r in range(3, ws_cad.max_row + 1):
    raw_name = ws_cad.cell(r, 2).value
    if raw_name is None or str(raw_name).strip().isdigit() or str(ws_cad.cell(r, 1).value).strip().upper() == 'TOTAL':
        continue

    idx = len(students) + 1
    sid = f's{idx:03d}'
    name = norm_str(raw_name)
    ficha = format_ficha(ws_cad.cell(r, 1).value, idx)
    phone = norm_str(ws_cad.cell(r, 3).value)
    birth_date, b_day, b_month, b_year = parse_birth_val(ws_cad.cell(r, 4).value)

    raw_dias = ws_cad.cell(r, 5).value
    if isinstance(raw_dias, (int, float)):
        schedule_days = f'{int(raw_dias)} dias'
    else:
        schedule_days = norm_str(raw_dias)

    schedule_time = format_time_val(ws_cad.cell(r, 6).value)

    raw_venc = ws_cad.cell(r, 7).value
    due_day = 10
    due_day_missing = True
    if raw_venc is not None:
        try:
            d = int(float(str(raw_venc).strip()))
            if 1 <= d <= 31:
                due_day = d
                due_day_missing = False
        except ValueError:
            m = re.search(r'\b(\d{1,2})\b', str(raw_venc))
            if m:
                d = int(m.group(1))
                if 1 <= d <= 31:
                    due_day = d
                    due_day_missing = False

    raw_mod = ws_cad.cell(r, 8).value
    modality_inferred = False
    if raw_mod is None:
        modality = 'Hidroginástica'
        modality_inferred = True
    else:
        modality = norm_str(raw_mod)

    cpf_val = norm_str(ws_cad.cell(r, 9).value)
    notes_raw = norm_str(ws_cad.cell(r, 10).value)

    email_val = ''
    email_match = re.search(r'[\w\.-]+@[\w\.-]+\.\w+', notes_raw)
    if email_match:
        email_val = email_match.group(0).lower()

    emergency_contact = None
    paren_match = re.search(r'\(([^)]+)\)', phone)
    if paren_match:
        emergency_contact = f'{paren_match.group(1)} - {phone}'

    # Detect yellow cells (FFFFFF00)
    pending_fields = []
    for c in range(1, 11):
        fill = ws_cad.cell(r, c).fill
        rgb = fill.start_color.rgb if fill and fill.fill_type and fill.start_color else None
        if rgb == 'FFFFFF00':
            col_header = norm_str(ws_cad.cell(1, c).value) or f'Coluna {c}'
            pending_fields.append(col_header)
    if modality_inferred:
        pending_fields.append('Modalidade (inferida como Hidroginástica)')

    # Plan & fee calculation (prefer exact fee from NOTA FISCAL if matched)
    d_low = schedule_days.lower()
    t_low = schedule_time.lower()
    is_livre = 'livre' in t_low or 'livre' in d_low or '2ª a 6ª' in d_low or '2ª, 3ª, 4ª, 5ª e 6ª' in d_low
    is_3x = not is_livre and (
        '3 dias' in d_low
        or len(re.findall(r'[2-6]ª', d_low)) >= 3
    )

    if modality.lower() == 'pilates':
        plan_val = 'Plano Pilates 2x'
        fee_val = 240.0
    elif is_livre:
        plan_val = 'Plano Acqua Livre Total'
        fee_val = 220.0
    elif is_3x:
        plan_val = 'Plano Hidroginástica Vitalidade 3x'
        fee_val = 190.0
    else:
        plan_val = 'Plano Hidroginástica Vitalidade 2x'
        fee_val = 160.0

    nf_match = nf_by_cpf.get(clean_cpf_digits(cpf_val)) if clean_cpf_digits(cpf_val) else None
    if nf_match and nf_match.get('fee'):
        fee_val = nf_match['fee']

    # Payment Col K (col 11) -> Dezembro 2026
    dec_paid, dec_date, dec_note = parse_dec_payment(ws_cad.cell(r, 11).value)

    # Payment method inference from notes
    pay_method = 'PIX' if 'pix' in notes_raw.lower() else 'Dinheiro'

    payments_2026 = {m: None for m in MONTH_KEYS}
    if dec_paid:
        payments_2026['DEZ'] = 'Pago'
        seeded_payments.append({
            'student_id': sid,
            'student_name': name,
            'ficha': ficha,
            'mes_referencia': 12,
            'ano_referencia': 2026,
            'data_pagamento': dec_date,
            'valor_pago': fee_val,
            'forma_pagamento': pay_method,
            'status': 'Pago',
            'observacao': dec_note or (notes_raw if notes_raw else None),
        })

    # Also check Cols L..W (cols 12..23 -> JAN..DEZ, e.g. Gerli R60 JAN=2026-12-15 -> Jan/2027)
    for offset, m_key in enumerate(MONTH_KEYS):
        c_val = ws_cad.cell(r, 12 + offset).value
        if c_val is not None:
            dt_str = c_val.strftime('%Y-%m-%d') if hasattr(c_val, 'strftime') else norm_str(c_val)
            seeded_payments.append({
                'student_id': sid,
                'student_name': name,
                'ficha': ficha,
                'mes_referencia': offset + 1,
                'ano_referencia': 2027,
                'data_pagamento': dt_str,
                'valor_pago': fee_val,
                'forma_pagamento': pay_method,
                'status': 'Pago',
                'observacao': f'Adiantamento {m_key}/2027 pago em {dt_str} (planilha)',
            })

    # Status calculation against Dec 15, 2026
    if dec_paid:
        status_val = 'active'
        month_status_val = 'Pago (Dez)'
    elif not due_day_missing and due_day < TODAY_DAY:
        status_val = 'overdue'
        month_status_val = 'Atrasado (Dez)'
    else:
        status_val = 'active'
        month_status_val = 'A Vencer (Dez)'

    note_parts = []
    if notes_raw:
        note_parts.append(notes_raw)
    if modality_inferred:
        note_parts.append('Modalidade inferida pela aba vagas hidro')

    students.append({
        'id': sid,
        'registration_number': ficha,
        'ficha': ficha,
        'name': name,
        'email': email_val,
        'phone': phone,
        'cpf': cpf_val,
        'birth_date': birth_date,
        'birth_day': b_day,
        'birth_month': b_month,
        'birth_year': b_year,
        'address': None,
        'schedule_time': schedule_time,
        'schedule_days': schedule_days,
        'modality': modality,
        'modalities': [modality],
        'plan': plan_val,
        'status': status_val,
        'month_status': month_status_val,
        'monthly_fee': fee_val,
        'due_day': due_day,
        'due_day_missing': due_day_missing,
        'emergency_contact': emergency_contact,
        'medical_notes': 'Atestado médico conforme ficha cadastral.',
        'medical_certificate': None,
        'notes': ' | '.join(note_parts) if note_parts else None,
        'needs_review': len(pending_fields) > 0,
        'pending_fields': pending_fields,
        'payments_2026': payments_2026,
        'enrolled_at': '2026-01-10',
    })


students_by_norm = {}
for s in students:
    students_by_norm.setdefault(clean_name_key(s['name']), []).append(s)


# ==============================================================================
# 2. ABA: vagas pilates
# ==============================================================================
ws_pil = wb['vagas pilates']
vagas_pilates = []
current_time = None
pilates_groups = {'2ª e 4ª': {}, '3ª e 5ª': {}}

for r in range(3, ws_pil.max_row + 1):
    t_val = ws_pil.cell(r, 1).value
    if t_val is not None:
        current_time = format_time_val(t_val)
        pilates_groups['2ª e 4ª'].setdefault(current_time, [])
        pilates_groups['3ª e 5ª'].setdefault(current_time, [])
    if not current_time:
        continue
    name_24 = norm_str(ws_pil.cell(r, 2).value)
    name_35 = norm_str(ws_pil.cell(r, 3).value)
    if name_24:
        pilates_groups['2ª e 4ª'][current_time].append(name_24)
    if name_35:
        pilates_groups['3ª e 5ª'][current_time].append(name_35)

PILATES_CAPACITY = 4
for time_slot in sorted(set(list(pilates_groups['2ª e 4ª'].keys()) + list(pilates_groups['3ª e 5ª'].keys()))):
    for days_label in ['2ª e 4ª', '3ª e 5ª']:
        occupants = pilates_groups[days_label].get(time_slot, [])
        slots_list = []
        for slot_num in range(1, PILATES_CAPACITY + 1):
            occ = occupants[slot_num - 1] if slot_num - 1 < len(occupants) else None
            slots_list.append({'slot_number': slot_num, 'student_name': occ})
        vagas_pilates.append({
            'id': f"vp-{time_slot.replace(':', '')}-{'24' if '2ª' in days_label else '35'}",
            'modality': 'Pilates',
            'time': time_slot,
            'days': days_label,
            'max_capacity': PILATES_CAPACITY,
            'occupied_count': len(occupants),
            'free_count': max(0, PILATES_CAPACITY - len(occupants)),
            'slots': slots_list,
        })


# ==============================================================================
# 3. ABA: vagas hidro
# ==============================================================================
ws_hid = wb['vagas hidro']
vagas_hidro = []

def parse_hidro_block(header_row, col_start, num_days):
    title = norm_str(ws_hid.cell(header_row, col_start).value)
    if not title:
        return None
    parts = [p.strip() for p in re.split(r'[—\-]', title)]
    time_raw = parts[1] if len(parts) >= 2 else ''
    m_t = re.match(r'^(\d{1,2}):(\d{2})$', time_raw)
    time_fmt = f'{int(m_t.group(1)):02d}:{m_t.group(2)}' if m_t else time_raw
    pool_raw = parts[2] if len(parts) >= 3 else 'Piscina'
    pool = 'Piscina Janela' if 'janela' in pool_raw.lower() else ('Piscina Porta' if 'porta' in pool_raw.lower() else pool_raw)

    days_headers = [norm_str(ws_hid.cell(header_row + 1, col_start + i).value) for i in range(1, num_days + 1)]
    group_label = '2ª, 4ª e 6ª' if num_days == 3 else '3ª e 5ª'

    extra_note = None
    if header_row == 1 and col_start == 6:
        extra_note = norm_str(ws_hid.cell(2, 11).value) or None

    slots = []
    r = header_row + 2
    while r <= ws_hid.max_row:
        next_title = ws_hid.cell(r, col_start).value
        if isinstance(next_title, str) and 'Hidroginástica' in next_title:
            break
        slot_num_val = ws_hid.cell(r, col_start).value
        if slot_num_val is None:
            r += 1
            continue
        if isinstance(slot_num_val, (int, float)):
            slot_num = int(slot_num_val)
            occ_by_day = {}
            for idx_d, d_name in enumerate(days_headers):
                val = norm_str(ws_hid.cell(r, col_start + 1 + idx_d).value)
                occ_by_day[d_name] = val if val else None
            slots.append({'slot_number': slot_num, 'occupants': occ_by_day})
        r += 1

    max_slots = len(slots)
    occupied_by_day = {d: sum(1 for sl in slots if sl['occupants'].get(d)) for d in days_headers}
    free_by_day = {d: max_slots - occupied_by_day[d] for d in days_headers}
    max_occ = max(occupied_by_day.values()) if occupied_by_day else 0

    return {
        'id': f"vh-{time_fmt.replace(':', '')}-{'janela' if 'Janela' in pool else 'porta'}-{'246' if num_days == 3 else '35'}",
        'title': f'{pool} — {time_fmt} ({group_label})',
        'raw_title': title,
        'time': time_fmt,
        'pool': pool,
        'group': group_label,
        'days': days_headers,
        'max_slots': max_slots,
        'occupied_by_day': occupied_by_day,
        'free_by_day': free_by_day,
        'peak_occupied': max_occ,
        'note': extra_note,
        'slots': slots,
    }


for r in range(1, ws_hid.max_row + 1):
    left_val = ws_hid.cell(r, 1).value
    if isinstance(left_val, str) and 'Hidroginástica' in left_val:
        day3 = norm_str(ws_hid.cell(r + 1, 4).value)
        num_days = 3 if '6ª' in day3 else 2
        b_left = parse_hidro_block(r, 1, num_days)
        if b_left:
            vagas_hidro.append(b_left)
        b_right = parse_hidro_block(r, 6, num_days)
        if b_right:
            vagas_hidro.append(b_right)


# ==============================================================================
# 4. CLASSES
# ==============================================================================
classes_list = []

def add_hour_str(hhmm, mins=50):
    m = re.match(r'^(\d{2}):(\d{2})$', hhmm)
    if not m:
        return hhmm
    total = int(m.group(1)) * 60 + int(m.group(2)) + mins
    return f'{total // 60:02d}:{total % 60:02d}'

for idx_h, vh in enumerate(vagas_hidro, start=1):
    matched_ids = []
    t_h = vh['time']
    is_246 = vh['group'].startswith('2ª, 4ª')
    for s in students:
        if s['modality'] != 'Hidroginástica':
            continue
        st = s['schedule_time']
        sd = s['schedule_days']
        if t_h in st or (t_h == '08:00' and ('08:' in st or '8:' in st)) or (t_h == '11:00' and '11:20' in st):
            if is_246 and any(d in sd for d in ['2ª', '4ª', '6ª', '3 dias', 'Livre']):
                if not ('3ª e 5ª' in sd and '2ª' not in sd and '4ª' not in sd and '6ª' not in sd):
                    matched_ids.append(s['id'])
            elif not is_246 and ('3ª' in sd or '5ª' in sd):
                matched_ids.append(s['id'])

    sheet_names = []
    for sl in vh['slots']:
        for d in vh['days']:
            occ = sl['occupants'].get(d)
            if occ and occ not in sheet_names:
                sheet_names.append(occ)

    classes_list.append({
        'id': f'c{idx_h:03d}',
        'title': f"Hidroginástica {vh['time']} — {vh['pool']} ({vh['group']})",
        'modality': 'Hidroginástica',
        'instructor_id': 'b0000000-0000-0000-0000-000000000005' if 'Janela' in vh['pool'] else 'b0000000-0000-0000-0000-000000000004',
        'instructor_name': 'Gabriel Costa' if 'Janela' in vh['pool'] else 'Beatriz Lima',
        'location': vh['pool'],
        'days_of_week': vh['group'],
        'start_time': vh['time'],
        'end_time': add_hour_str(vh['time']),
        'max_capacity': vh['max_slots'],
        'enrolled_count': vh['peak_occupied'],
        'students_enrolled': matched_ids[:vh['max_slots']],
        'sheet_occupants': sheet_names,
        'vacancy_ref': vh['id'],
    })

for idx_p, vp in enumerate(vagas_pilates, start=len(classes_list) + 1):
    matched_ids = []
    for s in students:
        if s['modality'] == 'Pilates' and vp['time'] in s['schedule_time']:
            if ('2ª' in vp['days'] and '2ª' in s['schedule_days']) or ('3ª' in vp['days'] and '3ª' in s['schedule_days']):
                matched_ids.append(s['id'])
    sheet_names = [sl['student_name'] for sl in vp['slots'] if sl['student_name']]
    classes_list.append({
        'id': f'c{idx_p:03d}',
        'title': f"Pilates {vp['time']} ({vp['days']})",
        'modality': 'Pilates',
        'instructor_id': 'b0000000-0000-0000-0000-000000000004',
        'instructor_name': 'Beatriz Lima',
        'location': 'Estúdio de Pilates',
        'days_of_week': vp['days'],
        'start_time': vp['time'],
        'end_time': add_hour_str(vp['time']),
        'max_capacity': vp['max_capacity'],
        'enrolled_count': vp['occupied_count'],
        'students_enrolled': matched_ids,
        'sheet_occupants': sheet_names,
        'vacancy_ref': vp['id'],
    })


# ==============================================================================
# 5. ABA: aniversarios
# ==============================================================================
ws_aniv = wb['aniversarios']
birthdays = []
for r in range(2, ws_aniv.max_row + 1):
    raw_name = ws_aniv.cell(r, 1).value
    if not raw_name:
        continue
    name = norm_str(raw_name)
    b_fmt, b_day, b_month, b_year = parse_birth_val(ws_aniv.cell(r, 2).value)

    matched_list = students_by_norm.get(clean_name_key(name), [])
    matched = matched_list[0] if matched_list else None
    if not matched and 'Manna' in name:
        for s in students:
            if 'manna' in s['name'].lower():
                matched = s
                break

    if b_fmt is None:
        display_date = 'Não informada'
    elif b_year is None and b_day and b_month:
        display_date = f'{b_day:02d}/{b_month:02d}'
    elif b_day and b_month and b_year:
        display_date = f'{b_day:02d}/{b_month:02d}/{b_year:04d}'
    else:
        display_date = str(b_fmt)

    birthdays.append({
        'id': f'b{len(birthdays) + 1:03d}',
        'name': name,
        'birth_date': b_fmt,
        'display_date': display_date,
        'day': b_day,
        'month': b_month,
        'year': b_year,
        'student_id': matched['id'] if matched else None,
        'ficha': matched['registration_number'] if matched else None,
        'phone': matched['phone'] if matched else None,
        'modality': ' / '.join(sorted(set(m['modality'] for m in matched_list))) if matched_list else (matched['modality'] if matched else None),
    })


# ==============================================================================
# 6. FINANCIAL TRANSACTIONS (refletindo pagamentos reais de Dezembro/2026!)
# ==============================================================================
expenses = [
    {
        'id': 'tx-exp-001',
        'description': 'Tratamento Químico e Cloração das Piscinas (Hipoclorito + Clarificante)',
        'type': 'expense',
        'category': 'Manutenção das Piscinas',
        'amount': 1450.00,
        'status': 'paid',
        'due_date': '2026-12-05',
        'paid_at': '2026-12-05T10:00:00',
        'student_id': None,
    },
    {
        'id': 'tx-exp-002',
        'description': 'Manutenção Preventiva das Bombas e Filtros de Areia',
        'type': 'expense',
        'category': 'Manutenção das Piscinas',
        'amount': 890.00,
        'status': 'paid',
        'due_date': '2026-12-08',
        'paid_at': '2026-12-08T15:20:00',
        'student_id': None,
    },
    {
        'id': 'tx-exp-003',
        'description': 'Conta de Energia Elétrica (Aquecedores Térmicos e Bombas)',
        'type': 'expense',
        'category': 'Contas de Consumo',
        'amount': 3240.00,
        'status': 'paid',
        'due_date': '2026-12-10',
        'paid_at': '2026-12-10T09:30:00',
        'student_id': None,
    },
    {
        'id': 'tx-exp-004',
        'description': 'Folha de Pagamento - Professores e Equipe Operacional',
        'type': 'expense',
        'category': 'Folha de Pagamento',
        'amount': 12800.00,
        'status': 'paid',
        'due_date': '2026-12-05',
        'paid_at': '2026-12-05T08:00:00',
        'student_id': None,
    },
    {
        'id': 'tx-exp-005',
        'description': 'Manutenção dos Aparelhos de Pilates & Equipamentos Aquáticos',
        'type': 'expense',
        'category': 'Equipamentos',
        'amount': 780.00,
        'status': 'paid',
        'due_date': '2026-12-12',
        'paid_at': '2026-12-12T14:10:00',
        'student_id': None,
    },
]

dec_map = {p['student_id']: p for p in seeded_payments if p['ano_referencia'] == 2026 and p['mes_referencia'] == 12}

transactions = []
for idx_t, s in enumerate(students, start=1):
    day = s['due_day']
    due_str = f'2026-12-{day:02d}'
    paid_info = dec_map.get(s['id'])
    if paid_info:
        tx_status = 'paid'
        paid_at = f"{paid_info['data_pagamento']}T10:30:00"
    elif s['status'] == 'overdue':
        tx_status = 'overdue'
        paid_at = None
    else:
        tx_status = 'pending'
        paid_at = None

    transactions.append({
        'id': f'tx{idx_t:03d}',
        'description': f"Mensalidade Dez/2026 - {s['name']} (Ficha #{s['registration_number']} | {s['modality']})",
        'type': 'income',
        'category': 'Mensalidade',
        'amount': s['monthly_fee'],
        'status': tx_status,
        'due_date': due_str,
        'paid_at': paid_at,
        'student_id': s['id'],
    })

transactions.extend(expenses)

profiles = [
    {
        'id': 'a0000000-0000-0000-0000-000000000001',
        'name': 'Caroline Mendonça',
        'email': 'caroline.mendonca@acquaplanet.com.br',
        'role': 'admin',
        'specialty': 'Administradora Geral & Financeiro',
        'avatar_url': 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150',
    },
    {
        'id': 'a0000000-0000-0000-0000-000000000002',
        'name': 'Marcio Viana',
        'email': 'marcio.viana@acquaplanet.com.br',
        'role': 'admin',
        'specialty': 'Gestor Financeiro & Contratos',
        'avatar_url': 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
    },
    {
        'id': 'b0000000-0000-0000-0000-000000000001',
        'name': 'Rodrigo Rocha',
        'email': 'rodrigo.natacao@acquaplanet.com.br',
        'role': 'teacher',
        'specialty': 'Natação Adulto & Master',
        'avatar_url': 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
    },
    {
        'id': 'b0000000-0000-0000-0000-000000000002',
        'name': 'Camila Duarte',
        'email': 'camila.musculacao@acquaplanet.com.br',
        'role': 'teacher',
        'specialty': 'Musculação & Treinamento Funcional',
        'avatar_url': 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150',
    },
    {
        'id': 'b0000000-0000-0000-0000-000000000003',
        'name': 'Lucas Ribeiro',
        'email': 'lucas.spinning@acquaplanet.com.br',
        'role': 'teacher',
        'specialty': 'Ciclismo Indoor & Cardio',
        'avatar_url': 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
    },
    {
        'id': 'b0000000-0000-0000-0000-000000000004',
        'name': 'Beatriz Lima',
        'email': 'beatriz.pilates@acquaplanet.com.br',
        'role': 'teacher',
        'specialty': 'Pilates e Hidroginástica',
        'avatar_url': 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150',
    },
    {
        'id': 'b0000000-0000-0000-0000-000000000005',
        'name': 'Gabriel Costa',
        'email': 'gabriel.hidro@acquaplanet.com.br',
        'role': 'teacher',
        'specialty': 'Hidroginástica & Piscinas',
        'avatar_url': 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150',
    },
]

checkins = [
    {
        'id': f'chk{i:03d}',
        'student_id': st['id'],
        'student_name': st['name'],
        'checked_in_at': f'2026-12-15T08:{10 + i * 5:02d}:00',
        'status': 'warning' if st['status'] == 'overdue' else 'authorized',
        'modality': st['modality'],
    }
    for i, st in enumerate(students[:4], start=1)
]

s_hidro_ex = next((s for s in students if s['modality'] == 'Hidroginástica'), students[0])
s_pilates_ex = next((s for s in students if s['modality'] == 'Pilates'), students[0])

workouts = [
    {
        'id': 'w001',
        'student_id': s_hidro_ex['id'],
        'student_name': s_hidro_ex['name'],
        'instructor_id': 'b0000000-0000-0000-0000-000000000005',
        'instructor_name': 'Gabriel Costa',
        'title': 'Condicionamento Hidroginástica & Mobilidade Articular',
        'modality': 'Hidroginástica',
        'notes': 'Série com ênfase em fortalecimento suave dos membros inferiores e respiração.',
        'exercises': [
            {'series': '3x 2 min', 'item': 'Marcha estacionária com elevação de joelhos', 'pace': 'Leve/Moderado'},
            {'series': '3x 15 rep', 'item': 'Abdução e adução de braços com halteres de espuma', 'pace': 'Contínuo'},
            {'series': '4x 1 min', 'item': 'Chute alternado segurando na borda', 'pace': 'Constante'},
            {'series': '5 min', 'item': 'Alongamento e relaxamento na piscina aquecida', 'pace': 'Suave'},
        ],
        'created_at': '2026-12-01',
    },
    {
        'id': 'w002',
        'student_id': s_pilates_ex['id'],
        'student_name': s_pilates_ex['name'],
        'instructor_id': 'b0000000-0000-0000-0000-000000000004',
        'instructor_name': 'Beatriz Lima',
        'title': 'Fortalecimento Postural & Core no Pilates',
        'modality': 'Pilates',
        'notes': 'Foco em estabilização lombar, alongamento axial e controle respiratório.',
        'exercises': [
            {'series': '3x 10 rep', 'item': 'Footwork no Reformer com carga leve', 'pace': 'Controlado'},
            {'series': '3x 8 rep', 'item': 'The Hundred adaptado com respiração fluida', 'pace': 'Constante'},
            {'series': '3x 10 rep', 'item': 'Bridging com mobilização articular da coluna', 'pace': 'Suave'},
            {'series': '5 min', 'item': 'Soltura e alongamento global no Cadillac', 'pace': 'Regenerativo'},
        ],
        'created_at': '2026-12-03',
    },
]

nfse_config = {
    'id': 'cfg001',
    'cnpj': '12.345.678/0001-95',
    'corporate_name': 'ACQUA PLANET ACADEMIA E CENTRO AQUATICO LTDA - ME',
    'trade_name': 'Acqua Planet Academia',
    'municipal_inscription': 'ISG-98472-01',
    'ibge_city_code': '3304904',
    'simple_national_regime': 'optante',
    'special_tax_regime': 'nenhum',
    'default_ctribnac': '06.04.01',
    'default_service_desc': 'Serviços de atividades físicas, hidroginástica, pilates e natação - Simples Nacional',
    'iss_rate': 2.0,
    'iss_retention_type': 'nao_retido',
    'environment': 'homologation',
    'dps_series': '1',
    'next_dps_number': 105,
}

cpf_students = [s for s in students if s['cpf']]
s_nf1 = cpf_students[0] if len(cpf_students) > 0 else students[0]
s_nf2 = cpf_students[1] if len(cpf_students) > 1 else students[1]

nfse_batches = [
    {
        'id': 'batch-2026-12-01',
        'batch_number': 'LOTE-202612-001',
        'competence': '2026-12',
        'status': 'in_review',
        'total_items': 2,
        'total_amount': s_nf1['monthly_fee'] + s_nf2['monthly_fee'],
        'created_by': 'Caroline Mendonça',
        'approved_by': None,
        'approved_at': None,
        'notes': 'Lote regular de mensalidades - Dezembro/2026',
        'created_at': '2026-12-15T10:00:00',
    },
]

nfse_items = [
    {
        'id': 'item-001',
        'batch_id': 'batch-2026-12-01',
        'transaction_id': 'tx002',
        'student_id': s_nf1['id'],
        'idempotency_key': f"12345678000195_{s_nf1['id']}_2026-12",
        'student_name': s_nf1['name'],
        'student_cpf': s_nf1['cpf'],
        'amount': s_nf1['monthly_fee'],
        'ctribnac': '06.04.01',
        'service_description': f"Serviços de atividades físicas - {s_nf1['name']} - Competência 12/2026",
        'dps_series': '1',
        'dps_number': 101,
        'dps_id': 'DPS330490411234567800019500001000000000000101',
        'status': 'in_review',
        'nfse_number': None,
        'nfse_key': None,
        'verification_code': None,
        'error_message': None,
        'transmitted_at': None,
        'created_at': '2026-12-15T10:00:00',
    },
    {
        'id': 'item-002',
        'batch_id': 'batch-2026-12-01',
        'transaction_id': 'tx003',
        'student_id': s_nf2['id'],
        'idempotency_key': f"12345678000195_{s_nf2['id']}_2026-12",
        'student_name': s_nf2['name'],
        'student_cpf': s_nf2['cpf'],
        'amount': s_nf2['monthly_fee'],
        'ctribnac': '06.04.01',
        'service_description': f"Serviços de atividades físicas - {s_nf2['name']} - Competência 12/2026",
        'dps_series': '1',
        'dps_number': 102,
        'dps_id': 'DPS330490411234567800019500001000000000000102',
        'status': 'in_review',
        'nfse_number': None,
        'nfse_key': None,
        'verification_code': None,
        'error_message': None,
        'transmitted_at': None,
        'created_at': '2026-12-15T10:00:00',
    },
]

# WRITE BACKEND MOCK_DATA.PY
with open(BACKEND_MOCK_PATH, 'w', encoding='utf-8') as f:
    f.write('# -*- coding: utf-8 -*-\n')
    f.write('# Gerado automaticamente a partir de Cadastro (2).xlsx\n\n')
    f.write('PROFILES = ' + pprint.pformat(profiles, width=120, sort_dicts=False) + '\n\n')
    f.write('STUDENTS = ' + pprint.pformat(students, width=120, sort_dicts=False) + '\n\n')
    f.write('CLASSES = ' + pprint.pformat(classes_list, width=120, sort_dicts=False) + '\n\n')
    f.write('VAGAS_HIDRO = ' + pprint.pformat(vagas_hidro, width=120, sort_dicts=False) + '\n\n')
    f.write('VAGAS_PILATES = ' + pprint.pformat(vagas_pilates, width=120, sort_dicts=False) + '\n\n')
    f.write('BIRTHDAYS = ' + pprint.pformat(birthdays, width=120, sort_dicts=False) + '\n\n')
    f.write('FINANCIAL_TRANSACTIONS = ' + pprint.pformat(transactions, width=120, sort_dicts=False) + '\n\n')
    f.write('WORKOUTS = ' + pprint.pformat(workouts, width=120, sort_dicts=False) + '\n\n')
    f.write('CHECK_INS = ' + pprint.pformat(checkins, width=120, sort_dicts=False) + '\n\n')
    f.write('NFSE_COMPANY_CONFIG = ' + pprint.pformat(nfse_config, width=120, sort_dicts=False) + '\n\n')
    f.write('NFSE_BATCHES = ' + pprint.pformat(nfse_batches, width=120, sort_dicts=False) + '\n\n')
    f.write('NFSE_ITEMS = ' + pprint.pformat(nfse_items, width=120, sort_dicts=False) + '\n')

# SEED SQLITE DB WITH REAL PAYMENTS FROM CADASTRO (2).XLSX
init_payments_db()
for p in seeded_payments:
    upsert_payment(
        student_id=p['student_id'],
        student_name=p['student_name'],
        ficha=p['ficha'],
        mes_referencia=p['mes_referencia'],
        ano_referencia=p['ano_referencia'],
        data_pagamento=p['data_pagamento'],
        valor_pago=p['valor_pago'],
        forma_pagamento=p['forma_pagamento'],
        status=p['status'],
        observacao=p['observacao'],
    )

# Also prepare initial seeded payments list for frontend fallback
with get_connection() as conn:
    db_rows = conn.execute('SELECT * FROM pagamentos ORDER BY ano_referencia, student_id, mes_referencia').fetchall()
    initial_payments_ts = [
        {
            'id': r['id'],
            'student_id': r['student_id'],
            'student_name': r['student_name'],
            'ficha': r['ficha'],
            'month_ref': r['mes_referencia'],
            'month_label': MONTH_LABELS.get(r['mes_referencia'], str(r['mes_referencia'])),
            'year_ref': r['ano_referencia'],
            'payment_date': r['data_pagamento'],
            'amount_paid': float(r['valor_pago']),
            'payment_method': r['forma_pagamento'],
            'status': r['status'],
            'notes': r['observacao'],
            'updated_at': r['updated_at'],
        }
        for r in db_rows
    ]

# WRITE FRONTEND MOCKDATA.TS
with open(FRONTEND_MOCK_PATH, 'w', encoding='utf-8') as f:
    f.write(
        "import { UserProfile, Student, GymClass, HidroVacancyBlock, PilatesVacancySlot, BirthdayRecord, FinancialTransaction, AnnualPaymentRecord, Workout, CheckInRecord, NfseCompanyConfig, NfseBatch, NfseItem } from '../types';\n\n"
    )
    f.write('export const INITIAL_PROFILES: UserProfile[] = ' + json.dumps(profiles, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_STUDENTS: Student[] = ' + json.dumps(students, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_CLASSES: GymClass[] = ' + json.dumps(classes_list, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_VAGAS_HIDRO: HidroVacancyBlock[] = ' + json.dumps(vagas_hidro, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_VAGAS_PILATES: PilatesVacancySlot[] = ' + json.dumps(vagas_pilates, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_BIRTHDAYS: BirthdayRecord[] = ' + json.dumps(birthdays, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_TRANSACTIONS: FinancialTransaction[] = ' + json.dumps(transactions, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_ANNUAL_PAYMENTS: AnnualPaymentRecord[] = ' + json.dumps(initial_payments_ts, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_WORKOUTS: Workout[] = ' + json.dumps(workouts, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_CHECKINS: CheckInRecord[] = ' + json.dumps(checkins, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_NFSE_CONFIG: NfseCompanyConfig = ' + json.dumps(nfse_config, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_NFSE_BATCHES: NfseBatch[] = ' + json.dumps(nfse_batches, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_NFSE_ITEMS: NfseItem[] = ' + json.dumps(nfse_items, indent=2, ensure_ascii=False) + ';\n')

paid_dec = sum(1 for s in students if s['payments_2026']['DEZ'] == 'Pago')
overdue_dec = sum(1 for s in students if s['status'] == 'overdue')
upcoming_dec = sum(1 for s in students if not s['payments_2026']['DEZ'] and s['status'] != 'overdue')
print(f'Migrated Cadastro (2).xlsx -> SQLite ({DB_PATH})!')
print(f'Students: {len(students)} | Pago Dez: {paid_dec} | Atrasado Dez (<15): {overdue_dec} | A Vencer Dez (>=15): {upcoming_dec}')
print(f'Seeded SQLite payments total: {len(initial_payments_ts)}')
