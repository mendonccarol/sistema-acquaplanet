# Acqua Planet

Sistema de gestão para a academia e complexo aquático Acqua Planet. O frontend é React + Vite e, em produção, usa Supabase para autenticação e banco de dados. O frontend pode ser hospedado no Cloudflare Pages.

## Para rodar ou continuar o projeto

Leia primeiro [`AGENTS.md`](AGENTS.md), que orienta agentes de desenvolvimento, e depois [`DEPLOY.md`](DEPLOY.md), que traz a configuração passo a passo de Supabase, Cloudflare Pages e da API fiscal opcional.

Para configurar e validar a integração de NFS-e com o Corvo, siga [`CORVO_SETUP.md`](CORVO_SETUP.md). A integração requer variáveis privadas no backend e a migração no Supabase; não exige uma senha Supabase no GitHub.

Resumo da configuração mínima:

1. Criar um projeto no Supabase e aplicar `supabase/migrations/001_initial_schema.sql`.
2. Desativar cadastro público e criar a conta administrativa no painel do Supabase. O app não tem perfil de professor.
3. Copiar `sistema-academia-main/sistema-academia-main/frontend/.env.example` para `.env.local` e preencher `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. Na pasta `sistema-academia-main/sistema-academia-main/frontend`, executar `npm install` e `npm run dev`.

Não coloque senhas, chaves secretas nem dados reais de alunos no Git. A chave `service_role` nunca deve ir para o frontend.
