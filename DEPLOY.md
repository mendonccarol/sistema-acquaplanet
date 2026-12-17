# Guia de Deploy em Produção — Acqua Planet (Supabase + Cloudflare Pages)

Este sistema está configurado para rodar **100% em Supabase (Banco PostgreSQL + Auth + RLS) + Cloudflare Pages (Frontend React/Vite)**, sem necessidade de servidor Python separado nesta primeira entrega.

---

## Passo 1 — Segurança do GitHub (obrigatório antes de tudo)
1. Acesse o repositório no GitHub (`github.com/mendonccarol/sistema-acquaplanet`).
2. Em **Settings → General → Danger Zone**, confirme que a visibilidade está como **Private**.
3. O arquivo `frontend/src/services/mockData.ts` (que continha dados de alunos no bundle) já foi removido.
4. O arquivo `supabase/seed_data.local.sql` é ignorado automaticamente pelo `.gitignore` (`*.local.sql`) para não subir dados pessoais para o Git.

---

## Passo 2 — Criar conta e projeto no Supabase (com o e-mail da mantenedora)
1. Crie a conta em [https://supabase.com](https://supabase.com) usando o e-mail oficial da mantenedora.
2. Crie um novo projeto:
   - **Nome:** `acqua-planet-prod`
   - **Região:** `South America (São Paulo) — sa-east-1`
   - **Database Password:** salve em um gerenciador de senhas.
3. Aguarde o banco provisionar (~2 minutos).

### 2.1. Aplicar o Schema + RLS
1. No painel do Supabase, abra **SQL Editor → New query**.
2. Cole todo o conteúdo de `supabase/migrations/001_initial_schema.sql` e clique em **Run**.

### 2.2. Importar os dados reais (236 alunos, 155 pagamentos, turmas, vagas e aniversariantes)
1. Ainda no **SQL Editor → New query**, abra localmente o arquivo `supabase/seed_data.local.sql` (gerado por `py -3 supabase/scripts/generate_seed_sql.py`).
2. Cole o conteúdo no SQL Editor e clique em **Run**.
   > Se o editor reclamar de tamanho grande, você também pode rodar via `psql` ou dividir nos blocos comentados (`-- 1. ALUNOS`, `-- 2. PAGAMENTOS`, etc.).

### 2.3. Criar o acesso administrativo
1. No painel do Supabase, vá em **Authentication → Providers → Email**:
   - Mantenha **Email** habilitado.
   - Em **Authentication → Sign In / Providers** (ou **User Signups**), **desative "Allow new users to sign up"** para impedir cadastros públicos desconhecidos.
2. Vá em **Authentication → Users → Add user → Create new user**:
   - Cadastre o e-mail e senha da administradora marcando **Auto Confirm User**.
     - O trigger cria o perfil com `role = 'admin'`. O sistema não possui perfil de professor.
   - Para ajustar o nome e a especialidade da administradora, edite **Table Editor → `profiles`** ou rode no SQL Editor:
     ```sql
     UPDATE public.profiles
     SET name = 'Nome Completo', role = 'admin', specialty = 'Administração & Financeiro'
     WHERE email = 'email@acquaplanet.com.br';
     ```

Em instalações que já aplicaram a migração `001_initial_schema.sql`, aplique também `supabase/migrations/003_admin_only_auth.sql` para remover perfis antigos de professor e bloquear esse papel no banco.

Para armazenar fotos de perfil no Supabase Storage (bucket `avatars`), aplique também `supabase/migrations/004_profile_avatar_storage.sql`.

### 2.4. Copiar as credenciais do Supabase
Vá em **Project Settings → API** e anote:
- **Project URL** (`https://xxxxx.supabase.co`) → será `VITE_SUPABASE_URL`
- **anon / public key** (ou Publishable key) → será `VITE_SUPABASE_ANON_KEY`
  *(Nunca use a `service_role` key no frontend!)*

---

## Passo 3 — Deploy no Cloudflare Pages (com o e-mail da mantenedora)
1. Crie a conta em [https://dash.cloudflare.com](https://dash.cloudflare.com) com o e-mail da mantenedora.
2. No menu lateral, vá em **Workers & Pages → Create → Pages → Connect to Git**.
3. Conecte a conta do GitHub e selecione o repositório `sistema-acquaplanet`.
4. Configure o build:
   - **Production branch:** `main`
   - **Root directory (path):** `sistema-academia-main/sistema-academia-main/frontend`
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
5. Em **Environment variables** (Production e Preview), adicione:
   - `VITE_SUPABASE_URL` = *(URL do Passo 2.4)*
   - `VITE_SUPABASE_ANON_KEY` = *(chave anon/publishable do Passo 2.4)*
   - `NODE_VERSION` = `20`
6. Clique em **Save and Deploy**.

### 3.1. Configurar URL de redirecionamento no Supabase Auth
Depois que o Cloudflare gerar a URL (ex.: `https://sistema-acquaplanet.pages.dev` ou domínio próprio como `https://app.acquaplanet.com.br`):
1. Volte ao Supabase → **Authentication → URL Configuration**.
2. Em **Site URL**, coloque a URL de produção do Cloudflare Pages.
3. Em **Redirect URLs**, adicione `https://seu-dominio/**` (para o link de "Esqueci minha senha" funcionar).

---

## Passo 4 — Teste local (opcional antes de subir)
1. Crie `sistema-academia-main/sistema-academia-main/frontend/.env.local`:
   ```env
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-anon
   ```
2. Na pasta `frontend/`:
   ```bash
   npm install
   npm run dev
   ```

---

## Emissão de NFS-e pelo Corvo
O fluxo de revisão e aprovação continua no AcquaPlanet. Após aprovação, o backend envia cada aluno à API do Corvo com uma chave idempotente; o ID e o estado da emissão ficam em `nfse_items`. A tela permite consultar estados pendentes e abrir os links temporários dos documentos autorizados.

1. Aplique `supabase/migrations/002_corvo_nfse_integration.sql` no projeto Supabase existente (ou `backend/migrations/003_corvo_nfse_integration.sql` se esse ambiente aplica as migrações do backend). Instalações novas também recebem as colunas na migração inicial.
2. No backend, configure `CORVO_API_KEY` e `CORVO_BASE_URL` usando `backend/.env.example`. Mantenha a chave no backend. Para homologação, use chave `corvo_test_`; para produção, `corvo_live_`.
3. Configure `VITE_API_URL` no frontend com a URL pública do backend (sem `/api` no final).
4. Cadastre no workspace do Corvo a empresa com o mesmo CNPJ e envie o certificado A1 para o ambiente correspondente. A chave de teste também transmite na Produção Restrita da Sefin e exige certificado ativo.

O backend valida a sessão Supabase e o perfil `admin` antes de transmitir, consultar ou gerar links de documentos. Produção exige simultaneamente ambiente `production` na configuração fiscal e chave `corvo_live_`.
