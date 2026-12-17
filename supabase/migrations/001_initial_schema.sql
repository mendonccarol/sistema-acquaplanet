-- =============================================================================
-- Sistema Academia Acqua Planet - Schema Completo para Supabase (PostgreSQL)
-- Arquitetura: 100% Supabase (DB + Auth + RLS) + Cloudflare Pages
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. PERFIS DE USUÁRIOS (vinculado ao auth.users do Supabase Auth)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin' CHECK (role = 'admin'),
    specialty TEXT DEFAULT 'Equipe Acqua Planet',
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Funções auxiliares de segurança (SECURITY DEFINER evita recursão em RLS)
CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'admin'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'admin'
    );
$$;

-- Trigger: ao criar um usuário no Supabase Auth, cria automaticamente o perfil.
-- Toda conta permitida no sistema recebe o perfil de administrador.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, name, email, role, specialty, avatar_url)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
        NEW.email,
        'admin',
        COALESCE(NEW.raw_user_meta_data->>'specialty', 'Administração & Financeiro'),
        NEW.raw_user_meta_data->>'avatar_url'
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        updated_at = NOW();

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. ALUNOS & MATRÍCULAS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.students (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    registration_number TEXT,
    ficha TEXT,
    name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    cpf TEXT NOT NULL DEFAULT '',
    address TEXT,
    birth_date TEXT,
    birth_day INT,
    birth_month INT,
    birth_year INT,
    schedule_time TEXT,
    schedule_days TEXT,
    modality TEXT,
    modalities TEXT[] NOT NULL DEFAULT '{}',
    plan TEXT NOT NULL DEFAULT 'Plano Acqua',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'overdue', 'suspended')),
    month_status TEXT,
    monthly_fee NUMERIC(10, 2) NOT NULL DEFAULT 180.00,
    due_day INT NOT NULL DEFAULT 10,
    due_day_missing BOOLEAN NOT NULL DEFAULT FALSE,
    emergency_contact TEXT,
    medical_notes TEXT,
    medical_certificate TEXT,
    notes TEXT,
    needs_review BOOLEAN NOT NULL DEFAULT FALSE,
    pending_fields TEXT[] NOT NULL DEFAULT '{}',
    payments_2026 JSONB NOT NULL DEFAULT '{}'::jsonb,
    enrolled_at TEXT NOT NULL DEFAULT TO_CHAR(NOW(), 'YYYY-MM-DD'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_students_name ON public.students (name);
CREATE INDEX IF NOT EXISTS idx_students_ficha ON public.students (ficha);
CREATE INDEX IF NOT EXISTS idx_students_status ON public.students (status);

-- -----------------------------------------------------------------------------
-- 3. CONTROLE DE PAGAMENTOS ANUAIS / COLUNAS K..W (substitui o SQLite local)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.annual_payments (
    id BIGSERIAL PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    student_name TEXT,
    ficha TEXT,
    month_ref INT NOT NULL CHECK (month_ref BETWEEN 1 AND 12),
    year_ref INT NOT NULL,
    payment_date TEXT,
    amount_paid NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    payment_method TEXT NOT NULL DEFAULT 'PIX',
    status TEXT NOT NULL DEFAULT 'Pago',
    notes TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_id, year_ref, month_ref)
);

CREATE INDEX IF NOT EXISTS idx_annual_payments_year ON public.annual_payments (year_ref, month_ref);
CREATE INDEX IF NOT EXISTS idx_annual_payments_student ON public.annual_payments (student_id);

-- -----------------------------------------------------------------------------
-- 4. TURMAS & GRADE DE HORÁRIOS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.classes (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    title TEXT NOT NULL,
    modality TEXT NOT NULL,
    instructor_id TEXT DEFAULT '',
    instructor_name TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL,
    days_of_week TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    max_capacity INT NOT NULL DEFAULT 15,
    enrolled_count INT NOT NULL DEFAULT 0,
    students_enrolled TEXT[] NOT NULL DEFAULT '{}',
    sheet_occupants TEXT[] NOT NULL DEFAULT '{}',
    vacancy_ref TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 5. MAPA DE VAGAS - HIDROGINÁSTICA E PILATES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hidro_vacancy_blocks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    raw_title TEXT NOT NULL,
    time TEXT NOT NULL,
    pool TEXT NOT NULL,
    group_name TEXT NOT NULL,
    days TEXT[] NOT NULL DEFAULT '{}',
    max_slots INT NOT NULL DEFAULT 10,
    occupied_by_day JSONB NOT NULL DEFAULT '{}'::jsonb,
    free_by_day JSONB NOT NULL DEFAULT '{}'::jsonb,
    peak_occupied INT NOT NULL DEFAULT 0,
    note TEXT,
    slots JSONB NOT NULL DEFAULT '[]'::jsonb,
    sort_order INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pilates_vacancy_slots (
    id TEXT PRIMARY KEY,
    modality TEXT NOT NULL,
    time TEXT NOT NULL,
    days TEXT NOT NULL,
    max_capacity INT NOT NULL DEFAULT 4,
    occupied_count INT NOT NULL DEFAULT 0,
    free_count INT NOT NULL DEFAULT 4,
    slots JSONB NOT NULL DEFAULT '[]'::jsonb,
    sort_order INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 6. ANIVERSARIANTES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.birthdays (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT NOT NULL,
    birth_date TEXT,
    display_date TEXT NOT NULL DEFAULT '',
    day INT,
    month INT,
    year INT,
    student_id TEXT REFERENCES public.students(id) ON DELETE SET NULL,
    ficha TEXT,
    phone TEXT,
    modality TEXT
);

CREATE INDEX IF NOT EXISTS idx_birthdays_month ON public.birthdays (month, day);

-- -----------------------------------------------------------------------------
-- 7. TRANSAÇÕES FINANCEIRAS (restrito a Administradores)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.financial_transactions (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    description TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
    category TEXT NOT NULL,
    amount NUMERIC(10, 2) NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('paid', 'pending', 'overdue', 'cancelled')),
    due_date TEXT NOT NULL,
    paid_at TIMESTAMPTZ,
    student_id TEXT REFERENCES public.students(id) ON DELETE SET NULL,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_financial_tx_type_status ON public.financial_transactions (type, status);

-- -----------------------------------------------------------------------------
-- 8. FICHAS DE TREINO & NATAÇÃO
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workouts (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    student_name TEXT NOT NULL,
    instructor_id TEXT NOT NULL,
    instructor_name TEXT NOT NULL,
    title TEXT NOT NULL,
    modality TEXT NOT NULL,
    notes TEXT,
    exercises JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TEXT NOT NULL DEFAULT TO_CHAR(NOW(), 'YYYY-MM-DD')
);

-- -----------------------------------------------------------------------------
-- 9. CHECK-IN / TERMINAL CATRACA
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.check_ins (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    student_name TEXT NOT NULL,
    checked_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status TEXT NOT NULL CHECK (status IN ('authorized', 'warning')),
    modality TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_check_ins_time ON public.check_ins (checked_in_at DESC);

-- -----------------------------------------------------------------------------
-- 10. MÓDULO NFS-E NACIONAL (preparado para Fase 2 - restrito a Administradores)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.nfse_company_config (
    id TEXT PRIMARY KEY DEFAULT 'default',
    cnpj TEXT NOT NULL UNIQUE,
    corporate_name TEXT NOT NULL,
    trade_name TEXT NOT NULL,
    municipal_inscription TEXT,
    ibge_city_code TEXT NOT NULL DEFAULT '3304904',
    simple_national_regime TEXT NOT NULL DEFAULT 'optante' CHECK (simple_national_regime IN ('optante', 'nao_optante', 'mei')),
    special_tax_regime TEXT NOT NULL DEFAULT 'nenhum',
    default_ctribnac TEXT NOT NULL DEFAULT '06.04.01',
    default_service_desc TEXT NOT NULL DEFAULT 'Prestação de serviços de atividades físicas, musculação e natação',
    iss_rate NUMERIC(5, 2) NOT NULL DEFAULT 2.00,
    iss_retention_type TEXT NOT NULL DEFAULT 'nao_retido',
    environment TEXT NOT NULL DEFAULT 'homologation' CHECK (environment IN ('homologation', 'production')),
    dps_series TEXT NOT NULL DEFAULT '1',
    next_dps_number INT NOT NULL DEFAULT 101,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.nfse_batches (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    batch_number TEXT NOT NULL UNIQUE,
    competence TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_review', 'approved', 'processing', 'completed', 'error')),
    total_items INT NOT NULL DEFAULT 0,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    created_by TEXT,
    approved_by TEXT,
    approved_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.nfse_items (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    batch_id TEXT NOT NULL REFERENCES public.nfse_batches(id) ON DELETE CASCADE,
    transaction_id TEXT,
    student_id TEXT REFERENCES public.students(id) ON DELETE SET NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    student_name TEXT NOT NULL,
    student_cpf TEXT NOT NULL DEFAULT '',
    amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    ctribnac TEXT NOT NULL DEFAULT '06.04.01',
    service_description TEXT NOT NULL,
    dps_series TEXT NOT NULL DEFAULT '1',
    dps_number INT NOT NULL,
    dps_id TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'in_review' CHECK (
        status IN ('draft', 'in_review', 'approved', 'processing', 'issued', 'rejected', 'to_confirm', 'cancelled')
    ),
    nfse_number TEXT,
    nfse_key TEXT,
    corvo_invoice_id TEXT,
    corvo_status TEXT,
    verification_code TEXT,
    xml_dps TEXT,
    xml_nfse TEXT,
    api_response JSONB,
    error_message TEXT,
    transmitted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) - ZERO ACESSO ANÔNIMO
-- =============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.annual_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hidro_vacancy_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pilates_vacancy_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.birthdays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.check_ins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nfse_company_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nfse_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nfse_items ENABLE ROW LEVEL SECURITY;

-- PROFILES: equipe autenticada lê todos os perfis; usuário atualiza próprio nome/especialidade; admin gerencia tudo
DROP POLICY IF EXISTS "profiles_select_staff" ON public.profiles;
CREATE POLICY "profiles_select_staff" ON public.profiles
    FOR SELECT TO authenticated USING (public.is_staff() OR id = auth.uid());

DROP POLICY IF EXISTS "profiles_update_admin" ON public.profiles;
CREATE POLICY "profiles_update_admin" ON public.profiles
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- OPERACIONAL: somente administradores autenticados
DROP POLICY IF EXISTS "students_staff_all" ON public.students;
CREATE POLICY "students_staff_all" ON public.students
    FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "annual_payments_staff_all" ON public.annual_payments;
CREATE POLICY "annual_payments_staff_all" ON public.annual_payments
    FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "classes_staff_all" ON public.classes;
CREATE POLICY "classes_staff_all" ON public.classes
    FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "hidro_vacancies_staff_all" ON public.hidro_vacancy_blocks;
CREATE POLICY "hidro_vacancies_staff_all" ON public.hidro_vacancy_blocks
    FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "pilates_vacancies_staff_all" ON public.pilates_vacancy_slots;
CREATE POLICY "pilates_vacancies_staff_all" ON public.pilates_vacancy_slots
    FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "birthdays_staff_all" ON public.birthdays;
CREATE POLICY "birthdays_staff_all" ON public.birthdays
    FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "workouts_staff_all" ON public.workouts;
CREATE POLICY "workouts_staff_all" ON public.workouts
    FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "check_ins_staff_all" ON public.check_ins;
CREATE POLICY "check_ins_staff_all" ON public.check_ins
    FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

-- FINANCEIRO & FISCAL: estritamente administradores
DROP POLICY IF EXISTS "financial_tx_admin_only" ON public.financial_transactions;
CREATE POLICY "financial_tx_admin_only" ON public.financial_transactions
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "nfse_config_admin_only" ON public.nfse_company_config;
CREATE POLICY "nfse_config_admin_only" ON public.nfse_company_config
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "nfse_batches_admin_only" ON public.nfse_batches;
CREATE POLICY "nfse_batches_admin_only" ON public.nfse_batches
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "nfse_items_admin_only" ON public.nfse_items;
CREATE POLICY "nfse_items_admin_only" ON public.nfse_items
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Configuração fiscal inicial (homologação)
INSERT INTO public.nfse_company_config (
    id, cnpj, corporate_name, trade_name, municipal_inscription,
    ibge_city_code, simple_national_regime, default_ctribnac,
    default_service_desc, iss_rate, environment, dps_series, next_dps_number
) VALUES (
    'default',
    '12345678000195',
    'ACQUA PLANET ACADEMIA E CENTRO AQUATICO LTDA - ME',
    'Acqua Planet Academia',
    'ISG-98472-01',
    '3304904',
    'optante',
    '06.04.01',
    'Serviços de atividades físicas, musculação, condicionamento físico e natação - Simples Nacional',
    2.00,
    'homologation',
    '1',
    101
) ON CONFLICT (id) DO NOTHING;
