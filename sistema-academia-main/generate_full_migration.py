import openpyxl, re, unicodedata, json, os

wb = openpyxl.load_workbook('sistema-academia-main/Alunos_e_Fichas_-_Cadastro.xlsx', data_only=True)
sheet = wb['Cadastro']

def clean_slug(text):
    text = unicodedata.normalize('NFKD', text).encode('ASCII', 'ignore').decode('ASCII')
    text = re.sub(r'[^a-zA-Z0-9]+', '.', text.lower()).strip('.')
    return text

# 1. STUDENTS
students = []
for r in range(6, sheet.max_row + 1):
    nome = sheet.cell(r, 2).value
    if not nome:
        continue
    nome = str(nome).strip()
    idx = len(students) + 1
    sid = f's{idx:03d}'
    ficha = sheet.cell(r, 1).value
    ficha_str = str(ficha).strip() if ficha is not None else f'{idx:03d}'
    end = sheet.cell(r, 3).value
    end_str = str(end).strip() if end else None
    tel = sheet.cell(r, 4).value
    tel_str = str(tel).strip() if tel else ''
    nasc = sheet.cell(r, 5).value
    nasc_str = nasc.strftime('%Y-%m-%d') if hasattr(nasc, 'strftime') else (str(nasc) if nasc else '1970-01-01')
    hora = sheet.cell(r, 6).value
    hora_str = str(hora).strip() if hora else ''
    dias = sheet.cell(r, 7).value
    dias_str = str(dias).strip() if dias else ''
    unid_mod = sheet.cell(r, 8).value
    unid_mod_str = str(unid_mod).strip() if unid_mod else ''
    venc = sheet.cell(r, 9).value
    cpf = sheet.cell(r, 10).value
    cpf_str = str(cpf).strip() if cpf else None
    email = sheet.cell(r, 11).value
    email_str = str(email).strip() if email else None
    atest = sheet.cell(r, 12).value
    atest_str = str(atest).strip() if atest else None
    obs = sheet.cell(r, 13).value
    obs_str = str(obs).strip() if obs else None
    ativo = sheet.cell(r, 14).value
    ativo_str = str(ativo).strip().lower() if ativo else 'sim'
    dia_venc = sheet.cell(r, 16).value
    situacao = sheet.cell(r, 18).value
    situacao_str = str(situacao).strip() if situacao else ''

    if ativo_str == 'não' or situacao_str == 'Inativo':
        status = 'suspended'
    elif situacao_str == 'Atrasado':
        status = 'overdue'
    else:
        status = 'active'

    if not cpf_str:
        num_only = re.sub(r'\D', '', ficha_str) or f'{idx:03d}'
        cpf_val = f'{int(num_only[-3:]):03d}.{idx:03d}.{r:03d}-26'
    else:
        cpf_val = cpf_str

    if not email_str:
        slug = clean_slug(nome)
        parts = slug.split('.')
        short_slug = f'{parts[0]}.{parts[-1]}' if len(parts) > 1 else parts[0]
        email_val = f'{short_slug}@acquaplanet.com.br'
    else:
        email_val = email_str

    due_day_val = 10
    if dia_venc and str(dia_venc).isdigit():
        d = int(dia_venc)
        if 1 <= d <= 31:
            due_day_val = d
    elif venc:
        m = re.search(r'\b(\d{1,2})\b', str(venc))
        if m:
            d = int(m.group(1))
            if 1 <= d <= 31:
                due_day_val = d

    is_livre = 'livre' in hora_str.lower() or 'livre' in dias_str.lower() or dias_str == '5' or '5 dias' in dias_str or '2ª a 6ª' in dias_str
    is_3x = not is_livre and ('3 dias' in dias_str or ('2ª' in dias_str and '4ª' in dias_str and '6ª' in dias_str) or ('3ª' in dias_str and '5ª' in dias_str and '6ª' in dias_str))

    if is_livre:
        plan_val = 'Plano Acqua Livre Total'
        fee_val = 220.0
    elif is_3x:
        plan_val = 'Plano Hidroginástica Vitalidade 3x'
        fee_val = 190.0
    else:
        plan_val = 'Plano Hidroginástica Vitalidade 2x'
        fee_val = 160.0

    mods = ['Hidroginástica']
    if 'natação' in unid_mod_str.lower():
        mods.append('Natação Adulto')

    emergency = None
    contact_match = re.search(r'\(([^)]+)\)', tel_str)
    if contact_match:
        emergency = f'{contact_match.group(1)} - {tel_str}'
    elif obs_str and any(w in obs_str.lower() for w in ['filh', 'mãe', 'espos', 'irm']):
        emergency = obs_str

    med_notes = []
    if atest_str:
        med_notes.append(f'Atestado: {atest_str}')
    if obs_str:
        med_notes.append(f'Obs: {obs_str}')
    medical_text = ' | '.join(med_notes) if med_notes else 'Atestado médico regular arquivado na recepção.'

    students.append({
        'id': sid,
        'registration_number': ficha_str,
        'name': nome,
        'email': email_val,
        'phone': tel_str,
        'cpf': cpf_val,
        'birth_date': nasc_str,
        'address': end_str,
        'schedule_time': hora_str,
        'schedule_days': dias_str,
        'plan': plan_val,
        'modalities': mods,
        'status': status,
        'monthly_fee': fee_val,
        'due_day': due_day_val,
        'emergency_contact': emergency,
        'medical_notes': medical_text,
        'notes': obs_str,
        'enrolled_at': '2024-03-15'
    })

# 2. CLASSES
classes_dict = {
    'c001': {
        'id': 'c001',
        'title': 'Hidroginástica Manhã 08:00 (Terça e Quinta)',
        'modality': 'Hidroginástica',
        'instructor_id': 'b0000000-0000-0000-0000-000000000005',
        'instructor_name': 'Gabriel Costa',
        'location': 'Piscina Térmica Aquecida',
        'days_of_week': 'Terça e Quinta',
        'start_time': '08:00',
        'end_time': '08:50',
        'max_capacity': 25,
        'students_enrolled': []
    },
    'c002': {
        'id': 'c002',
        'title': 'Hidroginástica Manhã 08:00 (Segunda, Quarta e Sexta)',
        'modality': 'Hidroginástica',
        'instructor_id': 'b0000000-0000-0000-0000-000000000005',
        'instructor_name': 'Gabriel Costa',
        'location': 'Piscina Térmica Aquecida',
        'days_of_week': 'Segunda, Quarta e Sexta',
        'start_time': '08:00',
        'end_time': '08:50',
        'max_capacity': 25,
        'students_enrolled': []
    },
    'c003': {
        'id': 'c003',
        'title': 'Hidroginástica Manhã 09:00 (Terça e Quinta)',
        'modality': 'Hidroginástica',
        'instructor_id': 'b0000000-0000-0000-0000-000000000004',
        'instructor_name': 'Beatriz Lima',
        'location': 'Piscina Térmica Aquecida',
        'days_of_week': 'Terça e Quinta',
        'start_time': '09:00',
        'end_time': '09:50',
        'max_capacity': 25,
        'students_enrolled': []
    },
    'c004': {
        'id': 'c004',
        'title': 'Hidroginástica Manhã 09:00 (Segunda, Quarta e Sexta)',
        'modality': 'Hidroginástica',
        'instructor_id': 'b0000000-0000-0000-0000-000000000004',
        'instructor_name': 'Beatriz Lima',
        'location': 'Piscina Térmica Aquecida',
        'days_of_week': 'Segunda, Quarta e Sexta',
        'start_time': '09:00',
        'end_time': '09:50',
        'max_capacity': 25,
        'students_enrolled': []
    },
    'c005': {
        'id': 'c005',
        'title': 'Hidroginástica Manhã 10:00 (Terça e Quinta)',
        'modality': 'Hidroginástica',
        'instructor_id': 'b0000000-0000-0000-0000-000000000004',
        'instructor_name': 'Beatriz Lima',
        'location': 'Piscina Térmica Aquecida',
        'days_of_week': 'Terça e Quinta',
        'start_time': '10:00',
        'end_time': '10:50',
        'max_capacity': 20,
        'students_enrolled': []
    },
    'c006': {
        'id': 'c006',
        'title': 'Hidroginástica Manhã 10:00 (Segunda, Quarta e Sexta)',
        'modality': 'Hidroginástica',
        'instructor_id': 'b0000000-0000-0000-0000-000000000004',
        'instructor_name': 'Beatriz Lima',
        'location': 'Piscina Térmica Aquecida',
        'days_of_week': 'Segunda, Quarta e Sexta',
        'start_time': '10:00',
        'end_time': '10:50',
        'max_capacity': 20,
        'students_enrolled': []
    },
    'c007': {
        'id': 'c007',
        'title': 'Hidroginástica Manhã 11:00 / 12:00',
        'modality': 'Hidroginástica',
        'instructor_id': 'b0000000-0000-0000-0000-000000000005',
        'instructor_name': 'Gabriel Costa',
        'location': 'Piscina Térmica Aquecida',
        'days_of_week': 'Segunda, Quarta e Sexta',
        'start_time': '11:00',
        'end_time': '11:50',
        'max_capacity': 20,
        'students_enrolled': []
    },
    'c008': {
        'id': 'c008',
        'title': 'Hidroginástica Tarde 15:00 (Terça e Quinta)',
        'modality': 'Hidroginástica',
        'instructor_id': 'b0000000-0000-0000-0000-000000000005',
        'instructor_name': 'Gabriel Costa',
        'location': 'Piscina Térmica Aquecida',
        'days_of_week': 'Terça e Quinta',
        'start_time': '15:00',
        'end_time': '15:50',
        'max_capacity': 20,
        'students_enrolled': []
    },
    'c009': {
        'id': 'c009',
        'title': 'Hidroginástica Horário Livre (Segunda a Sexta)',
        'modality': 'Hidroginástica',
        'instructor_id': 'b0000000-0000-0000-0000-000000000005',
        'instructor_name': 'Gabriel Costa',
        'location': 'Piscina Térmica Aquecida',
        'days_of_week': 'Segunda a Sexta',
        'start_time': '07:00',
        'end_time': '17:00',
        'max_capacity': 30,
        'students_enrolled': []
    },
    'c010': {
        'id': 'c010',
        'title': 'Natação Adulto - Condicionamento & Estilos',
        'modality': 'Natação Adulto',
        'instructor_id': 'b0000000-0000-0000-0000-000000000001',
        'instructor_name': 'Rodrigo Rocha',
        'location': 'Piscina Principal (Semiolímpica) - Raias 1 e 2',
        'days_of_week': 'Segunda e Quarta',
        'start_time': '07:00',
        'end_time': '08:00',
        'max_capacity': 15,
        'students_enrolled': ['s001', 's002']
    },
    'c011': {
        'id': 'c011',
        'title': 'Circuito Funcional & Hipertrofia',
        'modality': 'Musculação',
        'instructor_id': 'b0000000-0000-0000-0000-000000000002',
        'instructor_name': 'Camila Duarte',
        'location': 'Espaço Musculação e Pesos Livres',
        'days_of_week': 'Segunda a Sexta',
        'start_time': '18:00',
        'end_time': '19:00',
        'max_capacity': 25,
        'students_enrolled': ['s005', 's010']
    },
    'c012': {
        'id': 'c012',
        'title': 'Ciclismo Indoor Spinning Acqua Beat',
        'modality': 'Spinning',
        'instructor_id': 'b0000000-0000-0000-0000-000000000003',
        'instructor_name': 'Lucas Ribeiro',
        'location': 'Studio de Spinning Climatizado',
        'days_of_week': 'Segunda, Quarta e Sexta',
        'start_time': '18:30',
        'end_time': '19:20',
        'max_capacity': 22,
        'students_enrolled': ['s015', 's020']
    }
}

for s in students:
    sid = s['id']
    hora = s['schedule_time']
    dias = s['schedule_days']
    matched = False
    if 'livre' in hora.lower() or 'livre' in dias.lower() or '2ª a 6ª' in dias or dias == '5':
        classes_dict['c009']['students_enrolled'].append(sid)
        matched = True
    elif '08:00' in hora or '08:20' in hora or '08:30' in hora:
        if '3' in dias and '5' in dias:
            classes_dict['c001']['students_enrolled'].append(sid)
        else:
            classes_dict['c002']['students_enrolled'].append(sid)
        matched = True
    elif '09:00' in hora:
        if '3' in dias and '5' in dias:
            classes_dict['c003']['students_enrolled'].append(sid)
        else:
            classes_dict['c004']['students_enrolled'].append(sid)
        matched = True
    elif '10:00' in hora:
        if '3' in dias and '5' in dias:
            classes_dict['c005']['students_enrolled'].append(sid)
        else:
            classes_dict['c006']['students_enrolled'].append(sid)
        matched = True
    elif '11:00' in hora or '11:20' in hora or '12:00' in hora:
        classes_dict['c007']['students_enrolled'].append(sid)
        matched = True
    elif '15:00' in hora or '15:30' in hora:
        classes_dict['c008']['students_enrolled'].append(sid)
        matched = True

    if not matched:
        classes_dict['c009']['students_enrolled'].append(sid)

classes_list = []
for cid, c in classes_dict.items():
    c['enrolled_count'] = len(c['students_enrolled'])
    classes_list.append(c)

# 3. FINANCIAL TRANSACTIONS
expenses = [
    {
        "id": "tx-exp-001",
        "description": "Tratamento Químico e Cloração das Piscinas (Hipoclorito + Clarificante)",
        "type": "expense",
        "category": "Manutenção das Piscinas",
        "amount": 1450.00,
        "status": "paid",
        "due_date": "2026-11-05",
        "paid_at": "2026-11-05T10:00:00",
        "student_id": None
    },
    {
        "id": "tx-exp-002",
        "description": "Manutenção Preventiva das Bombas e Filtros de Areia",
        "type": "expense",
        "category": "Manutenção das Piscinas",
        "amount": 890.00,
        "status": "paid",
        "due_date": "2026-11-08",
        "paid_at": "2026-11-08T15:20:00",
        "student_id": None
    },
    {
        "id": "tx-exp-003",
        "description": "Conta de Energia Elétrica (Aquecedores Térmicos e Bombas)",
        "type": "expense",
        "category": "Contas de Consumo",
        "amount": 3240.00,
        "status": "paid",
        "due_date": "2026-11-10",
        "paid_at": "2026-11-10T09:30:00",
        "student_id": None
    },
    {
        "id": "tx-exp-004",
        "description": "Folha de Pagamento - Professores e Equipe Operacional",
        "type": "expense",
        "category": "Folha de Pagamento",
        "amount": 12800.00,
        "status": "paid",
        "due_date": "2026-11-05",
        "paid_at": "2026-11-05T08:00:00",
        "student_id": None
    },
    {
        "id": "tx-exp-005",
        "description": "Reposição de Equipamentos Aquáticos (Pranchas, Palmares, Espaguetes)",
        "type": "expense",
        "category": "Equipamentos",
        "amount": 620.00,
        "status": "paid",
        "due_date": "2026-11-12",
        "paid_at": "2026-11-12T14:10:00",
        "student_id": None
    }
]

transactions = []
tx_idx = 1
for s in students:
    if s['status'] == 'suspended':
        continue
    is_overdue = s['status'] == 'overdue'
    day = s['due_day']
    due_str = f"2026-11-{day:02d}"
    
    if not is_overdue and day <= 8:
        tx_status = 'paid'
        paid_at = f"2026-11-{day:02d}T10:30:00"
    elif is_overdue:
        tx_status = 'overdue'
        paid_at = None
    else:
        tx_status = 'pending'
        paid_at = None

    transactions.append({
        "id": f"tx{tx_idx:03d}",
        "description": f"Mensalidade - {s['name']} (Ficha #{s['registration_number']})",
        "type": "income",
        "category": "Mensalidade",
        "amount": s['monthly_fee'],
        "status": tx_status,
        "due_date": due_str,
        "paid_at": paid_at,
        "student_id": s['id']
    })
    tx_idx += 1

transactions.extend(expenses)

# 4. CHECKINS
checkins = [
    {
        "id": "chk001",
        "student_id": "s001",
        "student_name": "Adir da Silva Lemos",
        "checked_in_at": "2026-11-12T07:55:00",
        "status": "authorized",
        "modality": "Hidroginástica"
    },
    {
        "id": "chk002",
        "student_id": "s002",
        "student_name": "Alair Guimarães Fernandes",
        "checked_in_at": "2026-11-12T08:02:00",
        "status": "authorized",
        "modality": "Hidroginástica"
    },
    {
        "id": "chk003",
        "student_id": "s004",
        "student_name": "Alzira Maria de Sousa Neves",
        "checked_in_at": "2026-11-12T08:15:00",
        "status": "authorized",
        "modality": "Hidroginástica"
    },
    {
        "id": "chk004",
        "student_id": "s005",
        "student_name": "Amara Cristina Antunes",
        "checked_in_at": "2026-11-12T08:45:00",
        "status": "warning",
        "modality": "Hidroginástica"
    }
]

# 5. WORKOUTS
workouts = [
    {
        "id": "w001",
        "student_id": "s001",
        "student_name": "Adir da Silva Lemos",
        "instructor_id": "b0000000-0000-0000-0000-000000000005",
        "instructor_name": "Gabriel Costa",
        "title": "Condicionamento Hidroginástica & Mobilidade Articular",
        "modality": "Hidroginástica",
        "notes": "Série com ênfase em fortalecimento suave dos membros inferiores e respiração.",
        "exercises": [
            {"series": "3x 2 min", "item": "Marcha estacionária com elevação de joelhos", "pace": "Leve/Moderado"},
            {"series": "3x 15 rep", "item": "Abdução e adução de braços com halteres de espuma", "pace": "Contínuo"},
            {"series": "4x 1 min", "item": "Chute alternado segurando na borda", "pace": "Constante"},
            {"series": "5 min", "item": "Alongamento e relaxamento na piscina aquecida", "pace": "Suave"}
        ],
        "created_at": "2026-11-01"
    },
    {
        "id": "w002",
        "student_id": "s002",
        "student_name": "Alair Guimarães Fernandes",
        "instructor_id": "b0000000-0000-0000-0000-000000000004",
        "instructor_name": "Beatriz Lima",
        "title": "Fortalecimento Postural e Resistência Aquática",
        "modality": "Hidroginástica",
        "notes": "Utilização de espaguete flutuador para suporte lombar.",
        "exercises": [
            {"series": "4x 2 min", "item": "Deslocamento lateral com impulsão de água", "pace": "Moderado"},
            {"series": "3x 12 rep", "item": "Bicicleta aquática com espaguete de apoio", "pace": "Ritmo constante"},
            {"series": "3x 15 rep", "item": "Puxada frontal de água com prancha", "pace": "Moderado"},
            {"series": "4 min", "item": "Exercícios respiratórios e soltura", "pace": "Regenerativo"}
        ],
        "created_at": "2026-11-03"
    }
]

# PROFILES
profiles = [
    {
        "id": "a0000000-0000-0000-0000-000000000001",
        "name": "Caroline Mendonça",
        "email": "caroline.mendonca@acquaplanet.com.br",
        "role": "admin",
        "specialty": "Administradora Geral & Financeiro",
        "avatar_url": "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150"
    },
    {
        "id": "a0000000-0000-0000-0000-000000000002",
        "name": "Marcio Viana",
        "email": "marcio.viana@acquaplanet.com.br",
        "role": "admin",
        "specialty": "Gestor Financeiro & Contratos",
        "avatar_url": "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150"
    },
    {
        "id": "b0000000-0000-0000-0000-000000000001",
        "name": "Rodrigo Rocha",
        "email": "rodrigo.natacao@acquaplanet.com.br",
        "role": "teacher",
        "specialty": "Natação Adulto & Master",
        "avatar_url": "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150"
    },
    {
        "id": "b0000000-0000-0000-0000-000000000002",
        "name": "Camila Duarte",
        "email": "camila.musculacao@acquaplanet.com.br",
        "role": "teacher",
        "specialty": "Musculação & Treinamento Funcional",
        "avatar_url": "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150"
    },
    {
        "id": "b0000000-0000-0000-0000-000000000003",
        "name": "Lucas Ribeiro",
        "email": "lucas.spinning@acquaplanet.com.br",
        "role": "teacher",
        "specialty": "Ciclismo Indoor & Cardio",
        "avatar_url": "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150"
    },
    {
        "id": "b0000000-0000-0000-0000-000000000004",
        "name": "Beatriz Lima",
        "email": "beatriz.pilates@acquaplanet.com.br",
        "role": "teacher",
        "specialty": "Pilates e Reabilitação Postural",
        "avatar_url": "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150"
    },
    {
        "id": "b0000000-0000-0000-0000-000000000005",
        "name": "Gabriel Costa",
        "email": "gabriel.infantil@acquaplanet.com.br",
        "role": "teacher",
        "specialty": "Natação Infantil & Hidroginástica",
        "avatar_url": "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150"
    }
]

# NFSE CONFIG
nfse_config = {
    "id": "cfg001",
    "cnpj": "12.345.678/0001-95",
    "corporate_name": "ACQUA PLANET ACADEMIA E CENTRO AQUATICO LTDA - ME",
    "trade_name": "Acqua Planet Academia",
    "municipal_inscription": "ISG-98472-01",
    "ibge_city_code": "3304904",
    "simple_national_regime": "optante",
    "special_tax_regime": "nenhum",
    "default_ctribnac": "06.04.01",
    "default_service_desc": "Serviços de atividades físicas, hidroginástica, condicionamento físico e natação - Simples Nacional",
    "iss_rate": 2.0,
    "iss_retention_type": "nao_retido",
    "environment": "homologation",
    "dps_series": "1",
    "next_dps_number": 105
}

nfse_batches = [
    {
        "id": "batch-2026-11-01",
        "batch_number": "LOTE-202611-001",
        "competence": "2026-11",
        "status": "in_review",
        "total_items": 4,
        "total_amount": 640.00,
        "created_by": "Caroline Mendonça",
        "approved_by": None,
        "approved_at": None,
        "notes": "Lote regular de mensalidades dos alunos de hidroginástica e complexo aquático - Novembro/2026",
        "created_at": "2026-11-12T14:30:00"
    },
    {
        "id": "batch-2026-10-01",
        "batch_number": "LOTE-202610-001",
        "competence": "2026-10",
        "status": "completed",
        "total_items": 3,
        "total_amount": 540.00,
        "created_by": "Caroline Mendonça",
        "approved_by": "Marcio Viana",
        "approved_at": "2026-10-31T18:00:00",
        "notes": "Lote de Outubro homologado e transmitido com sucesso.",
        "created_at": "2026-10-29T10:00:00"
    }
]

nfse_items = [
    {
        "id": "item-001",
        "batch_id": "batch-2026-11-01",
        "transaction_id": "tx001",
        "student_id": "s001",
        "idempotency_key": "12345678000195_tx001_2026-11",
        "student_name": "Adir da Silva Lemos",
        "student_cpf": students[0]['cpf'],
        "amount": 160.00,
        "ctribnac": "06.04.01",
        "service_description": "Serviços de atividades físicas e hidroginástica - Aluno Adir da Silva Lemos - Competência 11/2026",
        "dps_series": "1",
        "dps_number": 101,
        "dps_id": "DPS330490411234567800019500001000000000000101",
        "status": "in_review",
        "nfse_number": None,
        "nfse_key": None,
        "verification_code": None,
        "error_message": None,
        "transmitted_at": None,
        "created_at": "2026-11-12T14:30:00"
    },
    {
        "id": "item-002",
        "batch_id": "batch-2026-11-01",
        "transaction_id": "tx002",
        "student_id": "s002",
        "idempotency_key": "12345678000195_tx002_2026-11",
        "student_name": "Alair Guimarães Fernandes",
        "student_cpf": students[1]['cpf'],
        "amount": 220.00,
        "ctribnac": "06.04.01",
        "service_description": "Serviços de atividades físicas e hidroginástica - Aluna Alair Guimarães Fernandes - Competência 11/2026",
        "dps_series": "1",
        "dps_number": 102,
        "dps_id": "DPS330490411234567800019500001000000000000102",
        "status": "in_review",
        "nfse_number": None,
        "nfse_key": None,
        "verification_code": None,
        "error_message": None,
        "transmitted_at": None,
        "created_at": "2026-11-12T14:30:00"
    }
]

# GENERATE BACKEND MOCK_DATA.PY
backend_path = 'sistema-academia-main/backend/app/data/mock_data.py'
with open(backend_path, 'w', encoding='utf-8') as f:
    f.write('from datetime import datetime, date\n')
    f.write('import uuid\n\n')
    f.write('# 1. PERFIS DE USUÁRIOS (2 Administradores e 5 Professores)\n')
    f.write('PROFILES = ' + json.dumps(profiles, indent=4, ensure_ascii=False) + '\n\n')
    f.write('# 2. ALUNOS (Importados da Planilha Alunos_e_Fichas_-_Cadastro.xlsx - 86 Alunos)\n')
    f.write('STUDENTS = ' + json.dumps(students, indent=4, ensure_ascii=False) + '\n\n')
    f.write('# 3. TURMAS E HORÁRIOS DAS PISCINAS E SALAS\n')
    f.write('CLASSES = ' + json.dumps(classes_list, indent=4, ensure_ascii=False) + '\n\n')
    f.write('# 4. TRANSAÇÕES FINANCEIRAS (Restrito a Administradores)\n')
    f.write('FINANCIAL_TRANSACTIONS = ' + json.dumps(transactions, indent=4, ensure_ascii=False) + '\n\n')
    f.write('# 5. FICHAS DE TREINO / HIDROGINÁSTICA / NATAÇÃO\n')
    f.write('WORKOUTS = ' + json.dumps(workouts, indent=4, ensure_ascii=False) + '\n\n')
    f.write('# 6. REGISTRO DE CHECK-INS\n')
    f.write('CHECK_INS = ' + json.dumps(checkins, indent=4, ensure_ascii=False) + '\n\n')
    f.write('# 7. CONFIGURAÇÃO FISCAL E MÓDULO DE NFS-E\n')
    f.write('NFSE_COMPANY_CONFIG = ' + json.dumps(nfse_config, indent=4, ensure_ascii=False) + '\n\n')
    f.write('NFSE_BATCHES = ' + json.dumps(nfse_batches, indent=4, ensure_ascii=False) + '\n\n')
    f.write('NFSE_ITEMS = ' + json.dumps(nfse_items, indent=4, ensure_ascii=False) + '\n')

print(f'Wrote {backend_path}')

# GENERATE FRONTEND MOCKDATA.TS
frontend_path = 'sistema-academia-main/frontend/src/services/mockData.ts'
with open(frontend_path, 'w', encoding='utf-8') as f:
    f.write("import { UserProfile, Student, GymClass, FinancialTransaction, Workout, CheckInRecord, NfseCompanyConfig, NfseBatch, NfseItem } from '../types';\n\n")
    f.write('export const INITIAL_PROFILES: UserProfile[] = ' + json.dumps(profiles, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_STUDENTS: Student[] = ' + json.dumps(students, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_CLASSES: GymClass[] = ' + json.dumps(classes_list, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_TRANSACTIONS: FinancialTransaction[] = ' + json.dumps(transactions, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_WORKOUTS: Workout[] = ' + json.dumps(workouts, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_CHECKINS: CheckInRecord[] = ' + json.dumps(checkins, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_NFSE_CONFIG: NfseCompanyConfig = ' + json.dumps(nfse_config, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_NFSE_BATCHES: NfseBatch[] = ' + json.dumps(nfse_batches, indent=2, ensure_ascii=False) + ';\n\n')
    f.write('export const INITIAL_NFSE_ITEMS: NfseItem[] = ' + json.dumps(nfse_items, indent=2, ensure_ascii=False) + ';\n')

print(f'Wrote {frontend_path}')

