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
  CertificateStatus,
} from '../types';
import { requireSupabase, isLocalDevPreview } from './supabase';
import { getDevDataset, persistDevDataset } from './devStore';

const MONTH_LABELS: Record<number, string> = {
  1: 'JAN',
  2: 'FEV',
  3: 'MARÇ',
  4: 'ABR',
  5: 'MAI',
  6: 'JUN',
  7: 'JUL',
  8: 'AGO',
  9: 'SET',
  10: 'OUT',
  11: 'NOV',
  12: 'DEZ',
};

const LABEL_TO_MONTH: Record<string, number> = {
  JAN: 1,
  FEV: 2,
  MAR: 3,
  MARÇ: 3,
  ABR: 4,
  MAI: 5,
  JUN: 6,
  JUL: 7,
  AGO: 8,
  SET: 9,
  OUT: 10,
  NOV: 11,
  DEZ: 12,
};

export function normalizeStudentName(name: string): string {
  return (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeUniqueStudentStats(students: Student[]) {
  const counts = new Map<string, number>();
  for (const s of students) {
    const key = normalizeStudentName(s.name);
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  let multiModality = 0;
  counts.forEach((c) => {
    if (c > 1) multiModality += 1;
  });
  return {
    totalEnrollments: students.length,
    uniqueStudents: counts.size,
    multiModalityStudents: multiModality,
    nameCounts: counts,
  };
}

function mapStudent(row: any): Student {
  return {
    ...row,
    monthly_fee: Number(row.monthly_fee ?? 0),
    due_day: Number(row.due_day ?? 10),
    modalities: Array.isArray(row.modalities) ? row.modalities : [],
    pending_fields: Array.isArray(row.pending_fields) ? row.pending_fields : [],
    payments_2026: row.payments_2026 || {},
  };
}

function mapAnnualPayment(row: any): AnnualPaymentRecord {
  const monthRef = Number(row.month_ref);
  return {
    id: row.id,
    student_id: row.student_id,
    student_name: row.student_name ?? undefined,
    ficha: row.ficha ?? undefined,
    month_ref: monthRef,
    month_label: MONTH_LABELS[monthRef] || String(monthRef),
    year_ref: Number(row.year_ref),
    payment_date: row.payment_date ?? null,
    amount_paid: Number(row.amount_paid ?? 0),
    payment_method: row.payment_method || 'PIX',
    status: row.status || 'Pago',
    notes: row.notes ?? null,
    updated_at: row.updated_at,
  };
}

function mapTransaction(row: any): FinancialTransaction {
  return {
    ...row,
    amount: Number(row.amount ?? 0),
  };
}

function mapHidroBlock(row: any): HidroVacancyBlock {
  return {
    id: row.id,
    title: row.title,
    raw_title: row.raw_title,
    time: row.time,
    pool: row.pool,
    group: row.group_name ?? row.group,
    days: Array.isArray(row.days) ? row.days : [],
    max_slots: Number(row.max_slots ?? 10),
    occupied_by_day: row.occupied_by_day || {},
    free_by_day: row.free_by_day || {},
    peak_occupied: Number(row.peak_occupied ?? 0),
    note: row.note ?? null,
    slots: Array.isArray(row.slots) ? row.slots : [],
  };
}

function mapPilatesSlot(row: any): PilatesVacancySlot {
  return {
    id: row.id,
    modality: row.modality,
    time: row.time,
    days: row.days,
    max_capacity: Number(row.max_capacity ?? 4),
    occupied_count: Number(row.occupied_count ?? 0),
    free_count: Number(row.free_count ?? 0),
    slots: Array.isArray(row.slots) ? row.slots : [],
  };
}

function cleanDigits(value: string): string {
  return (value || '').replace(/\D/g, '');
}

function isValidCpf(cpfRaw: string): { valid: boolean; message: string } {
  const digits = cleanDigits(cpfRaw);
  if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) {
    return { valid: false, message: 'CPF inválido ou ausente no cadastro' };
  }
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(digits[i], 10) * (10 - i);
  let rev = 11 - (sum % 11);
  if (rev >= 10) rev = 0;
  if (rev !== parseInt(digits[9], 10)) {
    return { valid: false, message: 'Dígito verificador do CPF inválido' };
  }
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(digits[i], 10) * (11 - i);
  rev = 11 - (sum % 11);
  if (rev >= 10) rev = 0;
  if (rev !== parseInt(digits[10], 10)) {
    return { valid: false, message: 'Dígito verificador do CPF inválido' };
  }
  return { valid: true, message: '' };
}

function maskCpf(cpfRaw: string): string {
  const digits = cleanDigits(cpfRaw);
  if (digits.length !== 11) return cpfRaw || '—';
  return `${digits.slice(0, 3)}.***.***-${digits.slice(-2)}`;
}

async function callNfseBackend<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  const baseUrl = (import.meta.env.VITE_API_URL as string | undefined)
    ?.trim()
    .replace(/\/api\/?$/, '')
    .replace(/\/$/, '');
  if (!baseUrl) {
    throw new Error('Configure VITE_API_URL para conectar o AcquaPlanet ao backend fiscal.');
  }
  const { data, error } = await requireSupabase().auth.getSession();
  if (error || !data.session?.access_token) {
    throw new Error('Faça login novamente para transmitir ou consultar notas fiscais.');
  }
  const response = await fetch(`${baseUrl}/api/nfse/corvo/${path.replace(/^\//, '')}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.detail || payload.message || `Erro do backend fiscal (${response.status}).`);
  }
  return payload as T;
}

function filterStudentsList(
  list: Student[],
  params?: { search?: string; status?: string; modality?: string }
): Student[] {
  let results = [...list];
  const search = params?.search?.trim().toLowerCase();
  if (search && search !== 'undefined' && search !== 'null') {
    results = results.filter(
      (s) =>
        (s.name || '').toLowerCase().includes(search) ||
        (s.registration_number || '').toLowerCase().includes(search) ||
        (s.ficha || '').toLowerCase().includes(search) ||
        (s.id || '').toLowerCase().includes(search) ||
        (s.cpf || '').toLowerCase().includes(search) ||
        (s.phone || '').toLowerCase().includes(search) ||
        (s.email || '').toLowerCase().includes(search) ||
        (s.address || '').toLowerCase().includes(search) ||
        (s.notes || '').toLowerCase().includes(search) ||
        (s.modality || '').toLowerCase().includes(search)
    );
  }

  const status = params?.status;
  if (status && !['all', 'undefined', 'null', ''].includes(status)) {
    if (status === 'review') {
      results = results.filter((s) => s.needs_review);
    } else {
      results = results.filter((s) => s.status === status);
    }
  }

  const modality = params?.modality;
  if (modality && !['all', 'undefined', 'null', ''].includes(modality)) {
    const mLower = modality.toLowerCase();
    results = results.filter(
      (s) =>
        (s.modalities || []).some((m) => m.toLowerCase().includes(mLower)) ||
        (s.modality || '').toLowerCase().includes(mLower)
    );
  }

  return results;
}

function buildDashboardMetrics(
  students: Student[],
  hidroBlocks: HidroVacancyBlock[],
  pilatesSlots: PilatesVacancySlot[],
  classes: GymClass[],
  checkins: CheckInRecord[],
  payments2026Dec: AnnualPaymentRecord[],
  transactions: FinancialTransaction[] | null,
  isAdmin: boolean
): DashboardMetrics {
  const uniqueInfo = computeUniqueStudentStats(students);
  const active_students = students.filter((s) => s.status === 'active').length;
  const overdue_students = students.filter((s) => s.status === 'overdue').length;
  const suspended_students = students.filter((s) => s.status === 'suspended').length;

  const hidro_count = students.filter((s) =>
    (s.modality || s.modalities?.[0] || '').toLowerCase().includes('hidro')
  ).length;
  const pilates_count = students.filter((s) =>
    (s.modality || s.modalities?.[0] || '').toLowerCase().includes('pilates')
  ).length;

  // Ocupação real de pico (sem multiplicar o mesmo aluno por 2ª/4ª/6ª)
  const hidroOccupiedPeak = hidroBlocks.reduce((acc, b) => acc + Number(b.peak_occupied || 0), 0);
  const hidroCapPeak = hidroBlocks.reduce((acc, b) => acc + Number(b.max_slots || 0), 0);
  const pilatesOccupied = pilatesSlots.reduce((acc, p) => acc + Number(p.occupied_count || 0), 0);
  const pilatesCap = pilatesSlots.reduce((acc, p) => acc + Number(p.max_capacity || 0), 0);

  const total_occupied_slots = hidroOccupiedPeak + pilatesOccupied;
  const total_capacity_slots = hidroCapPeak + pilatesCap;
  const hidro_free_slots = Math.max(0, hidroCapPeak - hidroOccupiedPeak);
  const pilates_free_slots = Math.max(0, pilatesCap - pilatesOccupied);
  const empty_slots = hidro_free_slots + pilates_free_slots;
  const occupancy_rate =
    total_capacity_slots > 0
      ? Math.round((total_occupied_slots / total_capacity_slots) * 1000) / 10
      : 0;

  const validFees = students
    .map((s) => Number(s.monthly_fee || 0))
    .filter((f) => f > 0);
  const min_monthly_fee = validFees.length > 0 ? Math.min(...validFees) : 140;
  const potential_monthly_revenue = Math.round(empty_slots * min_monthly_fee * 100) / 100;

  const todayPrefix = new Date().toISOString().split('T')[0];
  const checkinsToday = checkins.filter((c) =>
    String(c.checked_in_at || '').startsWith(todayPrefix)
  ).length;

  const paidPayments = payments2026Dec.filter((p) => p.status === 'Pago');
  const lockedPayments = payments2026Dec.filter((p) => p.status === 'Trancado');
  const payments_paid_count = paidPayments.length;
  const payments_pending_count = Math.max(
    0,
    students.length - payments_paid_count - lockedPayments.length
  );
  const paymentsReceivedTotal =
    Math.round(paidPayments.reduce((acc, p) => acc + Number(p.amount_paid || 0), 0) * 100) / 100;

  let financial: DashboardMetrics['financial'] = null;
  if (isAdmin && transactions) {
    const otherPaidIncome = transactions
      .filter((t) => t.type === 'income' && t.status === 'paid' && t.category !== 'Mensalidade')
      .reduce((acc, t) => acc + t.amount, 0);
    const txMonthlyIncome = transactions
      .filter((t) => t.type === 'income' && t.status === 'paid')
      .reduce((acc, t) => acc + t.amount, 0);
    // Unifica com os pagamentos reais registrados quando existirem
    const monthly_income =
      paymentsReceivedTotal > 0 ? paymentsReceivedTotal + otherPaidIncome : txMonthlyIncome;
    const pending_income = transactions
      .filter((t) => t.type === 'income' && t.status !== 'paid' && t.status !== ('cancelled' as any))
      .reduce((acc, t) => acc + t.amount, 0);
    const monthly_expenses = transactions
      .filter((t) => t.type === 'expense')
      .reduce((acc, t) => acc + t.amount, 0);

    financial = {
      monthly_income: Math.round(monthly_income * 100) / 100,
      pending_income: Math.round(pending_income * 100) / 100,
      monthly_expenses: Math.round(monthly_expenses * 100) / 100,
      net_balance: Math.round((monthly_income - monthly_expenses) * 100) / 100,
      payments_received_total: paymentsReceivedTotal,
    };
  }

  return {
    total_students: uniqueInfo.totalEnrollments,
    unique_students: uniqueInfo.uniqueStudents,
    multi_modality_students: uniqueInfo.multiModalityStudents,
    active_students,
    overdue_students,
    suspended_students,
    hidro_count,
    pilates_count,
    classes_count: classes.length,
    checkins_today: checkinsToday || checkins.length,
    occupancy_rate,
    total_occupied_slots,
    total_capacity_slots,
    empty_slots,
    hidro_free_slots,
    pilates_free_slots,
    min_monthly_fee,
    potential_monthly_revenue,
    payments_paid_count,
    payments_pending_count,
    is_admin: isAdmin,
    financial,
  };
}

function buildFinancialSummary(
  transactions: FinancialTransaction[],
  decPayments: AnnualPaymentRecord[]
): FinancialSummary {
  const incomes = transactions.filter((t) => t.type === 'income');
  const expenses = transactions.filter((t) => t.type === 'expense');

  const paymentsPaidTotal = decPayments
    .filter((p) => p.status === 'Pago')
    .reduce((acc, p) => acc + Number(p.amount_paid || 0), 0);

  const otherPaidIncome = incomes
    .filter((t) => t.status === 'paid' && t.category !== 'Mensalidade')
    .reduce((acc, t) => acc + t.amount, 0);

  const txPaidIncome = incomes
    .filter((t) => t.status === 'paid')
    .reduce((acc, t) => acc + t.amount, 0);

  const total_received =
    paymentsPaidTotal > 0 ? paymentsPaidTotal + otherPaidIncome : txPaidIncome;
  const total_overdue = incomes
    .filter((t) => t.status === 'overdue')
    .reduce((acc, t) => acc + t.amount, 0);
  const total_pending = incomes
    .filter((t) => t.status === 'pending')
    .reduce((acc, t) => acc + t.amount, 0);
  const total_expenses = expenses.reduce((acc, t) => acc + t.amount, 0);

  const categories: Record<string, number> = {};
  for (const e of expenses) {
    categories[e.category] = (categories[e.category] || 0) + e.amount;
  }

  return {
    total_received: Math.round(total_received * 100) / 100,
    total_overdue: Math.round(total_overdue * 100) / 100,
    total_pending: Math.round(total_pending * 100) / 100,
    total_expenses: Math.round(total_expenses * 100) / 100,
    balance: Math.round((total_received - total_expenses) * 100) / 100,
    expense_breakdown: Object.entries(categories).map(([category, amount]) => ({
      category,
      amount: Math.round(amount * 100) / 100,
    })),
  };
}

function applyStudentPaymentStatus(
  student: Student,
  yearRef: number,
  monthRef: number,
  status: string | null
) {
  if (yearRef !== 2026) return;
  const label = MONTH_LABELS[monthRef];
  if (!student.payments_2026) student.payments_2026 = {};
  if (label) student.payments_2026[label] = status;

  if (monthRef === 12) {
    if (status === 'Trancado') {
      student.status = 'suspended';
      student.month_status = 'Trancado';
    } else if (status === 'Pago') {
      student.status = 'active';
      student.month_status = 'Pago (Dez)';
    } else if (status === 'Pendente') {
      const overdue = !student.due_day_missing && Number(student.due_day ?? 10) < 15;
      student.status = overdue ? 'overdue' : 'active';
      student.month_status = 'Pendente (Dez)';
    } else {
      const overdue = !student.due_day_missing && Number(student.due_day ?? 10) < 15;
      student.status = overdue ? 'overdue' : 'active';
      student.month_status = overdue ? 'Atrasado (Dez)' : 'A Vencer (Dez)';
    }
  }
}

async function syncStudentPayment2026Supabase(
  studentId: string,
  yearRef: number,
  monthRef: number,
  status: string | null
): Promise<Record<string, string | null>> {
  const sb = requireSupabase();
  if (yearRef !== 2026) return {};

  const { data: studentRow } = await sb
    .from('students')
    .select('*')
    .eq('id', studentId)
    .maybeSingle();

  if (!studentRow) return {};
  const mapped = mapStudent(studentRow);
  applyStudentPaymentStatus(mapped, yearRef, monthRef, status);

  await sb
    .from('students')
    .update({
      payments_2026: mapped.payments_2026,
      status: mapped.status,
      month_status: mapped.month_status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', studentId);

  return mapped.payments_2026 || {};
}

const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_RAW_BYTES = 10 * 1024 * 1024; // 10 MB

async function resizeAvatarImage(file: File): Promise<{ blob: Blob; dataUrl: string }> {
  if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
    throw new Error('Formato de imagem inválido. Use JPG, PNG ou WebP.');
  }
  if (file.size > MAX_AVATAR_RAW_BYTES) {
    throw new Error('A imagem é muito grande. Escolha um arquivo de até 10 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem.'));
      el.src = objectUrl;
    });

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Não foi possível processar a imagem neste navegador.');
    }

    const side = Math.min(img.width, img.height);
    const sx = (img.width - side) / 2;
    const sy = (img.height - side) / 2;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Falha ao converter a imagem.'))),
        'image/jpeg',
        0.85
      );
    });

    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const api = {
  // ----------------------------------------------------
  // PERFIS
  // ----------------------------------------------------
  getProfiles: async (): Promise<UserProfile[]> => {
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      return ds.profiles;
    }
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('profiles')
      .select('id, name, email, role, specialty, avatar_url')
      .order('role')
      .order('name');
    if (error) throw new Error(error.message);
    return (data || []) as UserProfile[];
  },

  uploadProfileAvatar: async (userId: string, file: File): Promise<string> => {
    const { blob, dataUrl } = await resizeAvatarImage(file);

    if (isLocalDevPreview) {
      return dataUrl;
    }

    const sb = requireSupabase();
    const path = `${userId}/avatar.jpg`;
    const { error: uploadError } = await sb.storage.from('avatars').upload(path, blob, {
      upsert: true,
      contentType: 'image/jpeg',
      cacheControl: '3600',
    });

    if (uploadError) {
      console.warn(
        'Bucket avatars indisponível no Supabase Storage; usando data URL comprimida:',
        uploadError.message
      );
      return dataUrl;
    }

    const { data: pubData } = sb.storage.from('avatars').getPublicUrl(path);
    return `${pubData.publicUrl}?v=${Date.now()}`;
  },

  updateProfile: async (
    userId: string,
    updates: { name?: string; avatar_url?: string | null }
  ): Promise<UserProfile> => {
    const trimmedName = updates.name !== undefined ? updates.name.trim() : undefined;
    if (trimmedName !== undefined && trimmedName.length < 2) {
      throw new Error('Informe um nome com pelo menos 2 caracteres.');
    }

    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const target =
        ds.profiles.find((p) => p.id === userId) ||
        ds.profiles.find((p) => p.role === 'admin') ||
        ds.profiles[0];

      if (!target) {
        throw new Error('Perfil não encontrado.');
      }

      if (trimmedName !== undefined) {
        target.name = trimmedName;
      }
      if (updates.avatar_url !== undefined) {
        target.avatar_url = updates.avatar_url || undefined;
      }
      persistDevDataset();
      return { ...target, role: 'admin' };
    }

    const sb = requireSupabase();
    const payload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    if (trimmedName !== undefined) {
      payload.name = trimmedName;
    }
    if (updates.avatar_url !== undefined) {
      payload.avatar_url = updates.avatar_url;
    }

    const { data, error } = await sb
      .from('profiles')
      .update(payload)
      .eq('id', userId)
      .select('id, name, email, role, specialty, avatar_url')
      .single();

    if (error) throw new Error(error.message);

    if (updates.avatar_url === null) {
      void sb.storage
        .from('avatars')
        .remove([`${userId}/avatar.jpg`])
        .catch(() => {});
    }

    const authMeta: Record<string, any> = {};
    if (trimmedName !== undefined) authMeta.name = trimmedName;
    if (updates.avatar_url !== undefined) authMeta.avatar_url = updates.avatar_url;
    if (Object.keys(authMeta).length > 0) {
      void sb.auth.updateUser({ data: authMeta }).catch(() => {});
    }

    return {
      ...data,
      avatar_url: data.avatar_url ?? undefined,
    } as UserProfile;
  },

  // ----------------------------------------------------
  // DASHBOARD
  // ----------------------------------------------------
  getDashboard: async (role: string): Promise<DashboardMetrics> => {
    const isAdmin = role === 'admin';
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const dec26 = ds.annual_payments.filter((p) => p.year_ref === 2026 && p.month_ref === 12);
      return buildDashboardMetrics(
        ds.students,
        ds.vagas_hidro,
        ds.vagas_pilates,
        ds.classes,
        ds.check_ins,
        dec26,
        isAdmin ? ds.financial_transactions : null,
        isAdmin
      );
    }

    const sb = requireSupabase();
    const [studentsRes, hidroRes, pilatesRes, classesRes, checkinsRes, decPayRes, txRes] =
      await Promise.all([
        sb.from('students').select('*'),
        sb.from('hidro_vacancy_blocks').select('*'),
        sb.from('pilates_vacancy_slots').select('*'),
        sb.from('classes').select('*'),
        sb.from('check_ins').select('*'),
        sb.from('annual_payments').select('*').eq('year_ref', 2026).eq('month_ref', 12),
        isAdmin
          ? sb.from('financial_transactions').select('*')
          : Promise.resolve({ data: null, error: null }),
      ]);

    if (studentsRes.error) throw new Error(studentsRes.error.message);
    if (classesRes.error) throw new Error(classesRes.error.message);
    if (checkinsRes.error) throw new Error(checkinsRes.error.message);

    return buildDashboardMetrics(
      (studentsRes.data || []).map(mapStudent),
      (hidroRes.data || []).map(mapHidroBlock),
      (pilatesRes.data || []).map(mapPilatesSlot),
      (classesRes.data || []) as GymClass[],
      (checkinsRes.data || []) as CheckInRecord[],
      (decPayRes.data || []).map(mapAnnualPayment),
      txRes.data ? txRes.data.map(mapTransaction) : null,
      isAdmin
    );
  },

  // ----------------------------------------------------
  // ALUNOS
  // ----------------------------------------------------
  getStudents: async (params?: {
    search?: string;
    status?: string;
    modality?: string;
  }): Promise<Student[]> => {
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      return filterStudentsList(ds.students, params);
    }
    const sb = requireSupabase();
    const { data, error } = await sb.from('students').select('*').order('name', { ascending: true });
    if (error) throw new Error(error.message);
    return filterStudentsList((data || []).map(mapStudent), params);
  },

  createStudent: async (data: Omit<Student, 'id' | 'enrolled_at'>): Promise<Student> => {
    let birthDay: number | null = data.birth_day ?? null;
    let birthMonth: number | null = data.birth_month ?? null;
    let birthYear: number | null = data.birth_year ?? null;

    if (data.birth_date && /^\d{4}-\d{2}-\d{2}$/.test(data.birth_date)) {
      const [y, m, d] = data.birth_date.split('-').map((n) => parseInt(n, 10));
      birthYear = y;
      birthMonth = m;
      birthDay = d;
    }

    const fichaVal = data.ficha || data.registration_number || '';
    const today = new Date().toISOString().split('T')[0];

    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const created: Student = {
        ...data,
        id: `s${String(ds.students.length + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`,
        registration_number: data.registration_number || fichaVal,
        ficha: fichaVal,
        name: data.name.trim(),
        birth_day: birthDay,
        birth_month: birthMonth,
        birth_year: birthYear,
        modality: data.modality || data.modalities?.[0] || 'Hidroginástica',
        modalities: data.modalities?.length ? data.modalities : [data.modality || 'Hidroginástica'],
        monthly_fee: Number(data.monthly_fee ?? 180),
        due_day: Number(data.due_day ?? 10),
        enrolled_at: today,
      };
      ds.students.unshift(created);
      if (birthDay && birthMonth) {
        ds.birthdays.push({
          id: `b-${created.id}`,
          name: created.name,
          birth_date: created.birth_date || null,
          display_date: `${String(birthDay).padStart(2, '0')}/${String(birthMonth).padStart(2, '0')}${
            birthYear ? `/${birthYear}` : ''
          }`,
          day: birthDay,
          month: birthMonth,
          year: birthYear,
          student_id: created.id,
          ficha: created.ficha || null,
          phone: created.phone || null,
          modality: created.modality || null,
        });
      }
      persistDevDataset();
      return created;
    }

    const sb = requireSupabase();
    const payload = {
      registration_number: data.registration_number || fichaVal || null,
      ficha: fichaVal || null,
      name: data.name.trim(),
      email: data.email || '',
      phone: data.phone || '',
      cpf: data.cpf || '',
      address: data.address || null,
      birth_date: data.birth_date || null,
      birth_day: birthDay,
      birth_month: birthMonth,
      birth_year: birthYear,
      schedule_time: data.schedule_time || null,
      schedule_days: data.schedule_days || null,
      modality: data.modality || data.modalities?.[0] || 'Hidroginástica',
      modalities: data.modalities?.length ? data.modalities : [data.modality || 'Hidroginástica'],
      plan: data.plan || 'Plano Acqua',
      status: data.status || 'active',
      month_status: data.month_status || null,
      monthly_fee: Number(data.monthly_fee ?? 180),
      due_day: Number(data.due_day ?? 10),
      due_day_missing: Boolean(data.due_day_missing),
      emergency_contact: data.emergency_contact || null,
      medical_notes: data.medical_notes || null,
      medical_certificate: data.medical_certificate || null,
      notes: data.notes || null,
      needs_review: Boolean(data.needs_review),
      pending_fields: data.pending_fields || [],
      payments_2026: data.payments_2026 || {},
      enrolled_at: today,
    };

    const { data: inserted, error } = await sb
      .from('students')
      .insert(payload)
      .select('*')
      .single();

    if (error) throw new Error(error.message);

    if (birthDay && birthMonth) {
      const displayDate = `${String(birthDay).padStart(2, '0')}/${String(birthMonth).padStart(2, '0')}${
        birthYear ? `/${birthYear}` : ''
      }`;
      await sb.from('birthdays').insert({
        name: inserted.name,
        birth_date: inserted.birth_date,
        display_date: displayDate,
        day: birthDay,
        month: birthMonth,
        year: birthYear,
        student_id: inserted.id,
        ficha: inserted.ficha,
        phone: inserted.phone,
        modality: inserted.modality,
      });
    }

    return mapStudent(inserted);
  },

  updateStudent: async (studentId: string, data: Partial<Student>): Promise<Student> => {
    let extraBirth: Partial<Student> = {};
    if (data.birth_date && /^\d{4}-\d{2}-\d{2}$/.test(data.birth_date)) {
      const [y, m, d] = data.birth_date.split('-').map((n) => parseInt(n, 10));
      extraBirth = { birth_year: y, birth_month: m, birth_day: d };
    }

    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const idx = ds.students.findIndex((s) => s.id === studentId);
      if (idx < 0) throw new Error('Aluno não encontrado');
      const merged: Student = {
        ...ds.students[idx],
        ...data,
        ...extraBirth,
        registration_number:
          data.ficha !== undefined ? data.ficha : ds.students[idx].registration_number,
        monthly_fee:
          data.monthly_fee !== undefined
            ? Number(data.monthly_fee)
            : ds.students[idx].monthly_fee,
        due_day: data.due_day !== undefined ? Number(data.due_day) : ds.students[idx].due_day,
      };
      ds.students[idx] = merged;
      persistDevDataset();
      return merged;
    }

    const sb = requireSupabase();
    const { data: updated, error } = await sb
      .from('students')
      .update({
        ...data,
        ...extraBirth,
        registration_number: data.ficha !== undefined ? data.ficha : data.registration_number,
        updated_at: new Date().toISOString(),
      })
      .eq('id', studentId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapStudent(updated);
  },

  deleteStudent: async (studentId: string): Promise<{ message: string }> => {
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      ds.students = ds.students.filter((s) => s.id !== studentId);
      ds.annual_payments = ds.annual_payments.filter((p) => p.student_id !== studentId);
      persistDevDataset();
      return { message: 'Aluno removido com sucesso' };
    }
    const sb = requireSupabase();
    const { error } = await sb.from('students').delete().eq('id', studentId);
    if (error) throw new Error(error.message);
    return { message: 'Aluno removido com sucesso' };
  },

  // ----------------------------------------------------
  // FINANCEIRO (RLS exige perfil admin no banco)
  // ----------------------------------------------------
  getFinancialSummary: async (role: string): Promise<FinancialSummary> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo financeiro é restrito exclusivamente aos administradores.'
      );
    }
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const dec26 = ds.annual_payments.filter((p) => p.year_ref === 2026 && p.month_ref === 12);
      return buildFinancialSummary(ds.financial_transactions, dec26);
    }
    const sb = requireSupabase();
    const [txRes, decRes] = await Promise.all([
      sb.from('financial_transactions').select('*'),
      sb.from('annual_payments').select('*').eq('year_ref', 2026).eq('month_ref', 12),
    ]);
    if (txRes.error) throw new Error(txRes.error.message);
    return buildFinancialSummary(
      (txRes.data || []).map(mapTransaction),
      (decRes.data || []).map(mapAnnualPayment)
    );
  },

  getFinancialTransactions: async (
    role: string,
    type?: string
  ): Promise<FinancialTransaction[]> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo financeiro é restrito exclusivamente aos administradores.'
      );
    }
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      let list = [...ds.financial_transactions];
      if (type && type !== 'all') list = list.filter((t) => t.type === type);
      return list;
    }
    const sb = requireSupabase();
    let query = sb
      .from('financial_transactions')
      .select('*')
      .order('due_date', { ascending: false });

    if (type && type !== 'all') {
      query = query.eq('type', type);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data || []).map(mapTransaction);
  },

  createTransaction: async (
    data: Omit<FinancialTransaction, 'id' | 'paid_at'> & {
      month_ref?: number;
      year_ref?: number;
      payment_method?: string;
    },
    role: string
  ): Promise<FinancialTransaction> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo financeiro é restrito exclusivamente aos administradores.'
      );
    }
    const paidAt = data.status === 'paid' ? new Date().toISOString() : null;
    const txData: Omit<FinancialTransaction, 'id' | 'paid_at'> = {
      description: data.description,
      type: data.type,
      category: data.category,
      amount: Number(data.amount),
      status: data.status || 'paid',
      due_date: data.due_date,
      student_id: data.student_id || null,
    };

    let createdTx: FinancialTransaction;
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      createdTx = {
        ...txData,
        id: `tx-${Date.now()}`,
        paid_at: paidAt,
      };
      ds.financial_transactions.unshift(createdTx);
      persistDevDataset();
    } else {
      const sb = requireSupabase();
      const { data: userRes } = await sb.auth.getUser();
      const { data: inserted, error } = await sb
        .from('financial_transactions')
        .insert({
          ...txData,
          paid_at: paidAt,
          created_by: userRes.user?.id || null,
        })
        .select('*')
        .single();

      if (error) throw new Error(error.message);
      createdTx = mapTransaction(inserted);
    }

    // Automação: se for mensalidade de um aluno já marcada como Paga (ou Pendente),
    // computa automaticamente no Controle de Pagamentos sem precisar marcar de novo!
    if (txData.type === 'income' && txData.student_id) {
      const dateMatch = (txData.due_date || '').match(/^(\d{4})-(\d{2})/);
      const yearRef = data.year_ref || (dateMatch ? parseInt(dateMatch[1], 10) : new Date().getFullYear());
      const monthRef = data.month_ref || (dateMatch ? parseInt(dateMatch[2], 10) : new Date().getMonth() + 1);
      await api.saveAnnualPayment({
        student_id: txData.student_id,
        year_ref: yearRef,
        month_ref: monthRef,
        payment_date: txData.status === 'paid' ? new Date().toISOString().split('T')[0] : txData.due_date,
        amount_paid: txData.amount,
        payment_method: data.payment_method || 'PIX',
        status: txData.status === 'paid' ? 'Pago' : 'Pendente',
        notes: txData.description,
        _skipTxSync: true,
      });
    }

    return createdTx;
  },

  markTransactionPaid: async (
    txId: string,
    role: string
  ): Promise<FinancialTransaction> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo financeiro é restrito exclusivamente aos administradores.'
      );
    }
    const nowIso = new Date().toISOString();
    let updatedTx: FinancialTransaction;
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const tx = ds.financial_transactions.find((t) => t.id === txId);
      if (!tx) throw new Error('Transação não encontrada');
      tx.status = 'paid';
      tx.paid_at = nowIso;
      persistDevDataset();
      updatedTx = tx;
    } else {
      const sb = requireSupabase();
      const { data: updated, error } = await sb
        .from('financial_transactions')
        .update({ status: 'paid', paid_at: nowIso })
        .eq('id', txId)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      updatedTx = mapTransaction(updated);
    }

    // Automação: ao dar baixa em uma mensalidade no Financeiro, marca automaticamente no Controle de Pagamentos!
    if (updatedTx.type === 'income' && updatedTx.student_id) {
      const dateMatch = (updatedTx.due_date || '').match(/^(\d{4})-(\d{2})/);
      const yearRef = dateMatch ? parseInt(dateMatch[1], 10) : 2026;
      const monthRef = dateMatch ? parseInt(dateMatch[2], 10) : 12;
      await api.saveAnnualPayment({
        student_id: updatedTx.student_id,
        year_ref: yearRef,
        month_ref: monthRef,
        payment_date: nowIso.split('T')[0],
        amount_paid: updatedTx.amount,
        payment_method: 'PIX',
        status: 'Pago',
        notes: 'Baixado pelo módulo Financeiro',
        _skipTxSync: true,
      });
    }

    return updatedTx;
  },

  deleteTransaction: async (txId: string, role: string): Promise<{ removed: boolean }> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo financeiro é restrito exclusivamente aos administradores.'
      );
    }
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      ds.financial_transactions = ds.financial_transactions.filter((t) => t.id !== txId);
      persistDevDataset();
      return { removed: true };
    }
    const sb = requireSupabase();
    const { error } = await sb.from('financial_transactions').delete().eq('id', txId);
    if (error) throw new Error(error.message);
    return { removed: true };
  },

  // ----------------------------------------------------
  // CONTROLE DE PAGAMENTOS ANUAIS / K..W
  // ----------------------------------------------------
  getAnnualPayments: async (year: number = 2026): Promise<AnnualPaymentsResponse> => {
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const filtered = ds.annual_payments.filter((p) => p.year_ref === year);
      const yearsSet = new Set<number>([2024, 2025, 2026, 2027]);
      ds.annual_payments.forEach((p) => yearsSet.add(p.year_ref));
      const total_paid =
        Math.round(
          filtered.filter((p) => p.status === 'Pago').reduce((a, b) => a + b.amount_paid, 0) * 100
        ) / 100;
      const total_pending =
        Math.round(
          filtered.filter((p) => p.status === 'Pendente').reduce((a, b) => a + b.amount_paid, 0) *
            100
        ) / 100;
      return {
        year,
        available_years: Array.from(yearsSet).sort((a, b) => a - b),
        payments: filtered,
        summary: {
          total_paid,
          total_pending,
          count_paid: filtered.filter((p) => p.status === 'Pago').length,
          count_pending: filtered.filter((p) => p.status === 'Pendente').length,
          count_locked: filtered.filter((p) => p.status === 'Trancado').length,
        },
      };
    }

    const sb = requireSupabase();
    const [yearRes, yearsRes] = await Promise.all([
      sb
        .from('annual_payments')
        .select('*')
        .eq('year_ref', year)
        .order('student_id')
        .order('month_ref'),
      sb.from('annual_payments').select('year_ref'),
    ]);

    if (yearRes.error) throw new Error(yearRes.error.message);

    const payments = (yearRes.data || []).map(mapAnnualPayment);
    const yearsSet = new Set<number>([2024, 2025, 2026, 2027]);
    (yearsRes.data || []).forEach((r: any) => {
      if (r.year_ref) yearsSet.add(Number(r.year_ref));
    });

    const total_paid =
      Math.round(
        payments
          .filter((p) => p.status === 'Pago')
          .reduce((acc, p) => acc + p.amount_paid, 0) * 100
      ) / 100;
    const total_pending =
      Math.round(
        payments
          .filter((p) => p.status === 'Pendente')
          .reduce((acc, p) => acc + p.amount_paid, 0) * 100
      ) / 100;

    return {
      year,
      available_years: Array.from(yearsSet).sort((a, b) => a - b),
      payments,
      summary: {
        total_paid,
        total_pending,
        count_paid: payments.filter((p) => p.status === 'Pago').length,
        count_pending: payments.filter((p) => p.status === 'Pendente').length,
        count_locked: payments.filter((p) => p.status === 'Trancado').length,
      },
    };
  },

  getKwPayments: async (): Promise<KwPaymentsResponse> => {
    const columns = [{ key: '2026-12', label: 'dez/26', year_ref: 2026, month_ref: 12 }];
    for (let m = 1; m <= 12; m++) {
      columns.push({
        key: `2027-${String(m).padStart(2, '0')}`,
        label: MONTH_LABELS[m],
        year_ref: 2027,
        month_ref: m,
      });
    }

    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const payments = ds.annual_payments.filter(
        (p) => (p.year_ref === 2026 && p.month_ref === 12) || p.year_ref === 2027
      );
      return { columns, payments };
    }

    const sb = requireSupabase();
    const { data, error } = await sb
      .from('annual_payments')
      .select('*')
      .or('and(year_ref.eq.2026,month_ref.eq.12),year_ref.eq.2027')
      .order('year_ref')
      .order('month_ref')
      .order('student_id');

    if (error) throw new Error(error.message);
    return { columns, payments: (data || []).map(mapAnnualPayment) };
  },

  saveAnnualPayment: async (data: {
    student_id: string;
    month_ref: number;
    year_ref: number;
    payment_date: string;
    amount_paid: number;
    payment_method: string;
    status: string;
    notes?: string;
    _skipTxSync?: boolean;
  }): Promise<AnnualPaymentRecord> => {
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const st = ds.students.find((s) => s.id === data.student_id);
      if (!st) throw new Error('Aluno não encontrado');
      const rec: AnnualPaymentRecord = {
        student_id: st.id,
        student_name: st.name,
        ficha: st.registration_number || st.ficha || '',
        month_ref: data.month_ref,
        month_label: MONTH_LABELS[data.month_ref] || String(data.month_ref),
        year_ref: data.year_ref,
        payment_date: data.payment_date || new Date().toISOString().split('T')[0],
        amount_paid: Number(data.amount_paid || 0),
        payment_method: data.payment_method || 'PIX',
        status: data.status || 'Pago',
        notes: data.notes ?? null,
        updated_at: new Date().toISOString(),
      };
      const idx = ds.annual_payments.findIndex(
        (p) =>
          p.student_id === rec.student_id &&
          p.year_ref === rec.year_ref &&
          p.month_ref === rec.month_ref
      );
      if (idx >= 0) ds.annual_payments[idx] = rec;
      else ds.annual_payments.push(rec);
      applyStudentPaymentStatus(st, rec.year_ref, rec.month_ref, rec.status);

      // Sincroniza automaticamente no extrato Financeiro
      if (!data._skipTxSync) {
        const refPrefix = `${rec.year_ref}-${String(rec.month_ref).padStart(2, '0')}`;
        const existingTx = ds.financial_transactions.find(
          (t) =>
            t.student_id === st.id &&
            t.type === 'income' &&
            (t.due_date || '').startsWith(refPrefix)
        );
        const mappedStatus =
          rec.status === 'Pago' ? 'paid' : rec.status === 'Trancado' ? ('cancelled' as any) : 'pending';
        if (existingTx) {
          existingTx.status = mappedStatus;
          existingTx.amount = rec.amount_paid;
          existingTx.paid_at = rec.status === 'Pago' ? `${rec.payment_date}T10:00:00` : null;
        } else if (rec.status === 'Pago') {
          ds.financial_transactions.unshift({
            id: `tx-pay-${st.id}-${refPrefix}`,
            description: `Mensalidade ${rec.month_label}/${rec.year_ref} - ${st.name} (${rec.payment_method})`,
            type: 'income',
            category: 'Mensalidade',
            amount: rec.amount_paid,
            status: 'paid',
            due_date: `${refPrefix}-${String(st.due_day || 10).padStart(2, '0')}`,
            paid_at: `${rec.payment_date}T10:00:00`,
            student_id: st.id,
          });
        }
      }

      persistDevDataset();
      return rec;
    }

    const sb = requireSupabase();
    const { data: st, error: stErr } = await sb
      .from('students')
      .select('id, name, registration_number, ficha, due_day')
      .eq('id', data.student_id)
      .maybeSingle();

    if (stErr) throw new Error(stErr.message);
    if (!st) throw new Error('Aluno não encontrado');

    const payload = {
      student_id: st.id,
      student_name: st.name,
      ficha: st.registration_number || st.ficha || '',
      month_ref: data.month_ref,
      year_ref: data.year_ref,
      payment_date: data.payment_date || new Date().toISOString().split('T')[0],
      amount_paid: Number(data.amount_paid || 0),
      payment_method: data.payment_method || 'PIX',
      status: data.status || 'Pago',
      notes: data.notes ?? null,
      updated_at: new Date().toISOString(),
    };

    const { data: saved, error } = await sb
      .from('annual_payments')
      .upsert(payload, { onConflict: 'student_id,year_ref,month_ref' })
      .select('*')
      .single();

    if (error) throw new Error(error.message);

    await syncStudentPayment2026Supabase(st.id, data.year_ref, data.month_ref, payload.status);

    // Sincroniza no financeiro se o usuário for admin (RLS ignora silenciosamente para professores)
    if (!data._skipTxSync && payload.status === 'Pago') {
      const refPrefix = `${payload.year_ref}-${String(payload.month_ref).padStart(2, '0')}`;
      const txId = `tx-pay-${st.id}-${refPrefix}`;
      await sb.from('financial_transactions').upsert(
        {
          id: txId,
          description: `Mensalidade ${MONTH_LABELS[payload.month_ref]}/${payload.year_ref} - ${st.name} (${payload.payment_method})`,
          type: 'income',
          category: 'Mensalidade',
          amount: payload.amount_paid,
          status: 'paid',
          due_date: `${refPrefix}-${String(st.due_day || 10).padStart(2, '0')}`,
          paid_at: new Date().toISOString(),
          student_id: st.id,
        },
        { onConflict: 'id' }
      );
    }

    return mapAnnualPayment(saved);
  },

  saveAnnualPaymentsBatch: async (data: {
    student_id: string;
    year_ref: number;
    months: number[];
    payment_date: string;
    amount_paid: number;
    payment_method: string;
    status: string;
    notes?: string;
  }): Promise<{ saved_count: number; payments: AnnualPaymentRecord[] }> => {
    if (!data.months?.length) throw new Error('Selecione ao menos um mês.');

    if (isLocalDevPreview) {
      const saved: AnnualPaymentRecord[] = [];
      for (const m of data.months) {
        const rec = await api.saveAnnualPayment({
          student_id: data.student_id,
          month_ref: m,
          year_ref: data.year_ref,
          payment_date: data.payment_date,
          amount_paid: data.amount_paid,
          payment_method: data.payment_method,
          status: data.status,
          notes: data.notes,
        });
        saved.push(rec);
      }
      return { saved_count: saved.length, payments: saved };
    }

    const sb = requireSupabase();
    const { data: st } = await sb
      .from('students')
      .select('id, name, registration_number, ficha')
      .eq('id', data.student_id)
      .maybeSingle();

    if (!st) throw new Error('Aluno não encontrado');

    const nowIso = new Date().toISOString();
    const payDate = data.payment_date || nowIso.split('T')[0];

    const rows = data.months
      .filter((m) => m >= 1 && m <= 12)
      .map((m) => ({
        student_id: st.id,
        student_name: st.name,
        ficha: st.registration_number || st.ficha || '',
        month_ref: m,
        year_ref: data.year_ref,
        payment_date: payDate,
        amount_paid: Number(data.amount_paid || 0),
        payment_method: data.payment_method || 'PIX',
        status: data.status || 'Pago',
        notes: data.notes ?? null,
        updated_at: nowIso,
      }));

    const { data: saved, error } = await sb
      .from('annual_payments')
      .upsert(rows, { onConflict: 'student_id,year_ref,month_ref' })
      .select('*');

    if (error) throw new Error(error.message);

    for (const r of rows) {
      await syncStudentPayment2026Supabase(st.id, r.year_ref, r.month_ref, r.status);
    }

    const mapped = (saved || []).map(mapAnnualPayment);
    return { saved_count: mapped.length, payments: mapped };
  },

  lockAnnualPayments: async (data: {
    student_id: string;
    year_ref: number;
    month_ref: number;
    lock_following: boolean;
    notes?: string;
  }): Promise<{ locked_count: number; payments: AnnualPaymentRecord[] }> => {
    const targets: Array<[number, number]> = [];
    if (!data.lock_following) {
      targets.push([data.year_ref, data.month_ref]);
    } else {
      let y = data.year_ref;
      let m = data.month_ref;
      const endYear = Math.max(2027, y);
      while (y < endYear || (y === endYear && m <= 12)) {
        targets.push([y, m]);
        m += 1;
        if (m > 12) {
          m = 1;
          y += 1;
        }
      }
    }

    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const st = ds.students.find((s) => s.id === data.student_id);
      if (!st) throw new Error('Aluno não encontrado');
      const nowIso = new Date().toISOString();
      const saved: AnnualPaymentRecord[] = [];
      for (const [yRef, mRef] of targets) {
        const rec: AnnualPaymentRecord = {
          student_id: st.id,
          student_name: st.name,
          ficha: st.registration_number || st.ficha || '',
          month_ref: mRef,
          month_label: MONTH_LABELS[mRef] || String(mRef),
          year_ref: yRef,
          payment_date: null,
          amount_paid: 0,
          payment_method: 'Trancado',
          status: 'Trancado',
          notes: data.notes || 'Mensalidade trancada',
          updated_at: nowIso,
        };
        const idx = ds.annual_payments.findIndex(
          (p) => p.student_id === st.id && p.year_ref === yRef && p.month_ref === mRef
        );
        if (idx >= 0) ds.annual_payments[idx] = rec;
        else ds.annual_payments.push(rec);
        applyStudentPaymentStatus(st, yRef, mRef, 'Trancado');
        saved.push(rec);
      }
      if (data.lock_following) {
        st.status = 'suspended';
        st.month_status = 'Trancado';
      }
      persistDevDataset();
      return { locked_count: saved.length, payments: saved };
    }

    const sb = requireSupabase();
    const { data: st } = await sb
      .from('students')
      .select('id, name, registration_number, ficha')
      .eq('id', data.student_id)
      .maybeSingle();

    if (!st) throw new Error('Aluno não encontrado');

    const nowIso = new Date().toISOString();
    const rows = targets.map(([yRef, mRef]) => ({
      student_id: st.id,
      student_name: st.name,
      ficha: st.registration_number || st.ficha || '',
      month_ref: mRef,
      year_ref: yRef,
      payment_date: null,
      amount_paid: 0,
      payment_method: 'Trancado',
      status: 'Trancado',
      notes: data.notes || 'Mensalidade trancada',
      updated_at: nowIso,
    }));

    const { data: saved, error } = await sb
      .from('annual_payments')
      .upsert(rows, { onConflict: 'student_id,year_ref,month_ref' })
      .select('*');

    if (error) throw new Error(error.message);

    for (const r of rows) {
      await syncStudentPayment2026Supabase(st.id, r.year_ref, r.month_ref, 'Trancado');
    }

    if (data.lock_following) {
      await sb
        .from('students')
        .update({ status: 'suspended', month_status: 'Trancado', updated_at: nowIso })
        .eq('id', st.id);
    }

    const mapped = (saved || []).map(mapAnnualPayment);
    return { locked_count: mapped.length, payments: mapped };
  },

  deleteAnnualPayment: async (
    studentId: string,
    year: number,
    month: number
  ): Promise<{ removed: boolean }> => {
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      ds.annual_payments = ds.annual_payments.filter(
        (p) => !(p.student_id === studentId && p.year_ref === year && p.month_ref === month)
      );
      const st = ds.students.find((s) => s.id === studentId);
      if (st) applyStudentPaymentStatus(st, year, month, null);
      persistDevDataset();
      return { removed: true };
    }
    const sb = requireSupabase();
    const { error } = await sb
      .from('annual_payments')
      .delete()
      .eq('student_id', studentId)
      .eq('year_ref', year)
      .eq('month_ref', month);

    if (error) throw new Error(error.message);
    await syncStudentPayment2026Supabase(studentId, year, month, null);
    return { removed: true };
  },

  updateAnnualPayment: async (
    studentId: string,
    month: string,
    value: string | null,
    role: string
  ): Promise<{ student_id: string; payments_2026: Record<string, string | null> }> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo financeiro é restrito exclusivamente aos administradores.'
      );
    }
    const mNum = LABEL_TO_MONTH[month.toUpperCase()];
    if (!mNum) throw new Error('Mês inválido');

    if (value) {
      const students = await api.getStudents();
      const st = students.find((s) => s.id === studentId);
      await api.saveAnnualPayment({
        student_id: studentId,
        month_ref: mNum,
        year_ref: 2026,
        payment_date: new Date().toISOString().split('T')[0],
        amount_paid: Number(st?.monthly_fee ?? 160),
        payment_method: 'PIX',
        status: 'Pago',
        notes: 'Marcado como pago na grade anual',
      });
    } else {
      await api.deleteAnnualPayment(studentId, 2026, mNum);
    }

    const students = await api.getStudents();
    const refreshed = students.find((s) => s.id === studentId);
    return {
      student_id: studentId,
      payments_2026: refreshed?.payments_2026 || {},
    };
  },

  // ----------------------------------------------------
  // TURMAS & MAPA DE VAGAS (HIDRO / PILATES)
  // ----------------------------------------------------
  getClasses: async (modality?: string): Promise<GymClass[]> => {
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      let list = [...ds.classes];
      if (modality && modality !== 'all') {
        const mLower = modality.toLowerCase();
        list = list.filter((c) => (c.modality || '').toLowerCase().includes(mLower));
      }
      return list;
    }
    const sb = requireSupabase();
    const { data, error } = await sb.from('classes').select('*').order('start_time');
    if (error) throw new Error(error.message);

    let list = (data || []) as GymClass[];
    if (modality && modality !== 'all') {
      const mLower = modality.toLowerCase();
      list = list.filter((c) => (c.modality || '').toLowerCase().includes(mLower));
    }
    return list;
  },

  enrollInClass: async (classId: string, studentId: string): Promise<{ message: string }> => {
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const cls = ds.classes.find((c) => c.id === classId);
      if (!cls) throw new Error('Turma não encontrada');
      if (cls.students_enrolled.includes(studentId)) {
        return { message: 'Aluno já matriculado nesta turma' };
      }
      if (cls.enrolled_count >= cls.max_capacity) {
        throw new Error('Turma com capacidade máxima atingida');
      }
      cls.students_enrolled.push(studentId);
      cls.enrolled_count = Math.min(cls.max_capacity, cls.enrolled_count + 1);
      persistDevDataset();
      return { message: 'Matrícula na turma efetuada com sucesso' };
    }

    const sb = requireSupabase();
    const { data: cls, error } = await sb
      .from('classes')
      .select('*')
      .eq('id', classId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!cls) throw new Error('Turma não encontrada');

    const enrolled: string[] = Array.isArray(cls.students_enrolled)
      ? [...cls.students_enrolled]
      : [];
    if (enrolled.includes(studentId)) {
      return { message: 'Aluno já matriculado nesta turma' };
    }
    if (Number(cls.enrolled_count || 0) >= Number(cls.max_capacity || 0)) {
      throw new Error('Turma com capacidade máxima atingida');
    }

    enrolled.push(studentId);
    const { error: updErr } = await sb
      .from('classes')
      .update({
        students_enrolled: enrolled,
        enrolled_count: Math.min(Number(cls.max_capacity), Number(cls.enrolled_count || 0) + 1),
        updated_at: new Date().toISOString(),
      })
      .eq('id', classId);

    if (updErr) throw new Error(updErr.message);
    return { message: 'Matrícula na turma efetuada com sucesso' };
  },

  getVacancies: async (): Promise<{
    hidro: HidroVacancyBlock[];
    pilates: PilatesVacancySlot[];
  }> => {
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      return {
        hidro: ds.vagas_hidro.map(mapHidroBlock),
        pilates: ds.vagas_pilates.map(mapPilatesSlot),
      };
    }

    const sb = requireSupabase();
    const [hidroRes, pilatesRes] = await Promise.all([
      sb.from('hidro_vacancy_blocks').select('*').order('sort_order'),
      sb.from('pilates_vacancy_slots').select('*').order('sort_order'),
    ]);

    if (hidroRes.error) throw new Error(hidroRes.error.message);
    if (pilatesRes.error) throw new Error(pilatesRes.error.message);

    return {
      hidro: (hidroRes.data || []).map(mapHidroBlock),
      pilates: (pilatesRes.data || []).map(mapPilatesSlot),
    };
  },

  updateHidroVacancy: async (
    blockId: string,
    data: { slot_number: number; day: string; student_name: string | null }
  ): Promise<HidroVacancyBlock> => {
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const block = ds.vagas_hidro.find((b) => b.id === blockId);
      if (!block) throw new Error('Bloco de hidroginástica não encontrado');
      if (!data.day || !block.days.includes(data.day)) {
        throw new Error('Dia inválido para este bloco');
      }
      const slot = block.slots.find((sl) => sl.slot_number === data.slot_number);
      if (slot) {
        slot.occupants[data.day] = data.student_name ? data.student_name.trim() : null;
      }
      for (const d of block.days) {
        const occ = block.slots.filter((sl) => Boolean(sl.occupants?.[d])).length;
        block.occupied_by_day[d] = occ;
        block.free_by_day[d] = Math.max(0, block.max_slots - occ);
      }
      block.peak_occupied = Math.max(0, ...Object.values(block.occupied_by_day));
      // Sincroniza também o card correspondente em CLASSES
      const linkedClass = ds.classes.find((c) => c.vacancy_ref === block.id);
      if (linkedClass) linkedClass.enrolled_count = block.peak_occupied;
      persistDevDataset();
      return mapHidroBlock(block);
    }

    const sb = requireSupabase();
    const { data: row, error } = await sb
      .from('hidro_vacancy_blocks')
      .select('*')
      .eq('id', blockId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!row) throw new Error('Bloco de hidroginástica não encontrado');

    const block = mapHidroBlock(row);
    if (!data.day || !block.days.includes(data.day)) {
      throw new Error('Dia inválido para este bloco');
    }

    const updatedSlots = block.slots.map((sl) => {
      if (sl.slot_number !== data.slot_number) return sl;
      return {
        ...sl,
        occupants: {
          ...sl.occupants,
          [data.day]: data.student_name ? data.student_name.trim() : null,
        },
      };
    });

    const occupied_by_day: Record<string, number> = {};
    const free_by_day: Record<string, number> = {};
    for (const d of block.days) {
      const occ = updatedSlots.filter((sl) => Boolean(sl.occupants?.[d])).length;
      occupied_by_day[d] = occ;
      free_by_day[d] = Math.max(0, block.max_slots - occ);
    }
    const peak_occupied = Math.max(0, ...Object.values(occupied_by_day));

    const { data: saved, error: updErr } = await sb
      .from('hidro_vacancy_blocks')
      .update({
        slots: updatedSlots,
        occupied_by_day,
        free_by_day,
        peak_occupied,
        updated_at: new Date().toISOString(),
      })
      .eq('id', blockId)
      .select('*')
      .single();

    if (updErr) throw new Error(updErr.message);
    await sb.from('classes').update({ enrolled_count: peak_occupied }).eq('vacancy_ref', blockId);
    return mapHidroBlock(saved);
  },

  updatePilatesVacancy: async (
    slotId: string,
    data: { slot_number: number; student_name: string | null }
  ): Promise<PilatesVacancySlot> => {
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const block = ds.vagas_pilates.find((b) => b.id === slotId);
      if (!block) throw new Error('Horário de Pilates não encontrado');
      const slot = block.slots.find((sl) => sl.slot_number === data.slot_number);
      if (slot) {
        slot.student_name = data.student_name ? data.student_name.trim() : null;
      }
      block.occupied_count = block.slots.filter((sl) => Boolean(sl.student_name)).length;
      block.free_count = Math.max(0, block.max_capacity - block.occupied_count);
      const linkedClass = ds.classes.find((c) => c.vacancy_ref === block.id);
      if (linkedClass) linkedClass.enrolled_count = block.occupied_count;
      persistDevDataset();
      return mapPilatesSlot(block);
    }

    const sb = requireSupabase();
    const { data: row, error } = await sb
      .from('pilates_vacancy_slots')
      .select('*')
      .eq('id', slotId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!row) throw new Error('Horário de Pilates não encontrado');

    const block = mapPilatesSlot(row);
    const updatedSlots = block.slots.map((sl) =>
      sl.slot_number === data.slot_number
        ? { ...sl, student_name: data.student_name ? data.student_name.trim() : null }
        : sl
    );

    const occupied_count = updatedSlots.filter((sl) => Boolean(sl.student_name)).length;
    const free_count = Math.max(0, block.max_capacity - occupied_count);

    const { data: saved, error: updErr } = await sb
      .from('pilates_vacancy_slots')
      .update({
        slots: updatedSlots,
        occupied_count,
        free_count,
        updated_at: new Date().toISOString(),
      })
      .eq('id', slotId)
      .select('*')
      .single();

    if (updErr) throw new Error(updErr.message);
    await sb.from('classes').update({ enrolled_count: occupied_count }).eq('vacancy_ref', slotId);
    return mapPilatesSlot(saved);
  },

  // ----------------------------------------------------
  // ANIVERSARIANTES
  // ----------------------------------------------------
  getBirthdays: async (params?: { month?: number; search?: string }): Promise<BirthdayRecord[]> => {
    let results: BirthdayRecord[];
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      results = [...ds.birthdays];
    } else {
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('birthdays')
        .select('*')
        .order('month', { ascending: true, nullsFirst: false })
        .order('day', { ascending: true, nullsFirst: false });
      if (error) throw new Error(error.message);
      results = (data || []) as BirthdayRecord[];
    }

    if (params?.month !== undefined) {
      if (params.month === 0) results = results.filter((b) => b.month === null);
      else results = results.filter((b) => b.month === params.month);
    }
    const q = params?.search?.trim().toLowerCase();
    if (q) {
      results = results.filter(
        (b) =>
          (b.name || '').toLowerCase().includes(q) ||
          (b.ficha || '').toLowerCase().includes(q) ||
          (b.phone || '').toLowerCase().includes(q)
      );
    }
    return results;
  },

  // ----------------------------------------------------
  // TREINOS & NATAÇÃO
  // ----------------------------------------------------
  getWorkouts: async (studentId?: string): Promise<Workout[]> => {
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      return studentId
        ? ds.workouts.filter((w) => w.student_id === studentId)
        : [...ds.workouts];
    }
    const sb = requireSupabase();
    let query = sb.from('workouts').select('*').order('created_at', { ascending: false });
    if (studentId) query = query.eq('student_id', studentId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data || []) as Workout[];
  },

  createWorkout: async (data: {
    student_id: string;
    instructor_id: string;
    title: string;
    modality: string;
    notes?: string;
    exercises: { series: string; item: string; pace: string }[];
  }): Promise<Workout> => {
    const today = new Date().toISOString().split('T')[0];
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const st = ds.students.find((s) => s.id === data.student_id);
      const prof = ds.profiles.find((p) => p.id === data.instructor_id);
      const created: Workout = {
        id: `w-${Date.now()}`,
        student_id: data.student_id,
        student_name: st?.name || 'Aluno',
        instructor_id: data.instructor_id,
        instructor_name: prof?.name || 'Professor',
        title: data.title,
        modality: data.modality,
        notes: data.notes,
        exercises: data.exercises || [],
        created_at: today,
      };
      ds.workouts.unshift(created);
      persistDevDataset();
      return created;
    }

    const sb = requireSupabase();
    const [stRes, profRes] = await Promise.all([
      sb.from('students').select('name').eq('id', data.student_id).maybeSingle(),
      sb.from('profiles').select('name').eq('id', data.instructor_id).maybeSingle(),
    ]);

    const payload = {
      student_id: data.student_id,
      student_name: stRes.data?.name || 'Aluno',
      instructor_id: data.instructor_id,
      instructor_name: profRes.data?.name || 'Professor',
      title: data.title,
      modality: data.modality,
      notes: data.notes || null,
      exercises: data.exercises || [],
      created_at: today,
    };

    const { data: inserted, error } = await sb
      .from('workouts')
      .insert(payload)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return inserted as Workout;
  },

  // ----------------------------------------------------
  // CHECK-IN / CATRACA
  // ----------------------------------------------------
  getCheckins: async (): Promise<CheckInRecord[]> => {
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      return [...ds.check_ins].sort((a, b) =>
        (b.checked_in_at || '').localeCompare(a.checked_in_at || '')
      );
    }
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('check_ins')
      .select('*')
      .order('checked_in_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data || []) as CheckInRecord[];
  },

  doCheckin: async (cpfOrId: string): Promise<any> => {
    const searchTerm = cpfOrId.trim();
    const lowerTerm = searchTerm.toLowerCase();
    const cleanTerm = cleanDigits(searchTerm);
    const noZeroTerm = lowerTerm.replace(/^0+/, '');

    const students = await api.getStudents();
    // Prioridade 1: match exato por ID (quando selecionado no autocomplete ou seletor de ficha compartilhada)
    let student = students.find((s) => s.id.toLowerCase() === lowerTerm);
    if (!student) {
      student = students.find(
        (s) =>
          (cleanTerm && cleanDigits(s.cpf) === cleanTerm) ||
          s.name.toLowerCase() === lowerTerm ||
          (s.registration_number &&
            (s.registration_number.toLowerCase() === lowerTerm ||
              s.registration_number.toLowerCase().replace(/^0+/, '') === noZeroTerm)) ||
          (s.ficha &&
            (s.ficha.toLowerCase() === lowerTerm ||
              s.ficha.toLowerCase().replace(/^0+/, '') === noZeroTerm))
      );
    }

    if (!student) {
      throw new Error('Aluno não encontrado para a Ficha/CPF/ID informado.');
    }

    if (student.status === 'suspended') {
      throw new Error('Acesso bloqueado: Matrícula com status Trancada.');
    }

    const isOverdue = student.status === 'overdue';
    const payload = {
      student_id: student.id,
      student_name: student.name,
      checked_in_at: new Date().toISOString(),
      status: (isOverdue ? 'warning' : 'authorized') as 'warning' | 'authorized',
      modality: (student.modalities || []).join(', ') || student.modality || '',
    };

    let entry: CheckInRecord;
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      entry = { id: `chk-${Date.now()}`, ...payload };
      ds.check_ins.unshift(entry);
      persistDevDataset();
    } else {
      const sb = requireSupabase();
      const { data: inserted, error } = await sb
        .from('check_ins')
        .insert(payload)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      entry = inserted as CheckInRecord;
    }

    return {
      authorized: true,
      student,
      entry,
      message: isOverdue
        ? 'Entrada Liberada! (Aviso: Mensalidade em aberto)'
        : 'Acesso Liberado! Bem-vindo(a) à Acqua Planet!',
      has_warning: isOverdue,
    };
  },

  // ----------------------------------------------------
  // MÓDULO NFS-E NACIONAL (Gestão / Homologação - Fase 2 ICP-Brasil)
  // ----------------------------------------------------
  getNfseConfig: async (role: string = 'admin'): Promise<NfseCompanyConfig> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo fiscal é restrito exclusivamente aos administradores.'
      );
    }
    const certStatus: CertificateStatus = {
      configured: false,
      status: 'pending_upload',
      message:
        'Emissão real com Certificado ICP-Brasil A1 prevista para a Fase 2. Modo de Homologação e gestão de lotes ativo.',
    };
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      return { ...ds.nfse_config, certificate_status: certStatus };
    }
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('nfse_company_config')
      .select('*')
      .limit(1)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) {
      return {
        cnpj: '12345678000195',
        corporate_name: 'ACQUA PLANET ACADEMIA E CENTRO AQUATICO LTDA - ME',
        trade_name: 'Acqua Planet Academia',
        municipal_inscription: 'ISG-98472-01',
        ibge_city_code: '3304904',
        simple_national_regime: 'optante',
        default_ctribnac: '06.04.01',
        default_service_desc: 'Serviços de atividades físicas, musculação e natação',
        iss_rate: 2.0,
        environment: 'homologation',
        dps_series: '1',
        next_dps_number: 101,
        certificate_status: certStatus,
      };
    }

    return {
      ...(data as NfseCompanyConfig),
      iss_rate: Number(data.iss_rate ?? 2.0),
      next_dps_number: Number(data.next_dps_number ?? 101),
      certificate_status: certStatus,
    };
  },

  updateNfseConfig: async (
    data: Partial<NfseCompanyConfig>,
    role: string = 'admin'
  ): Promise<NfseCompanyConfig> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo fiscal é restrito exclusivamente aos administradores.'
      );
    }
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      ds.nfse_config = { ...ds.nfse_config, ...data };
      persistDevDataset();
      return ds.nfse_config;
    }
    const sb = requireSupabase();
    const { certificate_status: _ignore, ...cleanData } = data;
    const { data: saved, error } = await sb
      .from('nfse_company_config')
      .upsert({ id: 'default', ...cleanData, updated_at: new Date().toISOString() })
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return { ...(saved as NfseCompanyConfig), iss_rate: Number(saved.iss_rate ?? 2.0) };
  },

  getNfseCertificateStatus: async (role: string = 'admin'): Promise<CertificateStatus> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo fiscal é restrito exclusivamente aos administradores.'
      );
    }
    return {
      configured: false,
      status: 'pending_upload',
      message:
        'Emissão real com Certificado ICP-Brasil A1 prevista para a Fase 2. Modo de Homologação ativo (emissão em produção bloqueada com segurança).',
    };
  },

  getEligibleStudents: async (
    competence: string,
    role: string = 'admin'
  ): Promise<EligibleStudent[]> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo fiscal é restrito exclusivamente aos administradores.'
      );
    }
    const [students, config] = await Promise.all([api.getStudents(), api.getNfseConfig(role)]);
    let items: NfseItem[];
    if (isLocalDevPreview) {
      items = (await getDevDataset()).nfse_items;
    } else {
      const sb = requireSupabase();
      const res = await sb.from('nfse_items').select('*');
      items = (res.data || []) as NfseItem[];
    }

    return students
      .filter((s) => s.status !== 'suspended')
      .map((s) => {
        const cpfCheck = isValidCpf(s.cpf || '');
        const existingItem = items.find(
          (it) => it.student_id === s.id && (it.idempotency_key || '').includes(competence)
        );
        const alreadyBilled = Boolean(
          existingItem &&
            ['issued', 'approved', 'processing', 'in_review', 'to_confirm'].includes(
              existingItem.status
            )
        );
        const txId = `tx-${s.id}-${competence}`;
        const idempotencyKey = `${cleanDigits(config.cnpj)}_${txId}_${competence}`;

        return {
          student_id: s.id,
          student_name: s.name,
          student_cpf: s.cpf || '',
          student_cpf_masked: maskCpf(s.cpf || ''),
          is_cpf_valid: cpfCheck.valid,
          cpf_validation_message: cpfCheck.message,
          plan: s.plan || 'Padrão',
          amount: Number(s.monthly_fee || 180),
          competence,
          transaction_id: txId,
          idempotency_key: idempotencyKey,
          status: existingItem ? existingItem.status : alreadyBilled ? 'already_billed' : 'pending',
          existing_batch_id: existingItem?.batch_id ?? null,
          can_issue: cpfCheck.valid && !alreadyBilled && !existingItem,
        };
      });
  },

  getNfseBatches: async (
    competence?: string,
    status?: string,
    role: string = 'admin'
  ): Promise<NfseBatch[]> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo fiscal é restrito exclusivamente aos administradores.'
      );
    }
    if (isLocalDevPreview) {
      let list = [...(await getDevDataset()).nfse_batches];
      if (competence) list = list.filter((b) => b.competence === competence);
      if (status && status !== 'all') list = list.filter((b) => b.status === status);
      return list;
    }
    const sb = requireSupabase();
    let query = sb.from('nfse_batches').select('*').order('created_at', { ascending: false });
    if (competence) query = query.eq('competence', competence);
    if (status && status !== 'all') query = query.eq('status', status);

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data || []).map((b: any) => ({ ...b, total_amount: Number(b.total_amount ?? 0) }));
  },

  getNfseBatchDetails: async (
    batchId: string,
    role: string = 'admin'
  ): Promise<{ batch: NfseBatch; items: NfseItem[] }> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo fiscal é restrito exclusivamente aos administradores.'
      );
    }
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const batch = ds.nfse_batches.find((b) => b.id === batchId);
      if (!batch) throw new Error('Lote não encontrado');
      const items = ds.nfse_items
        .filter((it) => it.batch_id === batchId)
        .map((it) => {
          const check = isValidCpf(it.student_cpf || '');
          return {
            ...it,
            student_cpf_masked: maskCpf(it.student_cpf || ''),
            is_cpf_valid: check.valid,
            cpf_error: check.valid ? null : check.message,
          };
        });
      return { batch, items };
    }

    const sb = requireSupabase();
    const [batchRes, itemsRes] = await Promise.all([
      sb.from('nfse_batches').select('*').eq('id', batchId).single(),
      sb.from('nfse_items').select('*').eq('batch_id', batchId).order('dps_number'),
    ]);

    if (batchRes.error) throw new Error(batchRes.error.message);
    if (itemsRes.error) throw new Error(itemsRes.error.message);

    const items = (itemsRes.data || []).map((it: any) => {
      const check = isValidCpf(it.student_cpf || '');
      return {
        ...it,
        amount: Number(it.amount ?? 0),
        student_cpf_masked: maskCpf(it.student_cpf || ''),
        is_cpf_valid: check.valid,
        cpf_error: check.valid ? null : check.message,
      } as NfseItem;
    });

    return {
      batch: { ...batchRes.data, total_amount: Number(batchRes.data.total_amount ?? 0) } as NfseBatch,
      items,
    };
  },

  createNfseBatch: async (
    data: { competence: string; selected_student_ids: string[]; notes?: string },
    role: string = 'admin'
  ): Promise<{ batch: NfseBatch; items: NfseItem[]; message: string }> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo fiscal é restrito exclusivamente aos administradores.'
      );
    }
    if (!data.selected_student_ids?.length) {
      throw new Error('Selecione ao menos um aluno para compor o lote.');
    }

    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const selected = ds.students.filter((s) => data.selected_student_ids.includes(s.id));
      const cnpjClean = cleanDigits(ds.nfse_config.cnpj);
      let nextDps = Number(ds.nfse_config.next_dps_number || 101);
      const batchId = `batch-${data.competence}-${Date.now().toString().slice(-4)}`;
      const batchNumber = `LOTE-${data.competence.replace('-', '')}-${String(
        ds.nfse_batches.length + 1
      ).padStart(3, '0')}`;
      const totalAmount = selected.reduce((a, s) => a + Number(s.monthly_fee || 180), 0);
      const nowIso = new Date().toISOString();

      const newBatch: NfseBatch = {
        id: batchId,
        batch_number: batchNumber,
        competence: data.competence,
        status: 'in_review',
        total_items: selected.length,
        total_amount: Math.round(totalAmount * 100) / 100,
        notes: data.notes || `Lote de emissão para competência ${data.competence}`,
        created_at: nowIso,
      };
      const newItems: NfseItem[] = selected.map((st) => {
        const dpsNum = nextDps++;
        const txId = `tx-${st.id}-${data.competence}`;
        return {
          id: `item-${Date.now()}-${dpsNum}`,
          batch_id: batchId,
          transaction_id: txId,
          student_id: st.id,
          idempotency_key: `${cnpjClean}_${txId}_${data.competence}`,
          student_name: st.name,
          student_cpf: cleanDigits(st.cpf || ''),
          amount: Number(st.monthly_fee || 180),
          ctribnac: ds.nfse_config.default_ctribnac || '06.04.01',
          service_description: `Prestação de serviços de atividades físicas e natação - Competência ${data.competence} - Aluno: ${st.name}`,
          dps_series: ds.nfse_config.dps_series || '1',
          dps_number: dpsNum,
          dps_id: `DPS${ds.nfse_config.ibge_city_code}1${cnpjClean}00001${String(dpsNum).padStart(15, '0')}`,
          status: 'in_review',
          created_at: nowIso,
        };
      });
      ds.nfse_config.next_dps_number = nextDps;
      ds.nfse_batches.unshift(newBatch);
      ds.nfse_items.unshift(...newItems);
      persistDevDataset();
      return {
        batch: newBatch,
        items: newItems,
        message: `Lote ${batchNumber} criado com ${newItems.length} itens para revisão.`,
      };
    }

    const sb = requireSupabase();
    const [config, studentsRes, batchesRes] = await Promise.all([
      api.getNfseConfig(role),
      sb.from('students').select('*').in('id', data.selected_student_ids),
      sb.from('nfse_batches').select('id'),
    ]);

    if (studentsRes.error) throw new Error(studentsRes.error.message);
    const students = (studentsRes.data || []).map(mapStudent);

    const cnpjClean = cleanDigits(config.cnpj);
    let nextDps = Number(config.next_dps_number || 101);
    const batchNumber = `LOTE-${data.competence.replace('-', '')}-${String(
      (batchesRes.data?.length || 0) + 1
    ).padStart(3, '0')}`;

    const totalAmount = students.reduce((acc, s) => acc + Number(s.monthly_fee || 180), 0);

    const { data: batch, error: bErr } = await sb
      .from('nfse_batches')
      .insert({
        batch_number: batchNumber,
        competence: data.competence,
        status: 'in_review',
        total_items: students.length,
        total_amount: Math.round(totalAmount * 100) / 100,
        notes: data.notes || `Lote de emissão para competência ${data.competence}`,
      })
      .select('*')
      .single();

    if (bErr) throw new Error(bErr.message);

    const itemsPayload = students.map((st) => {
      const dpsNumber = nextDps++;
      const txId = `tx-${st.id}-${data.competence}`;
      const dpsId = `DPS${config.ibge_city_code}1${cnpjClean}00001${String(dpsNumber).padStart(15, '0')}`;
      return {
        batch_id: batch.id,
        transaction_id: txId,
        student_id: st.id,
        idempotency_key: `${cnpjClean}_${txId}_${data.competence}`,
        student_name: st.name,
        student_cpf: cleanDigits(st.cpf || ''),
        amount: Number(st.monthly_fee || 180),
        ctribnac: config.default_ctribnac || '06.04.01',
        service_description: `Prestação de serviços de atividades físicas e natação - Competência ${data.competence} - Aluno: ${st.name}`,
        dps_series: config.dps_series || '1',
        dps_number: dpsNumber,
        dps_id: dpsId,
        status: 'in_review',
      };
    });

    const { data: insertedItems, error: itErr } = await sb
      .from('nfse_items')
      .insert(itemsPayload)
      .select('*');

    if (itErr) throw new Error(itErr.message);

    await sb
      .from('nfse_company_config')
      .update({ next_dps_number: nextDps })
      .eq('id', config.id || 'default');

    return {
      batch: { ...batch, total_amount: Number(batch.total_amount ?? 0) } as NfseBatch,
      items: (insertedItems || []) as NfseItem[],
      message: `Lote ${batchNumber} criado com ${itemsPayload.length} itens para revisão.`,
    };
  },

  updateNfseItem: async (
    itemId: string,
    data: Partial<NfseItem>,
    role: string = 'admin'
  ): Promise<NfseItem> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo fiscal é restrito exclusivamente aos administradores.'
      );
    }
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const it = ds.nfse_items.find((x) => x.id === itemId);
      if (!it) throw new Error('Item não encontrado');
      Object.assign(it, data, {
        student_cpf: data.student_cpf ? cleanDigits(data.student_cpf) : it.student_cpf,
        updated_at: new Date().toISOString(),
      });
      persistDevDataset();
      return it;
    }
    const sb = requireSupabase();
    const { data: updated, error } = await sb
      .from('nfse_items')
      .update({
        student_name: data.student_name,
        student_cpf: data.student_cpf ? cleanDigits(data.student_cpf) : undefined,
        amount: data.amount !== undefined ? Number(data.amount) : undefined,
        service_description: data.service_description,
        updated_at: new Date().toISOString(),
      })
      .eq('id', itemId)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return updated as NfseItem;
  },

  approveNfseBatch: async (
    batchId: string,
    approverName: string,
    notes?: string,
    role: string = 'admin'
  ): Promise<{ batch: NfseBatch; message: string }> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo fiscal é restrito exclusivamente aos administradores.'
      );
    }
    const nowIso = new Date().toISOString();
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const batch = ds.nfse_batches.find((b) => b.id === batchId);
      if (!batch) throw new Error('Lote não encontrado');
      const items = ds.nfse_items.filter((it) => it.batch_id === batchId);
      for (const it of items) {
        const check = isValidCpf(it.student_cpf || '');
        if (!check.valid) {
          throw new Error(
            `Aprovação bloqueada: O aluno '${it.student_name}' possui pendência no CPF (${check.message}).`
          );
        }
      }
      items.forEach((it) => {
        it.status = 'approved';
      });
      batch.status = 'approved';
      batch.approved_by = approverName;
      batch.approved_at = nowIso;
      if (notes) batch.notes = notes;
      persistDevDataset();
      return { batch, message: `Lote ${batch.batch_number} aprovado por ${approverName}.` };
    }

    const sb = requireSupabase();
    const { data: items } = await sb.from('nfse_items').select('*').eq('batch_id', batchId);
    for (const it of items || []) {
      const check = isValidCpf(it.student_cpf || '');
      if (!check.valid) {
        throw new Error(
          `Aprovação bloqueada: O aluno '${it.student_name}' possui pendência no CPF (${check.message}).`
        );
      }
    }

    await sb
      .from('nfse_items')
      .update({ status: 'approved', updated_at: nowIso })
      .eq('batch_id', batchId);

    const { data: batch, error } = await sb
      .from('nfse_batches')
      .update({
        status: 'approved',
        approved_by: approverName,
        approved_at: nowIso,
        notes: notes || undefined,
        updated_at: nowIso,
      })
      .eq('id', batchId)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return {
      batch: { ...batch, total_amount: Number(batch.total_amount ?? 0) } as NfseBatch,
      message: `Lote ${batch.batch_number} aprovado por ${approverName}.`,
    };
  },

  transmitNfseBatch: async (
    batchId: string,
    role: string = 'admin'
  ): Promise<{ batch: NfseBatch; summary: any; message: string }> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo fiscal é restrito exclusivamente aos administradores.'
      );
    }
    if (!isLocalDevPreview) {
      return callNfseBackend<{ batch: NfseBatch; summary: any; message: string }>(
        `batches/${encodeURIComponent(batchId)}/transmit`
      );
    }
    const config = await api.getNfseConfig(role);
    if (config.environment === 'production') {
      throw new Error(
        'Transmissão real em produção bloqueada: o módulo de assinatura ICP-Brasil A1 será conectado na Fase 2.'
      );
    }

    const nowIso = new Date().toISOString();
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const batch = ds.nfse_batches.find((b) => b.id === batchId);
      if (!batch) throw new Error('Lote não encontrado');
      const items = ds.nfse_items.filter((it) => it.batch_id === batchId);
      items.forEach((it) => {
        it.status = 'issued';
        it.nfse_number = `HOM-${it.dps_number}`;
        it.nfse_key = `3304904${cleanDigits(config.cnpj)}00001${String(it.dps_number).padStart(
          15,
          '0'
        )}00001`.slice(0, 50);
        it.verification_code = `HOM-${it.dps_number}`;
        it.transmitted_at = nowIso;
      });
      batch.status = 'completed';
      persistDevDataset();
      return {
        batch,
        summary: { total: items.length, issued: items.length, rejected: 0, to_confirm: 0 },
        message: 'Lote simulado com sucesso em Modo Homologação.',
      };
    }

    const sb = requireSupabase();
    const { data: items } = await sb.from('nfse_items').select('*').eq('batch_id', batchId);

    for (const it of items || []) {
      const nfseNumber = `HOM-${it.dps_number}`;
      const nfseKey = `3304904${cleanDigits(config.cnpj)}00001${String(it.dps_number).padStart(
        15,
        '0'
      )}00001`.slice(0, 50);
      await sb
        .from('nfse_items')
        .update({
          status: 'issued',
          nfse_number: nfseNumber,
          nfse_key: nfseKey,
          verification_code: `HOM-${it.dps_number}`,
          transmitted_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', it.id);
    }

    const { data: batch, error } = await sb
      .from('nfse_batches')
      .update({ status: 'completed', updated_at: nowIso })
      .eq('id', batchId)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return {
      batch: { ...batch, total_amount: Number(batch.total_amount ?? 0) } as NfseBatch,
      summary: { total: items?.length || 0, issued: items?.length || 0, rejected: 0, to_confirm: 0 },
      message:
        'Lote simulado com sucesso em Modo Homologação (emissão fiscal oficial entra na Fase 2 com certificado A1).',
    };
  },

  reconcileNfseItem: async (
    itemId: string,
    role: string = 'admin'
  ): Promise<{ item: NfseItem; message: string }> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo fiscal é restrito exclusivamente aos administradores.'
      );
    }
    if (!isLocalDevPreview) {
      return callNfseBackend<{ item: NfseItem; message: string }>(
        `items/${encodeURIComponent(itemId)}/reconcile`
      );
    }
    if (isLocalDevPreview) {
      const ds = await getDevDataset();
      const it = ds.nfse_items.find((x) => x.id === itemId);
      if (!it) throw new Error('Item não encontrado');
      return {
        item: it,
        message: 'Consulta de reconciliação oficial será ativada na Fase 2 com certificado A1.',
      };
    }
    const sb = requireSupabase();
    const { data: item, error } = await sb
      .from('nfse_items')
      .select('*')
      .eq('id', itemId)
      .single();
    if (error) throw new Error(error.message);
    return {
      item: item as NfseItem,
      message: 'Consulta de reconciliação oficial será ativada na Fase 2 com certificado A1.',
    };
  },

  getCorvoInvoiceDownloadUrl: async (
    itemId: string,
    format: 'pdf' | 'xml',
    role: string = 'admin'
  ): Promise<{ url: string; expires_at?: string; format: string }> => {
    if (role !== 'admin') {
      throw new Error('Acesso negado: a consulta de documentos fiscais é exclusiva de administradores.');
    }
    if (isLocalDevPreview) {
      throw new Error('Documentos do Corvo não estão disponíveis no modo de pré-visualização local.');
    }
    return callNfseBackend<{ url: string; expires_at?: string; format: string }>(
      `items/${encodeURIComponent(itemId)}/download-url?format=${format}`
    );
  },

  getNfseItemXml: async (
    itemId: string,
    role: string = 'admin'
  ): Promise<{ item_id: string; dps_id: string; xml_content: string }> => {
    if (role !== 'admin') {
      throw new Error(
        'Acesso negado: O módulo fiscal é restrito exclusivamente aos administradores.'
      );
    }
    const config = await api.getNfseConfig(role);
    let it: NfseItem | undefined;
    if (isLocalDevPreview) {
      it = (await getDevDataset()).nfse_items.find((x) => x.id === itemId);
    } else {
      const sb = requireSupabase();
      const res = await sb.from('nfse_items').select('*').eq('id', itemId).single();
      if (res.error) throw new Error(res.error.message);
      it = res.data as NfseItem;
    }
    if (!it) throw new Error('Item não encontrado');

    const xml =
      it.xml_dps ||
      `<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.00"><infDPS Id="${it.dps_id}"><tpAmb>2</tpAmb><prest><CNPJ>${cleanDigits(
        config.cnpj
      )}</CNPJ></prest><toma><CPF>${cleanDigits(it.student_cpf)}</CPF><xNome>${
        it.student_name
      }</xNome></toma><serv><cServ><cTribNac>${it.ctribnac}</cTribNac><xDescServ>${
        it.service_description
      }</xDescServ></cServ></serv><valores><vServPrest><vServ>${Number(
        it.amount
      ).toFixed(2)}</vServ></vServPrest></valores></infDPS></DPS>`;

    return { item_id: itemId, dps_id: it.dps_id, xml_content: xml };
  },
};
