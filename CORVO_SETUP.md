# Handoff: Supabase e emissão de NFS-e pelo Corvo

Este guia é para quem vai conectar o projeto ao Supabase e configurar a API do Corvo. A transmissão fiscal continua dependendo da revisão e aprovação explícitas do lote no AcquaPlanet.

## O que a integração faz

1. O administrador cria e revisa um lote no módulo **NFS-e**.
2. Somente depois da aprovação, o AcquaPlanet envia os itens ao Corvo pelo backend FastAPI.
3. Cada item usa uma chave idempotente para reduzir o risco de emissão duplicada em caso de repetição ou falha de rede.
4. O sistema grava o identificador e o estado do Corvo em `nfse_items`; itens pendentes podem ser consultados novamente pela tela.
5. Para notas autorizadas, a tela solicita ao backend um link temporário para abrir o PDF ou XML.

O navegador nunca recebe `CORVO_API_KEY`. O backend valida a sessão Supabase e exige um perfil `admin` antes de transmitir, consultar ou solicitar documentos.

## Antes de configurar

- Confirme com a responsável qual projeto Supabase e qual ambiente fiscal serão usados. Confira o nome e o project ref no painel antes de qualquer alteração.
- Confira o histórico de migrações e as tabelas existentes. Não reaplique o schema inicial sobre um banco existente.
- Este repositório está público. Não adicione `.env`, chaves, senhas, certificados A1, dumps do banco nem dados reais de alunos. `supabase/seed_data.local.sql` é ignorado pelo `.gitignore` e deve continuar fora do Git.
- Não use chave `service_role` no frontend. As variáveis `VITE_*` são incorporadas ao bundle público.

## Supabase: schema e autenticação

O frontend está em `sistema-academia-main/sistema-academia-main/frontend` e o backend FastAPI em `sistema-academia-main/sistema-academia-main/backend`.

### Projeto novo

1. Aplique `supabase/migrations/001_initial_schema.sql` para criar as tabelas, políticas RLS e dados padrão de configuração fiscal.
2. Aplique, em ordem, `supabase/migrations/002_corvo_nfse_integration.sql`, `003_admin_only_auth.sql` e `004_profile_avatar_storage.sql`.
3. Em Supabase Auth, mantenha o provedor Email habilitado e desative o cadastro público. Crie o usuário administrador; o trigger cria o perfil correspondente.

### Projeto existente

1. Confirme que `public.nfse_items` existe e que o lote de migração escolhido corresponde ao histórico desse banco.
2. Aplique **uma** migração de integração Corvo: `supabase/migrations/002_corvo_nfse_integration.sql` para a instalação Supabase deste repositório, ou `sistema-academia-main/sistema-academia-main/backend/migrations/003_corvo_nfse_integration.sql` se a equipe usa a sequência de migrações do backend. Não é necessário aplicar as duas.
3. A migração adiciona `corvo_invoice_id`, `corvo_status` e um índice único parcial para o ID do Corvo. Os comandos são repetíveis, mas ainda assim confirme o projeto antes de executá-los.
4. Aplique `003_admin_only_auth.sql` e `004_profile_avatar_storage.sql` somente se ainda não constarem no histórico do projeto. A migração `003_admin_only_auth.sql` remove perfis cujo papel não seja `admin`; confira os perfis existentes e alinhe isso com a responsável antes de aplicá-la.

Use o SQL Editor do projeto confirmado ou o processo de migração já adotado pela equipe. Depois, verifique as colunas e o índice:

```sql
SELECT column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'nfse_items'
  AND column_name IN ('corvo_invoice_id', 'corvo_status');

SELECT indexname
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'nfse_items'
  AND indexname = 'nfse_items_corvo_invoice_id_unique';
```

Confirme também que o usuário de teste consegue autenticar e que sua linha em `public.profiles` tem `role = 'admin'`. As políticas RLS precisam permitir ao administrador ler e atualizar os lotes e itens fiscais.

## Variáveis de ambiente

Preencha valores reais apenas em arquivos locais ignorados pelo Git ou no gerenciador de segredos da hospedagem.

### Frontend

Copie `sistema-academia-main/sistema-academia-main/frontend/.env.example` para `.env.local`:

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
VITE_API_URL=http://localhost:8000
```

Em produção, `VITE_API_URL` deve apontar para a URL pública do backend FastAPI, sem `/api` no final. A chave anon/public do Supabase pode estar no frontend porque as permissões são aplicadas por RLS; nunca coloque `service_role`, `CORVO_API_KEY` ou credenciais privadas em variáveis `VITE_*`.

### Backend

Copie `sistema-academia-main/sistema-academia-main/backend/.env.example` para `backend/.env`:

```env
SUPABASE_URL=https://SEU-PROJETO.supabase.co
SUPABASE_KEY=sua-chave-do-supabase
CORVO_BASE_URL=https://api.corvo.tech
CORVO_API_KEY=corvo_test_sua_chave
```

`CORVO_API_KEY` fica somente no backend. Use `corvo_test_...` junto de `environment = 'homologation'` para configurar e validar o fluxo. Produção requer `corvo_live_...` e `environment = 'production'`. Não coloque uma chave real neste arquivo de exemplo, no GitHub ou no chat.

Cadastre no workspace Corvo a empresa com o mesmo CNPJ da configuração fiscal do AcquaPlanet e associe o certificado A1 ao ambiente correspondente. A emissão de teste também depende de certificado A1 cadastrado no Corvo.

## Rodar localmente

Terminal 1, backend:

```powershell
cd sistema-academia-main/sistema-academia-main/backend
py -3 -m pip install -r requirements.txt
py -3 -m uvicorn app.main:app --reload --port 8000
```

Terminal 2, frontend:

```powershell
cd sistema-academia-main/sistema-academia-main/frontend
npm install
npm run dev
```

Para validar ponta a ponta em ambiente não produtivo, entre com uma conta admin, crie um lote, revise e aprove-o, então use **Transmitir**. Itens `processing` ou `to_confirm` podem ser consultados pela ação **Consultar**. A emissão real não deve ser validada com chave live sem autorização explícita da responsável.

## Rotas do backend

- `POST /api/nfse/corvo/batches/{batch_id}/transmit` — transmite apenas lote aprovado.
- `POST /api/nfse/corvo/items/{item_id}/reconcile` — consulta ou repete com idempotência um item pendente.
- `POST /api/nfse/corvo/items/{item_id}/download-url?format=pdf|xml` — solicita um link temporário de documento.

Não há webhook configurado nesta integração; a atualização de estados pendentes é acionada pela tela.
