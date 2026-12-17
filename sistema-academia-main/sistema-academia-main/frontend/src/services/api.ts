import {
  UserProfile,
  Student,
  GymClass,
  HidroVacancyBlock,
  PilatesVacancySlot,
  BirthdayRecord,
  FinancialTransaction,
  FinancialSummary,
  AnnualPaymentRecord,
  AnnualPaymentsResponse,
  KwPaymentsResponse,
  Workout,
  CheckInRecord,
  DashboardMetrics,
  NfseCompanyConfig,
  NfseBatch,
  NfseItem,
  EligibleStudent,
  CertificateStatus
} from '../types';
import {
  INITIAL_PROFILES,
  INITIAL_STUDENTS,
  INITIAL_CLASSES,
  INITIAL_VAGAS_HIDRO,
  INITIAL_VAGAS_PILATES,
  INITIAL_BIRTHDAYS,
  INITIAL_TRANSACTIONS,
  INITIAL_ANNUAL_PAYMENTS,
  INITIAL_WORKOUTS,
  INITIAL_CHECKINS,
  INITIAL_NFSE_CONFIG,
  INITIAL_NFSE_BATCHES,
  INITIAL_NFSE_ITEMS
} from './mockData';

const API_BASE = (import.meta as any).env?.VITE_API_URL || 'http://localhost:8000/api';

// Armazenamento local para modo fallback caso o backend esteja offline
class LocalStore {
  students = [...INITIAL_STUDENTS];
  classes = [...INITIAL_CLASSES];
  vagasHidro = [...INITIAL_VAGAS_HIDRO];
  vagasPilates = [...INITIAL_VAGAS_PILATES];
  birthdays = [...INITIAL_BIRTHDAYS];
  transactions = [...INITIAL_TRANSACTIONS];
  annualPayments = [...INITIAL_ANNUAL_PAYMENTS];
  workouts = [...INITIAL_WORKOUTS];
  checkins = [...INITIAL_CHECKINS];
  nfseConfig = { ...INITIAL_NFSE_CONFIG };
  nfseBatches = [...INITIAL_NFSE_BATCHES];
  nfseItems = [...INITIAL_NFSE_ITEMS];
}

const localStore = new LocalStore();

async function request<T>(endpoint: string, options: RequestInit = {}, userRole: string = 'admin'): Promise<T> {
  const headers = {
    'Content-Type': 'application/json',
    'X-User-Role': userRole,
    ...(options.headers || {}),
  };

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000); // 2s timeout para detectar se o backend local está rodando

    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || `HTTP Error ${res.status}`);
    }

    return await res.json();
  } catch (err: any) {
    // Se for 403 Forbidden (ex: professor tentando acessar financeiro ou fiscal), repassa o erro propositalmente!
    if (err.message && err.message.includes('Acesso negado')) {
      throw err;
    }
    // Fallback inteligente para dados locais no frontend
    return fallbackHandler<T>(endpoint, options, userRole);
  }
}

function fallbackHandler<T>(endpoint: string, options: RequestInit, userRole: string): T {
  const method = options.method || 'GET';

  // 1. Perfis
  if (endpoint.startsWith('/auth/profiles')) {
    return INITIAL_PROFILES as unknown as T;
  }

  // 2. Dashboard
  if (endpoint.startsWith('/dashboard/metrics')) {
    const total_students = localStore.students.length;
    const active_students = localStore.students.filter(s => s.status === 'active').length;
    const overdue_students = localStore.students.filter(s => s.status === 'overdue').length;
    const total_capacity = localStore.classes.reduce((acc, c) => acc + c.max_capacity, 0);
    const total_enrolled = localStore.classes.reduce((acc, c) => acc + c.enrolled_count, 0);
    const occupancy_rate = Math.round((total_enrolled / total_capacity) * 100);

    const metrics: DashboardMetrics = {
      total_students,
      active_students,
      overdue_students,
      classes_count: localStore.classes.length,
      checkins_today: localStore.checkins.length,
      occupancy_rate,
      is_admin: userRole === 'admin',
      financial: userRole === 'admin' ? {
        monthly_income: localStore.transactions.filter(t => t.type === 'income' && t.status === 'paid').reduce((a, b) => a + b.amount, 0),
        pending_income: localStore.transactions.filter(t => t.type === 'income' && t.status !== 'paid').reduce((a, b) => a + b.amount, 0),
        monthly_expenses: localStore.transactions.filter(t => t.type === 'expense').reduce((a, b) => a + b.amount, 0),
        net_balance: localStore.transactions.filter(t => t.type === 'income' && t.status === 'paid').reduce((a, b) => a + b.amount, 0) -
                     localStore.transactions.filter(t => t.type === 'expense').reduce((a, b) => a + b.amount, 0)
      } : null
    };
    return metrics as unknown as T;
  }

  // 3. Alunos
  if (endpoint.startsWith('/students')) {
    if (method === 'POST') {
      const body = JSON.parse((options.body as string) || '{}');
      const newStudent: Student = {
        ...body,
        id: `s${localStore.students.length + 1}`.padStart(4, '0'),
        enrolled_at: new Date().toISOString().split('T')[0]
      };
      localStore.students.unshift(newStudent);
      return newStudent as unknown as T;
    }
    const url = new URL(`http://localhost${endpoint}`);
    const search = url.searchParams.get('search')?.toLowerCase().trim();
    const status = url.searchParams.get('status');
    const modality = url.searchParams.get('modality');
    let res = [...localStore.students];
    if (search) {
      res = res.filter(s =>
        s.name.toLowerCase().includes(search) ||
        (s.registration_number && s.registration_number.toLowerCase().includes(search)) ||
        (s.ficha && s.ficha.toLowerCase().includes(search)) ||
        s.cpf.toLowerCase().includes(search) ||
        s.id.toLowerCase().includes(search) ||
        s.email.toLowerCase().includes(search) ||
        (s.address && s.address.toLowerCase().includes(search))
      );
    }
    if (status && status !== 'all') {
      if (status === 'review') {
        res = res.filter(s => s.needs_review);
      } else {
        res = res.filter(s => s.status === status);
      }
    }
    if (modality && modality !== 'all') {
      res = res.filter(s => s.modalities.some(m => m.toLowerCase().includes(modality.toLowerCase())));
    }
    return res as unknown as T;
  }

  // 4. Financeiro & Controle de Pagamentos
  if (endpoint.startsWith('/financial/kw-payments') && method === 'GET') {
    const MONTH_LABELS = ['', 'JAN', 'FEV', 'MARÇ', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
    const columns = [{ key: '2026-12', label: 'dez/26', year_ref: 2026, month_ref: 12 }];
    for (let m = 1; m <= 12; m++) {
      columns.push({ key: `2027-${String(m).padStart(2, '0')}`, label: MONTH_LABELS[m], year_ref: 2027, month_ref: m });
    }
    const payments = localStore.annualPayments.filter(
      p => (p.year_ref === 2026 && p.month_ref === 12) || p.year_ref === 2027
    );
    return { columns, payments } as unknown as T;
  }
  if (endpoint.startsWith('/financial/annual-payments/lock') && method === 'POST') {
    const body = JSON.parse((options.body as string) || '{}');
    const st = localStore.students.find(s => s.id === body.student_id);
    const MONTH_LABELS = ['', 'JAN', 'FEV', 'MARÇ', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
    const targets: Array<[number, number]> = [];
    if (!body.lock_following) {
      targets.push([body.year_ref, body.month_ref]);
    } else {
      let y = body.year_ref;
      let m = body.month_ref;
      const endY = Math.max(2027, y);
      while (y < endY || (y === endY && m <= 12)) {
        targets.push([y, m]);
        m += 1;
        if (m > 12) {
          m = 1;
          y += 1;
        }
      }
    }
    const saved: AnnualPaymentRecord[] = [];
    targets.forEach(([yRef, mRef]) => {
      const idx = localStore.annualPayments.findIndex(
        p => p.student_id === body.student_id && p.year_ref === yRef && p.month_ref === mRef
      );
      const rec: AnnualPaymentRecord = {
        student_id: body.student_id,
        student_name: st?.name,
        ficha: st?.registration_number,
        month_ref: mRef,
        month_label: MONTH_LABELS[mRef] || String(mRef),
        year_ref: yRef,
        payment_date: null,
        amount_paid: 0,
        payment_method: 'Trancado',
        status: 'Trancado',
        notes: body.notes || 'Mensalidade trancada'
      };
      if (idx >= 0) localStore.annualPayments[idx] = rec;
      else localStore.annualPayments.push(rec);
      saved.push(rec);
    });
    if (st && body.lock_following) st.status = 'suspended';
    return { locked_count: saved.length, payments: saved } as unknown as T;
  }
  if (endpoint.startsWith('/financial/annual-payments/batch') && method === 'POST') {
    const body = JSON.parse((options.body as string) || '{}');
    const st = localStore.students.find(s => s.id === body.student_id);
    const months: number[] = body.months || [];
    const saved: AnnualPaymentRecord[] = [];
    const MONTH_LABELS = ['', 'JAN', 'FEV', 'MARÇ', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
    months.forEach((m) => {
      const idx = localStore.annualPayments.findIndex(
        p => p.student_id === body.student_id && p.year_ref === body.year_ref && p.month_ref === m
      );
      const rec: AnnualPaymentRecord = {
        student_id: body.student_id,
        student_name: st?.name,
        ficha: st?.registration_number,
        month_ref: m,
        month_label: MONTH_LABELS[m] || String(m),
        year_ref: body.year_ref,
        payment_date: body.payment_date || new Date().toISOString().split('T')[0],
        amount_paid: Number(body.amount_paid || 0),
        payment_method: body.payment_method || 'PIX',
        status: body.status || 'Pago',
        notes: body.notes
      };
      if (idx >= 0) localStore.annualPayments[idx] = rec;
      else localStore.annualPayments.push(rec);
      saved.push(rec);
    });
    return { saved_count: saved.length, payments: saved } as unknown as T;
  }
  if (endpoint.startsWith('/financial/annual-payments') && method === 'POST') {
    const body = JSON.parse((options.body as string) || '{}');
    const st = localStore.students.find(s => s.id === body.student_id);
    const MONTH_LABELS = ['', 'JAN', 'FEV', 'MARÇ', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
    const rec: AnnualPaymentRecord = {
      student_id: body.student_id,
      student_name: st?.name,
      ficha: st?.registration_number,
      month_ref: body.month_ref,
      month_label: MONTH_LABELS[body.month_ref] || String(body.month_ref),
      year_ref: body.year_ref,
      payment_date: body.payment_date || new Date().toISOString().split('T')[0],
      amount_paid: Number(body.amount_paid || 0),
      payment_method: body.payment_method || 'PIX',
      status: body.status || 'Pago',
      notes: body.notes
    };
    const idx = localStore.annualPayments.findIndex(
      p => p.student_id === body.student_id && p.year_ref === body.year_ref && p.month_ref === body.month_ref
    );
    if (idx >= 0) localStore.annualPayments[idx] = rec;
    else localStore.annualPayments.push(rec);
    return rec as unknown as T;
  }
  if (endpoint.startsWith('/financial/annual-payments/') && method === 'DELETE') {
    const parts = endpoint.split('/');
    const monthRef = parseInt(parts.pop() || '0', 10);
    const yearRef = parseInt(parts.pop() || '2026', 10);
    const studentId = parts.pop() || '';
    localStore.annualPayments = localStore.annualPayments.filter(
      p => !(p.student_id === studentId && p.year_ref === yearRef && p.month_ref === monthRef)
    );
    return { removed: true, student_id: studentId, year_ref: yearRef, month_ref: monthRef } as unknown as T;
  }
  if (endpoint.startsWith('/financial/annual-payments') && method === 'GET') {
    const url = new URL(`http://localhost${endpoint}`);
    const year = parseInt(url.searchParams.get('year') || '2026', 10);
    const filtered = localStore.annualPayments.filter(p => p.year_ref === year);
    const total_paid = filtered.filter(p => p.status === 'Pago').reduce((a, b) => a + b.amount_paid, 0);
    const total_pending = filtered.filter(p => p.status !== 'Pago').reduce((a, b) => a + b.amount_paid, 0);
    return {
      year,
      available_years: [2024, 2025, 2026, 2027],
      payments: filtered,
      summary: {
        total_paid,
        total_pending,
        count_paid: filtered.filter(p => p.status === 'Pago').length,
        count_pending: filtered.filter(p => p.status !== 'Pago').length
      }
    } as unknown as T;
  }
  if (endpoint.startsWith('/financial/annual-payments/') && method === 'PUT') {
    if (userRole !== 'admin') throw new Error("Acesso negado: O módulo financeiro é restrito exclusivamente aos administradores.");
    const studentId = endpoint.split('/').pop();
    const body = JSON.parse((options.body as string) || '{}');
    const st = localStore.students.find(s => s.id === studentId);
    if (st) {
      if (!st.payments_2026) st.payments_2026 = {};
      st.payments_2026[body.month] = body.value ?? null;
      return { student_id: studentId, payments_2026: st.payments_2026 } as unknown as T;
    }
    throw new Error("Aluno não encontrado");
  }
  if (endpoint.startsWith('/financial/summary')) {
    if (userRole !== 'admin') throw new Error("Acesso negado: O módulo financeiro é restrito exclusivamente aos administradores.");
    const total_received = localStore.transactions.filter(t => t.type === 'income' && t.status === 'paid').reduce((a, b) => a + b.amount, 0);
    const total_overdue = localStore.transactions.filter(t => t.type === 'income' && t.status === 'overdue').reduce((a, b) => a + b.amount, 0);
    const total_pending = localStore.transactions.filter(t => t.type === 'income' && t.status === 'pending').reduce((a, b) => a + b.amount, 0);
    const total_expenses = localStore.transactions.filter(t => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
    return {
      total_received,
      total_overdue,
      total_pending,
      total_expenses,
      balance: total_received - total_expenses,
      expense_breakdown: [
        { category: "Tratamento de Cloro e Química", amount: 2450.00 },
        { category: "Energia (Bombas & Aquecedores)", amount: 3820.00 },
        { category: "Folha Instrutores de Natação", amount: 6200.00 }
      ]
    } as unknown as T;
  }

  if (endpoint.startsWith('/financial/transactions')) {
    if (userRole !== 'admin') throw new Error("Acesso negado: O módulo financeiro é restrito exclusivamente aos administradores.");
    if (method === 'POST') {
      const body = JSON.parse((options.body as string) || '{}');
      const newTx: FinancialTransaction = {
        ...body,
        id: `tx${localStore.transactions.length + 1}`,
        paid_at: body.status === 'paid' ? new Date().toISOString() : null
      };
      localStore.transactions.unshift(newTx);
      return newTx as unknown as T;
    }
    return localStore.transactions as unknown as T;
  }

  // 5. Turmas & Vagas
  if (endpoint.startsWith('/classes/vacancies/hidro/') && method === 'PUT') {
    const blockId = endpoint.split('/').pop();
    const body = JSON.parse((options.body as string) || '{}');
    const block = localStore.vagasHidro.find(b => b.id === blockId);
    if (block && body.day) {
      const slot = block.slots.find(sl => sl.slot_number === body.slot_number);
      if (slot) {
        slot.occupants[body.day] = body.student_name ? body.student_name.trim() : null;
        block.days.forEach(d => {
          const occ = block.slots.filter(sl => sl.occupants[d]).length;
          block.occupied_by_day[d] = occ;
          block.free_by_day[d] = block.max_slots - occ;
        });
        block.peak_occupied = Math.max(...Object.values(block.occupied_by_day));
      }
    }
    return block as unknown as T;
  }
  if (endpoint.startsWith('/classes/vacancies/pilates/') && method === 'PUT') {
    const slotId = endpoint.split('/').pop();
    const body = JSON.parse((options.body as string) || '{}');
    const block = localStore.vagasPilates.find(b => b.id === slotId);
    if (block) {
      const slot = block.slots.find(sl => sl.slot_number === body.slot_number);
      if (slot) {
        slot.student_name = body.student_name ? body.student_name.trim() : null;
        block.occupied_count = block.slots.filter(sl => sl.student_name).length;
        block.free_count = Math.max(0, block.max_capacity - block.occupied_count);
      }
    }
    return block as unknown as T;
  }
  if (endpoint.startsWith('/classes/vacancies')) {
    return { hidro: localStore.vagasHidro, pilates: localStore.vagasPilates } as unknown as T;
  }
  if (endpoint.startsWith('/classes')) {
    const url = new URL(`http://localhost${endpoint}`);
    const modality = url.searchParams.get('modality');
    if (modality && modality !== 'all') {
      return localStore.classes.filter(c => c.modality.toLowerCase().includes(modality.toLowerCase())) as unknown as T;
    }
    return localStore.classes as unknown as T;
  }

  // 6. Aniversariantes
  if (endpoint.startsWith('/birthdays')) {
    const url = new URL(`http://localhost${endpoint}`);
    const monthParam = url.searchParams.get('month');
    const searchParam = url.searchParams.get('search')?.toLowerCase().trim();
    let res = [...localStore.birthdays];
    if (monthParam !== null && monthParam !== '') {
      const m = parseInt(monthParam, 10);
      if (m === 0) res = res.filter(b => b.month === null);
      else res = res.filter(b => b.month === m);
    }
    if (searchParam) {
      res = res.filter(b =>
        b.name.toLowerCase().includes(searchParam) ||
        (b.ficha && b.ficha.toLowerCase().includes(searchParam)) ||
        (b.phone && b.phone.toLowerCase().includes(searchParam))
      );
    }
    return res as unknown as T;
  }

  // 6. Treinos
  if (endpoint.startsWith('/workouts')) {
    return localStore.workouts as unknown as T;
  }

  // 7. Checkins
  if (endpoint.startsWith('/checkins')) {
    if (method === 'POST') {
      const body = JSON.parse((options.body as string) || '{}');
      const search_term = (body.cpf_or_id || '').trim().toLowerCase();
      const clean_term = search_term.replace(/[.\-\/]/g, '');
      const student = localStore.students.find(s =>
        s.id.toLowerCase() === search_term ||
        (s.registration_number && (s.registration_number.toLowerCase() === search_term || s.registration_number.replace(/^0+/, '') === search_term.replace(/^0+/, ''))) ||
        (s.ficha && (s.ficha.toLowerCase() === search_term || s.ficha.replace(/^0+/, '') === search_term.replace(/^0+/, ''))) ||
        s.cpf.toLowerCase() === search_term ||
        s.cpf.replace(/[.\-\/]/g, '') === clean_term ||
        s.name.toLowerCase() === search_term
      );
      if (!student) {
        throw new Error("Aluno não encontrado para a Ficha/CPF/ID informado.");
      }
      if (student.status === 'suspended') {
        throw new Error("Acesso bloqueado: Matrícula com status Trancada.");
      }
      const isOverdue = student.status === 'overdue';
      const record: CheckInRecord = {
        id: `chk${localStore.checkins.length + 1}`.padStart(6, '0'),
        student_id: student.id,
        student_name: student.name,
        checked_in_at: new Date().toISOString(),
        status: isOverdue ? 'warning' : 'authorized',
        modality: student.modalities.join(', ')
      };
      localStore.checkins.unshift(record);
      return {
        authorized: true,
        student,
        entry: record,
        message: isOverdue ? 'Entrada Autorizada (Aviso: Mensalidade em aberto)' : 'Acesso Liberado! Bem-vindo(a) à Acqua Planet!',
        has_warning: isOverdue
      } as unknown as T;
    }
    return localStore.checkins as unknown as T;
  }

  // 8. MÓDULO FISCAL NFS-E (FALLBACK COMPLETO)
  if (endpoint.startsWith('/nfse')) {
    if (userRole !== 'admin') {
      throw new Error("Acesso negado: O módulo fiscal de emissão de NFS-e é restrito exclusivamente aos administradores.");
    }

    if (endpoint === '/nfse/config') {
      if (method === 'PUT') {
        const body = JSON.parse((options.body as string) || '{}');
        localStore.nfseConfig = { ...localStore.nfseConfig, ...body };
        return localStore.nfseConfig as unknown as T;
      }
      return localStore.nfseConfig as unknown as T;
    }

    if (endpoint === '/nfse/certificate-status') {
      return localStore.nfseConfig.certificate_status as unknown as T;
    }

    if (endpoint.startsWith('/nfse/eligible-students')) {
      const url = new URL(`http://localhost${endpoint}`);
      const comp = url.searchParams.get('competence') || '2026-10';
      
      const eligible: EligibleStudent[] = localStore.students
        .filter(s => s.status !== 'suspended')
        .map(s => {
          const rawCpf = s.cpf.replace(/\D/g, '');
          const isValidCpf = rawCpf.length === 11 && !/^(\d)\1+$/.test(rawCpf);
          const alreadyBilled = localStore.nfseItems.some(
            it => it.student_id === s.id && ['issued', 'approved', 'processing'].includes(it.status)
          );
          const existingItem = localStore.nfseItems.find(it => it.student_id === s.id);

          return {
            student_id: s.id,
            student_name: s.name,
            student_cpf: s.cpf,
            student_cpf_masked: rawCpf.length === 11 ? `${rawCpf.slice(0, 3)}.***.***-${rawCpf.slice(-2)}` : s.cpf,
            is_cpf_valid: isValidCpf,
            cpf_validation_message: isValidCpf ? '' : 'CPF inválido no cadastro',
            plan: s.plan,
            amount: s.monthly_fee || 199.90,
            competence: comp,
            transaction_id: `tx-fb-${s.id}`,
            idempotency_key: `hash_${s.id}_${comp}`,
            status: existingItem ? existingItem.status : (alreadyBilled ? 'already_billed' : 'pending'),
            existing_batch_id: existingItem?.batch_id,
            can_issue: isValidCpf && !alreadyBilled && !existingItem
          };
        });
      return eligible as unknown as T;
    }

    if (endpoint === '/nfse/batches') {
      if (method === 'POST') {
        const body = JSON.parse((options.body as string) || '{}');
        const comp = body.competence || '2026-10';
        const batchId = `batch-${comp}-${Date.now().toString().slice(-4)}`;
        const batchNum = `LOTE-${comp.replace('-', '')}-${localStore.nfseBatches.length + 1}`;
        
        const createdItems: NfseItem[] = [];
        let totalAmt = 0;

        for (const sId of body.selected_student_ids || []) {
          const st = localStore.students.find(s => s.id === sId);
          if (!st) continue;
          totalAmt += st.monthly_fee;
          const nextDps = localStore.nfseConfig.next_dps_number++;
          const dpsId = `DPS330490411234567800019500001${String(nextDps).padStart(15, '0')}`;

          const item: NfseItem = {
            id: `item-${Date.now()}-${Math.random().toString().slice(2, 6)}`,
            batch_id: batchId,
            transaction_id: `tx-${st.id}`,
            student_id: st.id,
            idempotency_key: `idemp_${st.id}_${comp}`,
            student_name: st.name,
            student_cpf: st.cpf,
            student_cpf_masked: `${st.cpf.slice(0, 3)}.***.***-${st.cpf.slice(-2)}`,
            is_cpf_valid: true,
            amount: st.monthly_fee,
            ctribnac: "06.04.01",
            service_description: `Prestação de serviços de atividades físicas e natação - Competência ${comp} - Aluno: ${st.name}`,
            dps_series: "1",
            dps_number: nextDps,
            dps_id: dpsId,
            status: 'in_review',
            created_at: new Date().toISOString()
          };
          createdItems.push(item);
          localStore.nfseItems.unshift(item);
        }

        const newBatch: NfseBatch = {
          id: batchId,
          batch_number: batchNum,
          competence: comp,
          status: 'in_review',
          total_items: createdItems.length,
          total_amount: totalAmt,
          created_by: "Caroline Mendonça (Admin)",
          notes: body.notes || "Lote criado via fallback local",
          created_at: new Date().toISOString()
        };

        localStore.nfseBatches.unshift(newBatch);
        return { batch: newBatch, items: createdItems } as unknown as T;
      }
      return localStore.nfseBatches as unknown as T;
    }

    if (endpoint.startsWith('/nfse/batches/')) {
      const parts = endpoint.split('/');
      const batchId = parts[3];

      if (endpoint.endsWith('/approve')) {
        const batch = localStore.nfseBatches.find(b => b.id === batchId);
        if (batch) {
          batch.status = 'approved';
          batch.approved_by = "Marcio Viana (Admin)";
          batch.approved_at = new Date().toISOString();
          localStore.nfseItems.filter(it => it.batch_id === batchId).forEach(it => {
            it.status = 'approved';
          });
        }
        return { batch, message: "Lote formalmente aprovado com sucesso." } as unknown as T;
      }

      if (endpoint.endsWith('/transmit')) {
        const batch = localStore.nfseBatches.find(b => b.id === batchId);
        if (batch) {
          batch.status = 'completed';
          localStore.nfseItems.filter(it => it.batch_id === batchId).forEach((it, idx) => {
            it.status = 'issued';
            it.nfse_number = `2026000${it.dps_number}`;
            it.nfse_key = `330490412345678000195000010000000002026000${it.dps_number}001`;
            it.verification_code = `V-${it.dps_number}SG`;
            it.transmitted_at = new Date().toISOString();
          });
        }
        return { batch, message: "Lote transmitido com sucesso (Modo Seguro Homologação)." } as unknown as T;
      }

      // Detalhes do lote
      const batch = localStore.nfseBatches.find(b => b.id === batchId);
      const items = localStore.nfseItems.filter(it => it.batch_id === batchId);
      return { batch, items } as unknown as T;
    }

    if (endpoint.startsWith('/nfse/items/')) {
      const parts = endpoint.split('/');
      const itemId = parts[3];
      const item = localStore.nfseItems.find(it => it.id === itemId);

      if (endpoint.endsWith('/reconcile')) {
        if (item) {
          item.status = 'issued';
          item.nfse_number = `2026REC${item.dps_number}`;
          item.nfse_key = `330490412345678000195000010000000002026REC${item.dps_number}001`;
          item.verification_code = `V-REC${item.dps_number}`;
        }
        return { item, message: "NFS-e confirmada com sucesso via reconciliação." } as unknown as T;
      }

      if (endpoint.endsWith('/xml')) {
        return {
          item_id: itemId,
          dps_id: item?.dps_id,
          xml_content: `<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.00"><infDPS Id="${item?.dps_id}"><tpAmb>2</tpAmb><dCompet>2026-10-01</dCompet><prest><CNPJ>12345678000195</CNPJ></prest><toma><CPF>${item?.student_cpf}</CPF><xNome>${item?.student_name}</xNome></toma><serv><cServ><cTribNac>06.04.01</cTribNac><xDescServ>${item?.service_description}</xDescServ></cServ></serv><valores><vServPrest><vServ>${item?.amount}</vServ></vServPrest></valores></infDPS></DPS>`
        } as unknown as T;
      }

      if (method === 'PUT') {
        const body = JSON.parse((options.body as string) || '{}');
        if (item) {
          Object.assign(item, body);
        }
        return item as unknown as T;
      }
    }
  }

  return [] as unknown as T;
}

export const api = {
  getProfiles: () => request<UserProfile[]>('/auth/profiles'),
  getDashboard: (role: string) => request<DashboardMetrics>('/dashboard/metrics', {}, role),
  getStudents: (params?: { search?: string; status?: string; modality?: string }) => {
    const filtered: Record<string, string> = {};
    if (params?.search) filtered.search = params.search;
    if (params?.status) filtered.status = params.status;
    if (params?.modality) filtered.modality = params.modality;
    const q = new URLSearchParams(filtered).toString();
    return request<Student[]>(q ? `/students?${q}` : '/students');
  },
  createStudent: (data: Omit<Student, 'id' | 'enrolled_at'>) =>
    request<Student>('/students', { method: 'POST', body: JSON.stringify(data) }),
  getFinancialSummary: (role: string) => request<FinancialSummary>('/financial/summary', {}, role),
  getFinancialTransactions: (role: string, type?: string) =>
    request<FinancialTransaction[]>(`/financial/transactions${type ? `?type=${type}` : ''}`, {}, role),
  createTransaction: (data: Omit<FinancialTransaction, 'id' | 'paid_at'>, role: string) =>
    request<FinancialTransaction>('/financial/transactions', { method: 'POST', body: JSON.stringify(data) }, role),
  getAnnualPayments: (year: number = 2026) =>
    request<AnnualPaymentsResponse>(`/financial/annual-payments?year=${year}`),
  getKwPayments: () => request<KwPaymentsResponse>('/financial/kw-payments'),
  lockAnnualPayments: (data: {
    student_id: string;
    year_ref: number;
    month_ref: number;
    lock_following: boolean;
    notes?: string;
  }) => request<{ locked_count: number; payments: AnnualPaymentRecord[] }>('/financial/annual-payments/lock', { method: 'POST', body: JSON.stringify(data) }),
  saveAnnualPayment: (data: {
    student_id: string;
    month_ref: number;
    year_ref: number;
    payment_date: string;
    amount_paid: number;
    payment_method: string;
    status: string;
    notes?: string;
  }) => request<AnnualPaymentRecord>('/financial/annual-payments', { method: 'POST', body: JSON.stringify(data) }),
  saveAnnualPaymentsBatch: (data: {
    student_id: string;
    year_ref: number;
    months: number[];
    payment_date: string;
    amount_paid: number;
    payment_method: string;
    status: string;
    notes?: string;
  }) => request<{ saved_count: number; payments: AnnualPaymentRecord[] }>('/financial/annual-payments/batch', { method: 'POST', body: JSON.stringify(data) }),
  deleteAnnualPayment: (studentId: string, year: number, month: number) =>
    request<{ removed: boolean }>(`/financial/annual-payments/${studentId}/${year}/${month}`, { method: 'DELETE' }),
  updateAnnualPayment: (studentId: string, month: string, value: string | null, role: string) =>
    request<{ student_id: string; payments_2026: Record<string, string | null> }>(
      `/financial/annual-payments/${studentId}`,
      { method: 'PUT', body: JSON.stringify({ month, value }) },
      role
    ),
  getClasses: (modality?: string) => request<GymClass[]>(`/classes${modality ? `?modality=${modality}` : ''}`),
  getBirthdays: (params?: { month?: number; search?: string }) => {
    const filtered: Record<string, string> = {};
    if (params?.month !== undefined) filtered.month = String(params.month);
    if (params?.search) filtered.search = params.search;
    const q = new URLSearchParams(filtered).toString();
    return request<BirthdayRecord[]>(q ? `/birthdays?${q}` : '/birthdays');
  },
  getVacancies: () => request<{ hidro: HidroVacancyBlock[]; pilates: PilatesVacancySlot[] }>('/classes/vacancies'),
  updateHidroVacancy: (blockId: string, data: { slot_number: number; day: string; student_name: string | null }) =>
    request<HidroVacancyBlock>(`/classes/vacancies/hidro/${blockId}`, { method: 'PUT', body: JSON.stringify(data) }),
  updatePilatesVacancy: (slotId: string, data: { slot_number: number; student_name: string | null }) =>
    request<PilatesVacancySlot>(`/classes/vacancies/pilates/${slotId}`, { method: 'PUT', body: JSON.stringify(data) }),
  enrollInClass: (classId: string, studentId: string) =>
    request<{ message: string }>(`/classes/${classId}/enroll?student_id=${studentId}`, { method: 'POST' }),
  getWorkouts: (studentId?: string) => request<Workout[]>(`/workouts${studentId ? `?student_id=${studentId}` : ''}`),
  createWorkout: (data: any) => request<Workout>('/workouts', { method: 'POST', body: JSON.stringify(data) }),
  getCheckins: () => request<CheckInRecord[]>('/checkins'),
  doCheckin: (cpfOrId: string) => request<any>('/checkins', { method: 'POST', body: JSON.stringify({ cpf_or_id: cpfOrId }) }),

  // ----------------------------------------------------
  // MÓDULO DE NOTAS FISCAIS ELETRÔNICAS (NFS-E NACIONAL)
  // ----------------------------------------------------
  getNfseConfig: (role: string = 'admin') =>
    request<NfseCompanyConfig>('/nfse/config', {}, role),
  updateNfseConfig: (data: Partial<NfseCompanyConfig>, role: string = 'admin') =>
    request<NfseCompanyConfig>('/nfse/config', { method: 'PUT', body: JSON.stringify(data) }, role),
  getNfseCertificateStatus: (role: string = 'admin') =>
    request<CertificateStatus>('/nfse/certificate-status', {}, role),
  getEligibleStudents: (competence: string, role: string = 'admin') =>
    request<EligibleStudent[]>(`/nfse/eligible-students?competence=${competence}`, {}, role),
  getNfseBatches: (competence?: string, status?: string, role: string = 'admin') => {
    const q = new URLSearchParams();
    if (competence) q.append('competence', competence);
    if (status) q.append('status', status);
    return request<NfseBatch[]>(`/nfse/batches${q.toString() ? `?${q.toString()}` : ''}`, {}, role);
  },
  getNfseBatchDetails: (batchId: string, role: string = 'admin') =>
    request<{ batch: NfseBatch; items: NfseItem[] }>(`/nfse/batches/${batchId}`, {}, role),
  createNfseBatch: (data: { competence: string; selected_student_ids: string[]; notes?: string }, role: string = 'admin') =>
    request<{ batch: NfseBatch; items: NfseItem[]; message: string }>('/nfse/batches', { method: 'POST', body: JSON.stringify(data) }, role),
  updateNfseItem: (itemId: string, data: Partial<NfseItem>, role: string = 'admin') =>
    request<NfseItem>(`/nfse/items/${itemId}`, { method: 'PUT', body: JSON.stringify(data) }, role),
  approveNfseBatch: (batchId: string, approverName: string, notes?: string, role: string = 'admin') =>
    request<{ batch: NfseBatch; message: string }>(`/nfse/batches/${batchId}/approve`, {
      method: 'POST',
      body: JSON.stringify({ approver_name: approverName, notes })
    }, role),
  transmitNfseBatch: (batchId: string, role: string = 'admin') =>
    request<{ batch: NfseBatch; summary: any; message: string }>(`/nfse/batches/${batchId}/transmit`, {
      method: 'POST'
    }, role),
  reconcileNfseItem: (itemId: string, role: string = 'admin') =>
    request<{ item: NfseItem; message: string }>(`/nfse/items/${itemId}/reconcile`, { method: 'POST' }, role),
  getNfseItemXml: (itemId: string, role: string = 'admin') =>
    request<{ item_id: string; dps_id: string; xml_content: string }>(`/nfse/items/${itemId}/xml`, {}, role)
};
