-- ========================================================
-- Migration 002: Schema do Módulo de NFS-e Nacional
-- Sistema Academia Acqua Planet - São Gonçalo / RJ
-- ========================================================

-- 1. TABELA DE CONFIGURAÇÃO FISCAL DO PRESTADOR
CREATE TABLE IF NOT EXISTS nfse_company_config (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    cnpj VARCHAR(14) NOT NULL UNIQUE,
    corporate_name VARCHAR(255) NOT NULL,
    trade_name VARCHAR(255) NOT NULL,
    municipal_inscription VARCHAR(50),
    ibge_city_code VARCHAR(7) NOT NULL DEFAULT '3304904', -- São Gonçalo / RJ
    simple_national_regime VARCHAR(10) NOT NULL DEFAULT 'optante' CHECK (simple_national_regime IN ('optante', 'nao_optante', 'mei')),
    special_tax_regime VARCHAR(10) NOT NULL DEFAULT 'nenhum',
    default_ctribnac VARCHAR(10) NOT NULL DEFAULT '06.04.01', -- Atividades físicas / Ginástica / Natação
    default_service_desc TEXT NOT NULL DEFAULT 'Prestação de serviços de atividades físicas, musculação e natação infantil/adulto',
    iss_rate NUMERIC(5, 2) NOT NULL DEFAULT 2.00,
    iss_retention_type VARCHAR(20) NOT NULL DEFAULT 'nao_retido' CHECK (iss_retention_type IN ('nao_retido', 'retido_tomador')),
    environment VARCHAR(20) NOT NULL DEFAULT 'homologation' CHECK (environment IN ('homologation', 'production')),
    dps_series VARCHAR(5) NOT NULL DEFAULT '1',
    next_dps_number INT NOT NULL DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. TABELA DE LOTES DE EMISSÃO (BATCHES)
CREATE TABLE IF NOT EXISTS nfse_batches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    batch_number VARCHAR(50) NOT NULL UNIQUE,
    competence VARCHAR(7) NOT NULL, -- Ex: '2026-10'
    status VARCHAR(30) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_review', 'approved', 'processing', 'completed', 'error')),
    total_items INT NOT NULL DEFAULT 0,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    approved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    approved_at TIMESTAMP WITH TIME ZONE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. TABELA DE ITENS DO LOTE (DPS / NFS-E INDIVIDUAL)
CREATE TABLE IF NOT EXISTS nfse_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    batch_id UUID NOT NULL REFERENCES nfse_batches(id) ON DELETE CASCADE,
    transaction_id UUID REFERENCES financial_transactions(id) ON DELETE SET NULL,
    student_id UUID REFERENCES students(id) ON DELETE SET NULL,
    
    -- Idempotência estrita: impede duas notas fiscais para a mesma obrigação/transação financeira
    idempotency_key VARCHAR(120) NOT NULL UNIQUE,
    
    -- Snapshot imutável dos dados cadastrais e fiscais no momento da aprovação
    student_name VARCHAR(255) NOT NULL,
    student_cpf VARCHAR(14) NOT NULL,
    amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    ctribnac VARCHAR(10) NOT NULL DEFAULT '06.04.01',
    service_description TEXT NOT NULL,
    
    -- Identificadores da DPS (Declaração de Prestação de Serviços)
    dps_series VARCHAR(5) NOT NULL DEFAULT '1',
    dps_number INT NOT NULL,
    dps_id VARCHAR(60) NOT NULL UNIQUE, -- Identificador padrão do layout nacional DPS+IBGE+TipoInsc+CNPJ+Serie+Numero
    
    -- Status do ciclo de vida fiscal
    status VARCHAR(30) NOT NULL DEFAULT 'draft' CHECK (
        status IN ('draft', 'in_review', 'approved', 'processing', 'issued', 'rejected', 'to_confirm', 'cancelled')
    ),
    
    -- Dados da NFS-e Autorizada
    nfse_number VARCHAR(50),
    nfse_key VARCHAR(50), -- Chave de acesso de 50 dígitos do SNNFSE
    corvo_invoice_id TEXT,
    corvo_status TEXT,
    verification_code VARCHAR(50),
    xml_dps TEXT,
    xml_nfse TEXT,
    api_response JSONB,
    error_message TEXT,
    transmitted_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Prevenção de duplicidade: a mesma transação financeira não pode constar duas vezes no mesmo lote
    UNIQUE(batch_id, transaction_id)
);

-- 4. ÍNDICES DE PERFORMANCE E INTEGRIDADE
CREATE INDEX IF NOT EXISTS idx_nfse_batches_competence ON nfse_batches(competence);
CREATE INDEX IF NOT EXISTS idx_nfse_batches_status ON nfse_batches(status);
CREATE INDEX IF NOT EXISTS idx_nfse_items_batch_id ON nfse_items(batch_id);
CREATE INDEX IF NOT EXISTS idx_nfse_items_status ON nfse_items(status);
CREATE INDEX IF NOT EXISTS idx_nfse_items_student_cpf ON nfse_items(student_cpf);
CREATE INDEX IF NOT EXISTS idx_nfse_items_transaction_id ON nfse_items(transaction_id);

-- 5. ROW LEVEL SECURITY (RLS)
ALTER TABLE nfse_company_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE nfse_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE nfse_items ENABLE ROW LEVEL SECURITY;

-- Políticas de RLS: Somente usuários administradores têm acesso
CREATE POLICY nfse_company_config_admin_policy ON nfse_company_config
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
        )
    );

CREATE POLICY nfse_batches_admin_policy ON nfse_batches
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
        )
    );

CREATE POLICY nfse_items_admin_policy ON nfse_items
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
        )
    );

-- 6. DADOS INICIAIS DA EMPRESA (ACQUA PLANET SÃO GONÇALO)
INSERT INTO nfse_company_config (
    cnpj,
    corporate_name,
    trade_name,
    municipal_inscription,
    ibge_city_code,
    simple_national_regime,
    default_ctribnac,
    default_service_desc,
    environment,
    dps_series,
    next_dps_number
) VALUES (
    '12345678000195',
    'ACQUA PLANET ACADEMIA E CENTRO AQUATICO LTDA - ME',
    'Acqua Planet Academia',
    'ISG-98472-01',
    '3304904', -- São Gonçalo / RJ
    'optante',
    '06.04.01',
    'Serviços de atividades físicas, musculação, condicionamento físico e natação - Simples Nacional',
    'homologation',
    '1',
    101
) ON CONFLICT (cnpj) DO NOTHING;
