# Instruções para agentes de desenvolvimento

## Estrutura

- Frontend React/Vite: `sistema-academia-main/sistema-academia-main/frontend`.
- Backend FastAPI: `sistema-academia-main/sistema-academia-main/backend`. Ele é opcional para a operação principal e necessário para a integração NFS-e com o Corvo.
- Schema e migrações Supabase: `supabase/migrations`.
- Leia `DEPLOY.md` antes de configurar ambientes ou orientar o deploy.

## Supabase e autenticação

- O login de produção usa Supabase Auth. O sistema é somente para administradores; não implemente cadastro ou perfil de professor.
- Desative cadastros públicos em Supabase Auth. Crie a conta administrativa em Authentication → Users.
- Para projeto novo, aplique `supabase/migrations/001_initial_schema.sql` antes de criar o usuário administrativo.
- Para um banco que já usava o schema anterior, aplique `supabase/migrations/003_admin_only_auth.sql`. Ela remove perfis antigos que não eram admin e limita o banco ao papel `admin`; contas antigas do Auth sem perfil não entram no app.
- `supabase/migrations/002_corvo_nfse_integration.sql` contém colunas da integração fiscal. Confira `DEPLOY.md` para saber se o ambiente já recebeu essas colunas.
- Não execute migrações no projeto de produção sem autorização explícita e sem confirmar o projeto de destino.

## Ambiente local

- Copie `frontend/.env.example` para `frontend/.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com os valores do projeto. A chave pública/anon é apropriada para o frontend com RLS configurado.
- Nunca coloque `service_role`, senha do banco ou `CORVO_API_KEY` em variável `VITE_*` ou em arquivo enviado ao Git.
- Sem Supabase configurado, `npm run dev` pode usar o preview local gerado por `py -3 supabase/scripts/generate_dev_data.py`. Esse preview não autentica no Supabase e não representa produção.
- `supabase/seed_data.local.sql` e `frontend/.dev-data.json` são arquivos locais e podem conter dados pessoais. Não os adicione ao Git; as regras de `.gitignore` devem mantê-los fora dos commits.

## Deploy

- Cloudflare Pages: diretório raiz `sistema-academia-main/sistema-academia-main/frontend`, comando `npm run build`, saída `dist`, Node 20.
- Configure no Cloudflare somente `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e, se a API fiscal estiver hospedada, `VITE_API_URL`.
- A API Corvo roda separadamente no backend. Mantenha `CORVO_API_KEY` apenas no ambiente secreto desse serviço.
- Não faça deploy de produção sem autorização explícita.
