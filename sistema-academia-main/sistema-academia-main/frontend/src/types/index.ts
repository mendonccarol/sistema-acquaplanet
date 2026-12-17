export type UserRole = 'admin';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  specialty?: string;
  avatar_url?: string;
}

export type StudentStatus = 'active' | 'overdue' | 'suspended';

export interface Student {
  id: string;
  registration_number?: string;
  ficha?: string;
  name: string;
  email: string;
  phone: string;
  cpf: string;
  address?: string | null;
  birth_date?: string | null;
  birth_day?: number | null;
  birth_month?: number | null;
  birth_year?: number | null;
  schedule_time?: string;
  schedule_days?: string;
  modality?: string;
  plan: string;
  modalities: string[];
  status: StudentStatus;
  month_status?: string;
  monthly_fee: number;
  due_day: number;
  due_day_missing?: boolean;
  emergency_contact?: string | null;
  medical_notes?: string;
  medical_certificate?: string | null;
  notes?: string | null;
  needs_review?: boolean;
  pending_fields?: string[];
  payments_2026?: Record<string, string | null>;
  enrolled_at?: string;
}

export interface GymClass {
  id: string;
  title: string;
  modality: string;
  instructor_id: string;
  instructor_name: string;
  location: string;
  days_of_week: string;
  start_time: string;
  end_time: string;
  max_capacity: number;
  enrolled_count: number;
  students_enrolled: string[];
  students_details?: Student[];
  sheet_occupants?: string[];
  vacancy_ref?: string;
}

export interface HidroVacancySlot {
  slot_number: number;
  occupants: Record<string, string | null>;
}

export interface HidroVacancyBlock {
  id: string;
  title: string;
  raw_title: string;
  time: string;
  pool: string;
  group: string;
  days: string[];
  max_slots: number;
  occupied_by_day: Record<string, number>;
  free_by_day: Record<string, number>;
  peak_occupied: number;
  note?: string | null;
  slots: HidroVacancySlot[];
}

export interface PilatesVacancySlot {
  id: string;
  modality: string;
  time: string;
  days: string;
  max_capacity: number;
  occupied_count: number;
  free_count: number;
  slots: { slot_number: number; student_name: string | null }[];
}

export interface BirthdayRecord {
  id: string;
  name: string;
  birth_date: string | null;
  display_date: string;
  day: number | null;
  month: number | null;
  year: number | null;
  student_id: string | null;
  ficha: string | null;
  phone: string | null;
  modality: string | null;
}

export interface FinancialTransaction {
  id: string;
  description: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  status: 'paid' | 'pending' | 'overdue';
  due_date: string;
  paid_at?: string | null;
  student_id?: string | null;
}

export interface FinancialSummary {
  total_received: number;
  total_overdue: number;
  total_pending: number;
  total_expenses: number;
  balance: number;
  expense_breakdown: { category: string; amount: number }[];
}

export interface AnnualPaymentRecord {
  id?: number;
  student_id: string;
  student_name?: string;
  ficha?: string;
  month_ref: number;
  month_label: string;
  year_ref: number;
  payment_date?: string | null;
  amount_paid: number;
  payment_method: string;
  status: 'Pago' | 'Pendente' | 'Trancado' | string;
  notes?: string | null;
  updated_at?: string;
}

export interface KwColumn {
  key: string;
  label: string;
  year_ref: number;
  month_ref: number;
}

export interface KwPaymentsResponse {
  columns: KwColumn[];
  payments: AnnualPaymentRecord[];
}

export interface AnnualPaymentsResponse {
  year: number;
  available_years: number[];
  payments: AnnualPaymentRecord[];
  summary: {
    total_paid: number;
    total_pending: number;
    count_paid: number;
    count_pending: number;
    count_locked?: number;
  };
}

export interface ExerciseItem {
  series: string;
  item: string;
  pace: string;
}

export interface Workout {
  id: string;
  student_id: string;
  student_name: string;
  instructor_id: string;
  instructor_name: string;
  title: string;
  modality: string;
  notes?: string;
  exercises: ExerciseItem[];
  created_at: string;
}

export interface CheckInRecord {
  id: string;
  student_id: string;
  student_name: string;
  checked_in_at: string;
  status: 'authorized' | 'warning';
  modality: string;
}

export interface DashboardMetrics {
  total_students: number;
  unique_students: number;
  multi_modality_students: number;
  active_students: number;
  overdue_students: number;
  suspended_students: number;
  hidro_count: number;
  pilates_count: number;
  classes_count: number;
  checkins_today: number;
  occupancy_rate: number;
  total_occupied_slots: number;
  total_capacity_slots: number;
  empty_slots: number;
  hidro_free_slots: number;
  pilates_free_slots: number;
  min_monthly_fee: number;
  potential_monthly_revenue: number;
  payments_paid_count: number;
  payments_pending_count: number;
  is_admin: boolean;
  financial?: {
    monthly_income: number;
    pending_income: number;
    monthly_expenses: number;
    net_balance: number;
    payments_received_total: number;
  } | null;
}


// ----------------------------------------------------
// TIPOS DO MÓDULO DE NOTAS FISCAIS (NFS-E NACIONAL)
// ----------------------------------------------------

export type NfseItemStatus =
  | 'draft'
  | 'in_review'
  | 'approved'
  | 'processing'
  | 'issued'
  | 'rejected'
  | 'to_confirm'
  | 'cancelled';

export type NfseBatchStatus =
  | 'draft'
  | 'in_review'
  | 'approved'
  | 'processing'
  | 'completed'
  | 'error';

export interface CertificateStatus {
  configured: boolean;
  status: 'ready' | 'pending_upload' | 'error';
  message: string;
  path_sanitized?: string;
}

export interface NfseCompanyConfig {
  id?: string;
  cnpj: string;
  corporate_name: string;
  trade_name: string;
  municipal_inscription?: string;
  ibge_city_code: string;
  simple_national_regime: 'optante' | 'nao_optante' | 'mei';
  special_tax_regime?: string;
  default_ctribnac: string;
  default_service_desc: string;
  iss_rate: number;
  iss_retention_type?: string;
  environment: 'homologation' | 'production';
  dps_series: string;
  next_dps_number: number;
  certificate_status?: CertificateStatus;
}

export interface NfseBatch {
  id: string;
  batch_number: string;
  competence: string;
  status: NfseBatchStatus;
  total_items: number;
  total_amount: number;
  created_by?: string;
  approved_by?: string | null;
  approved_at?: string | null;
  notes?: string;
  created_at: string;
}

export interface NfseItem {
  id: string;
  batch_id: string;
  transaction_id?: string;
  student_id?: string;
  idempotency_key: string;
  student_name: string;
  student_cpf: string;
  student_cpf_masked?: string;
  is_cpf_valid?: boolean;
  cpf_error?: string | null;
  amount: number;
  ctribnac: string;
  service_description: string;
  dps_series: string;
  dps_number: number;
  dps_id: string;
  status: NfseItemStatus;
  nfse_number?: string | null;
  nfse_key?: string | null;
  corvo_invoice_id?: string | null;
  corvo_status?: string | null;
  verification_code?: string | null;
  xml_dps?: string | null;
  error_message?: string | null;
  transmitted_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface EligibleStudent {
  student_id: string;
  student_name: string;
  student_cpf: string;
  student_cpf_masked: string;
  is_cpf_valid: boolean;
  cpf_validation_message: string;
  plan: string;
  amount: number;
  competence: string;
  transaction_id: string;
  idempotency_key: string;
  status: string;
  existing_batch_id?: string | null;
  can_issue: boolean;
}
