# Documentação — Condo Garcia

Índice da documentação técnica organizada em seções:

## 👋 Intro

- [`../README.md`](../README.md) — visão geral do monorepo (apps, packages, infra).

## 📋 Plans

Planos e checklists de execução.

- [`plans/SUPABASE_AUTH_MIGRATION_PLAN.md`](plans/SUPABASE_AUTH_MIGRATION_PLAN.md) — Plano de migração da autenticação para Supabase Auth (etapas, configuração externa, decisões, trigger SQL).
- [`plans/PWA_IMPLEMENTATION_PLAN.md`](plans/PWA_IMPLEMENTATION_PLAN.md) — Plano de transformação em PWA (fase 1: instalável + leitura offline; manifest, service worker, ícones, UX offline, hooks de push).
- [`plans/MVP_CHECKLIST.md`](plans/MVP_CHECKLIST.md) — Checklist MVP (fundação, fluxo core, orçamento/execução, backlog e produção).

## 🧭 Reference

Documentação técnica de referência (arquitetura e comportamento do sistema).

- [`reference/ARCHITECTURE.md`](reference/ARCHITECTURE.md) — Arquitetura do Condo Garcia (backend NestJS, frontend Next.js, shared-types, infra).
- [`reference/DATABASE.md`](reference/DATABASE.md) — Entidades e relacionamentos (diagrama ER, enums, modelos).
- [`reference/DESIGN_PATTERNS.md`](reference/DESIGN_PATTERNS.md) — Padrões de projeto (modular monolith, repository, strategy, guard, DTO, FSM, etc.).
- [`reference/STATE_DIAGRAM.md`](reference/STATE_DIAGRAM.md) — Diagrama de estados das solicitações (transições por papel, controle de acesso).
- [`reference/WORKFLOW.md`](reference/WORKFLOW.md) — Fluxos de trabalho (solicitações, upload, avatar, autenticação, exclusão).
- [`reference/REQUISITOS.md`](reference/REQUISITOS.md) — Requisitos do sistema (entidades, áreas de serviço, funcionalidades por papel, regras de negócio).
- [`reference/api/condo-app.postman_collection.json`](reference/api/condo-app.postman_collection.json) — Coleção Postman (v2.1) para testar os endpoints. Importar em Postman > Import.
- [`reference/api/condo-app.insomnia.json`](reference/api/condo-app.insomnia.json) — Coleção Insomnia (export v4). Importar em Insomnia > Import.
  - Autenticação por cookies: rode `POST /auth/login` (ex.: `sindico@condo.app` / `SenhaSegura123`) e o cookie jar envia os cookies nas chamadas protegidas; OTPs de email saem no Inbucket (`http://localhost:54324`).

## 🛠️ Operations

Operação, segurança e produção.

- [`operations/PRODUCTION_READINESS.md`](operations/PRODUCTION_READINESS.md) — Production Readiness Audit (itens concluídos, pendências, notas de arquitetura, variáveis de ambiente, cobertura de testes).

## 📐 ADR (Architecture Decision Records)

Decisões arquiteturais (mantidos em [`adr/`](adr/)).

- [`adr/0001-supabase-database-storage-strategy.md`](adr/0001-supabase-database-storage-strategy.md) — Supabase PostgreSQL + MinIO Storage.
- [`adr/0002-cross-origin-authentication-strategy.md`](adr/0002-cross-origin-authentication-strategy.md) — Estratégia de autenticação cross-origin (Vercel + Render).
- [`adr/0003-supabase-auth-migration.md`](adr/0003-supabase-auth-migration.md) — Migração da autenticação para Supabase Auth.

---