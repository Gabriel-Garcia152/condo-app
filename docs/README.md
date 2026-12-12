# Documentação — Condo Garcia

Índice da documentação técnica organizada em seções:

## 👋 Intro

- [`../README.md`](../README.md) — visão geral do monorepo (apps, packages, infra).

## 📋 Plans

Planos e checklists de execução.

> **Ativos** — refletem o estado atual ou o trabalho ainda por fazer.
>
> **Históricos** — registram processos concluídos. ⚠️ Não descrevem o código atual; consulte [`reference/`](reference/) e [`operations/`](operations/) para o estado vigente.

- [`plans/MULTI_CONDOMINIUM_PLAN.md`](plans/MULTI_CONDOMINIUM_PLAN.md) — **Ativo.** Membership N:N por condomínio com papel por vínculo, condomínio ativo no contexto e menu de troca na sidebar. Schema, API e web implementados; ver as seções 4.1, 4.2, 6.1–6.3.
- [`plans/LEGAL_TERMS_PRIVACY_PLAN.md`](plans/LEGAL_TERMS_PRIVACY_PLAN.md) — **Ativo.** Páginas de termos/privacidade, consentimento no registro, política de retenção e atendimento à LGPD. Status: planejado (não iniciado).
- [`plans/PWA_IMPLEMENTATION_PLAN.md`](plans/PWA_IMPLEMENTATION_PLAN.md) — **Ativo.** Plano de transformação em PWA (fase 1: instalável + leitura offline; manifest, service worker, ícones, UX offline, hooks de push). Status: aprovado, pronto para implementação.
- [`plans/TCL_COVERAGE_CHECKLIST.md`](plans/TCL_COVERAGE_CHECKLIST.md) — **Ativo.** Checklist de cobertura HTTP no Test Coverage Model (TCL0–TCL7): status atual (TCL7, 60/60 operações, contrato OpenAPI em enforce), lacunas remanescentes e roadmap de refinamento.
- [`plans/LOAD_TESTING_K6_OBSERVABILITY_PLAN.md`](plans/LOAD_TESTING_K6_OBSERVABILITY_PLAN.md) — **Ativo (implementado).** Testes de carga com k6, métricas da API no Prometheus e dashboards no Grafana (endpoint `/metrics`, stack de observabilidade em Compose, cenários smoke/load/stress/soak e gate de thresholds no CI). Status: código implementado; baseline de performance pendente de medição.
- [`plans/LOAD_TESTING_K6_OBSERVABILITY_IMPLEMENTATION.md`](plans/LOAD_TESTING_K6_OBSERVABILITY_IMPLEMENTATION.md) — **Ativo (implementado).** Detalhamento de implementação do ADR-0012 em cinco PRs: métricas na API, stack Prometheus/Grafana, suíte k6, baseline/alertas/CI e runbook. Status: PR1–PR5 implementados; baseline pendente de medição.
- [`plans/WORKER_FLOW.md`](plans/WORKER_FLOW.md) — ⚠️ **Histórico (executado).** Plano do fluxo do prestador (Fases A–D): vínculo empresa↔prestador (`CompanyMembership`), orçamentos com `BudgetStatus`, avaliação, bloqueio por prestador/empresa (`CondominiumRestriction`) e novas áreas de serviço, todos implementados. O design segue vigente; para o estado atual use [`reference/`](reference/).
- [`plans/MVP_CHECKLIST.md`](plans/MVP_CHECKLIST.md) — ⚠️ **Histórico.** Checklist do MVP até a migração Supabase Auth.
- [`plans/SUPABASE_AUTH_MIGRATION_PLAN.md`](plans/SUPABASE_AUTH_MIGRATION_PLAN.md) — ⚠️ **Histórico.** Plano executado da migração da autenticação para Supabase Auth (etapas, configuração externa, decisões, trigger SQL).
- [`plans/UI_REFACTOR.md`](plans/UI_REFACTOR.md) — ⚠️ **Histórico.** Briefing de design da identidade visual e do layout do dashboard (direção executada no frontend atual).

## 🧭 Reference

Documentação técnica de referência (arquitetura e comportamento do sistema).

- [`reference/ARCHITECTURE.md`](reference/ARCHITECTURE.md) — Arquitetura do Condo Garcia (backend NestJS, frontend Next.js, shared-types, infra).
- [`reference/COMPONENT_DIAGRAM.md`](reference/COMPONENT_DIAGRAM.md) — Diagrama de componentes (web, API, shared-types, automação e infraestrutura) e fluxo de uma requisição.
- [`reference/USE_CASE_DIAGRAM.md`](reference/USE_CASE_DIAGRAM.md) — Diagrama de casos de uso por ator (visitante, morador, síndico, prestador e admin).
- [`reference/DATABASE.md`](reference/DATABASE.md) — Entidades e relacionamentos (diagrama ER, enums, modelos).
- [`reference/DESIGN_PATTERNS.md`](reference/DESIGN_PATTERNS.md) — Padrões de projeto (modular monolith, repository, strategy, guard, DTO, FSM, etc.).
- [`../packages/automation-framework/docs/ARCHITECTURE.md`](../packages/automation-framework/docs/ARCHITECTURE.md) — Arquitetura do framework de automação e2e.
- [`../packages/automation-framework/docs/LOGGING_CONVENTIONS.md`](../packages/automation-framework/docs/LOGGING_CONVENTIONS.md) — Eventos, campos e redação dos logs estruturados.
- [`../packages/automation-framework/docs/GENAI_DATASETS.md`](../packages/automation-framework/docs/GENAI_DATASETS.md) — Formato e validação dos datasets JSON/CSV.
- [`../packages/automation-framework/docs/AI_USAGE.md`](../packages/automation-framework/docs/AI_USAGE.md) — Uso de IA no framework: ferramenta, prompt, procedimento e critérios de revisão.
- [`reference/STATE_DIAGRAM.md`](reference/STATE_DIAGRAM.md) — Diagrama de estados das solicitações (transições por papel, controle de acesso).
- [`reference/WORKFLOW.md`](reference/WORKFLOW.md) — Fluxos de trabalho (solicitações, upload, avatar, autenticação, exclusão).
- [`reference/REQUISITOS.md`](reference/REQUISITOS.md) — Requisitos do sistema (entidades, áreas de serviço, funcionalidades por papel, regras de negócio).
- [`reference/api/condo-app.postman_collection.json`](reference/api/condo-app.postman_collection.json) — Coleção Postman (v2.1) para testar os endpoints. Importar em Postman > Import.
- [`reference/api/condo-app.postman_environment.json`](reference/api/condo-app.postman_environment.json) — Environment do Postman/Newman. Para o fluxo completo automatizado, use `npm run test:newman` (ver [Testes](#testes)).
- [`reference/api/condo-app.insomnia.json`](reference/api/condo-app.insomnia.json) — Coleção Insomnia (export v4). Importar em Insomnia > Import.
  - Autenticação por cookies: rode `POST /auth/login` (ex.: `sindico@condo.app` / `SenhaSegura123`) e o cookie jar envia os cookies nas chamadas protegidas; OTPs de email saem no Inbucket (`http://localhost:54324`).

<a id="testes"></a>

## 🧪 Testes

Índice das suítes e dos comandos (contagens verificadas em 2026-12-07):

| Camada | Suítes | Casos | Comando na raiz | Documentação |
|--------|--------|-------|-----------------|--------------|
| Unitária — API (Jest) | 46 | 568 | `npm run test -w @condo-app/api` | [`apps/api/README.md`](../apps/api/README.md#testes) |
| Unitária — web (Jest) | 15 | 141 | `npm run test -w web` | [`apps/web/README.md`](../apps/web/README.md#testes) |
| Unitária — framework de automação (Jest) | 6 | 17 | `npm test -w @condo-app/automation-framework` | [framework](../packages/automation-framework/docs/ARCHITECTURE.md) |
| e2e — API (Jest + Supertest + Supabase local) | 8 | 31 | `npm run test:e2e` | [`apps/api/test/`](../apps/api/test/), [framework](../packages/automation-framework/docs/ARCHITECTURE.md) e [README raiz](../README.md#testes) |
| Smoke | — | — | `npm run test:smoke` | datasets, health/auth críticos e Newman `Health` |
| Carga — k6 | 4 cenários | — | `npm run test:load:smoke` / `:load` / `:stress` / `:soak` | [runbook](operations/LOAD_TESTING.md) |
| Regressão rápida / lenta / completa | — | — | `npm run test:regression:fast` / `:slow` / `npm run test:regression` | [README raiz](../README.md#testes) |
| e2e — coleção Postman (Newman) | 1 coleção, 8 etapas | — | `npm run test:newman` | [coleção](reference/api/condo-app.postman_collection.json) e [runner](../apps/api/test/newman/run-newman.mjs) |
| Cobertura unitária (front + back) | — | — | `npm run test:cov` | resumo agregado e HTML em `apps/*/coverage/lcov-report/` |
| Cobertura unitária (API, gate) | — | — | `npm run test:cov:api` | threshold de 81% nas quatro métricas; `apps/api/coverage/coverage-summary.json` |
| Relatório unificado | — | — | `npm run report:test` | `artifacts/reports/index.html` com logs, Jest, Newman e cobertura da API |
| Validação de datasets | 2 datasets | — | `npm run test:datasets` | [GenAI datasets](../packages/automation-framework/docs/GENAI_DATASETS.md) |

- `apps/api/test/*.e2e-spec.ts` cobre health, auth/RBAC, ciclo de cadastro por e-mail (`register`→`verify-email`→`forgot-password`→`reset-password`), avatar, usuários/memberships, condomínios/empresas e o fluxo completo de solicitações (anexos, orçamentos, execução, avaliação e bloqueios). Os arquivos usam sufixo `.smoke.` ou `.regression.`; `npm run test:classify` valida a convenção.
- A suíte e2e exige Supabase local (Postgres + GoTrue) e seed; há travas contra URLs remotas e limpeza por prefixo único. Regras completas no [README raiz](../README.md#testes).
- `npm test` (raiz) roda somente as unitárias; o CI (`.github/workflows/ci.yml`) roda unitárias, cobertura backend isolada, e2e e Newman contra o Supabase local.
- `packages/shared-types` não tem suíte própria; é validado pelo typecheck e pelo uso nas suítes de API/web.
- Não há testes de componentes/browser no web: o Jest roda em `testEnvironment: "node"`.
- A cobertura HTTP sob a ótica de contrato/TCL está mapeada em [`plans/TCL_COVERAGE_CHECKLIST.md`](plans/TCL_COVERAGE_CHECKLIST.md).

## 🛠️ Operations

Operação, segurança e produção.

- [`operations/PRODUCTION_READINESS.md`](operations/PRODUCTION_READINESS.md) — Production Readiness Audit (itens concluídos, pendências, notas de arquitetura, variáveis de ambiente, cobertura de testes).
- [`operations/LOAD_TESTING.md`](operations/LOAD_TESTING.md) — Runbook de testes de carga com k6, Prometheus e Grafana: subida da stack, execução dos cenários, limpeza de dados e troubleshooting.
- [`operations/PERFORMANCE_BASELINE.md`](operations/PERFORMANCE_BASELINE.md) — Template e histórico do baseline de performance (a preencher após medição em ambiente dedicado).

## 📐 ADR (Architecture Decision Records)

Decisões arquiteturais (mantidos em [`adr/`](adr/)).

- [`adr/0001-supabase-database-storage-strategy.md`](adr/0001-supabase-database-storage-strategy.md) — Supabase PostgreSQL + MinIO Storage.
- [`adr/0002-cross-origin-authentication-strategy.md`](adr/0002-cross-origin-authentication-strategy.md) — Estratégia de autenticação cross-origin (Vercel + Render).
- [`adr/0003-supabase-auth-migration.md`](adr/0003-supabase-auth-migration.md) — Migração da autenticação para Supabase Auth.
- [`adr/0004-automation-framework-package.md`](adr/0004-automation-framework-package.md) — Extração do framework de automação como pacote reutilizável.
- [`adr/0005-request-manager-singleton.md`](adr/0005-request-manager-singleton.md) — `RequestManager` Singleton com agentes nomeados e instrumentação.
- [`adr/0006-openapi-contract-validation.md`](adr/0006-openapi-contract-validation.md) — Validação de contrato OpenAPI em modo `enforce`.
- [`adr/0007-declarative-datasets.md`](adr/0007-declarative-datasets.md) — Datasets declarativos JSON/CSV com validação por schema.
- [`adr/0008-structured-logging-and-report.md`](adr/0008-structured-logging-and-report.md) — Logs estruturados (Pino JSONL) e relatório unificado.
- [`adr/0009-test-profiles.md`](adr/0009-test-profiles.md) — Perfis de execução (`tier`/`speed`) e classificação por sufixo.
- [`adr/0010-e2e-environment-isolation.md`](adr/0010-e2e-environment-isolation.md) — Isolamento de ambiente e limpeza segura no e2e.
- [`adr/0011-newman-complementary-layer.md`](adr/0011-newman-complementary-layer.md) — Newman como camada complementar de integração.
- [`adr/0012-k6-prometheus-grafana-load-testing.md`](adr/0012-k6-prometheus-grafana-load-testing.md) — k6 para testes de carga, métricas no Prometheus e dashboards no Grafana; Postman/Newman permanecem como camada funcional.

---