# Sistema de Gestão de Condomínios

Plataforma para centralizar solicitações de manutenção em condomínios, conectando moradores, síndicos e prestadores de serviço.

---

## Estrutura do projeto

```text
condo-app/
├── apps/
│   ├── api/          # Backend (NestJS + Prisma + Supabase Auth + MinIO)
│   └── web/          # Frontend (Next.js + React + Tailwind)
├── packages/
│   └── shared-types/ # Contratos compartilhados (@condo-app/shared-types)
├── docs/             # Documentação técnica (veja docs/README.md)
├── observability/    # Prometheus, Grafana e alert rules
├── tests/load/k6/    # Cenários de carga (smoke/load/stress/soak)
├── supabase/         # Stack local do Supabase (PostgreSQL 17 + GoTrue) e config.toml
├── docker-compose.yaml
├── docker-compose.observability.yaml
├── docker-compose.prod.yaml
├── turbo.json
└── package.json
```

---

## Pré-requisitos

- Node.js >= 22 (Dockerfiles e CI usam `node:22-alpine`)
- npm (workspaces)
- Supabase CLI (`npx supabase`) — banco PostgreSQL + GoTrue (Auth) locais
- Docker (MinIO para storage de imagens, Prometheus/Grafana e k6 opcional)
- k6 local é opcional; os scripts usam o container `grafana/k6:2.4.0` por padrão

---

## Como rodar o projeto

```bash
# 1. Instalar dependências (raiz do monorepo)
npm install

# 2. Build dos pacotes compartilhados
npm run -w @condo-app/shared-types build

# 3. Copiar variáveis de ambiente
cp apps/api/.env.example apps/api/.env

# 4. Subir Supabase local (GoTrue + PostgreSQL + Inbucket para emails)
npx supabase start
# Anote a saída — você vai precisar de ANON_KEY, SERVICE_ROLE_KEY e JWT_SECRET

# 5. Copiar chaves do Supabase para o .env
supabase status -o env >> apps/api/.env

# 6. Configurar o frontend (rewrites /api/* → API)
echo "API_URL=http://localhost:3000" > apps/web/.env.local

# 7. Subir MinIO (storage de imagens)
docker compose up -d minio minio-init

# 8. Gerar Prisma Client e rodar migrations
npm run -w @condo-app/api prisma:generate
npm run -w @condo-app/api prisma:migrate

# 9. Seed de dev (opcional — cria usuários em auth.users via service role)
SUPABASE_URL=http://localhost:54321 \
SUPABASE_SERVICE_ROLE_KEY="<do supabase status>" \
npm run -w @condo-app/api prisma:seed

# 10. Iniciar API (http://localhost:3000)
npm run dev -w @condo-app/api

# 11. Em outro terminal, iniciar o frontend (http://localhost:3001)
npm run dev -w web
```

> Alternativa aos passos 8–11: `npm run dev` na raiz usa **Turborepo** para subir shared-types (build), API (gera Prisma Client via predev) e web em paralelo.

### Produção (Docker Compose + Supabase Cloud)

```bash
# 1. Criar projeto no Supabase (supabase.com/dashboard)
#    Habilitar Confirm Email no Dashboard > Authentication > Providers

# 2. Configurar Site URL no Dashboard (ex. https://app.condo.com)
#    e adicionar Redirect URLs: https://app.condo.com/auth/callback

# 3. Copiar e ajustar .env
cp apps/api/.env.example apps/api/.env
# Defina:
#   DATABASE_URL           — connection string do Supabase
#   SUPABASE_URL           — https://xxx.supabase.co
#   SUPABASE_ANON_KEY      — anon key do projeto
#   SUPABASE_SERVICE_ROLE_KEY — service role key
#   SUPABASE_JWT_SECRET    — Settings > API > JWT Secret
#   S3_PUBLIC_ENDPOINT    — endpoint S3 acessível pelo navegador para URLs assinadas
#   CORS_ORIGIN            — domínio do frontend
#   API_URL                — URL pública da API (usada nos rewrites do web)

# 4. Subir com override de produção (Supabase Cloud + MinIO)
#    O serviço `migrate` roda `prisma migrate deploy` automaticamente
docker compose -f docker-compose.yaml -f docker-compose.prod.yaml up -d --build

# 5. (opcional) Re-rodar migrations manualmente
DATABASE_URL="<supabase-connection-string>" npx prisma migrate deploy
```

> **Produção:** Supabase Cloud (PostgreSQL + GoTrue) + MinIO + Docker Compose.
> **Desenvolvimento:** `npx supabase start` + `docker compose up -d minio minio-init` (local).
> Veja `docs/adr/0001-supabase-database-storage-strategy.md` para a decisão arquitetural.

---

## Aplicações

### API (`apps/api`)

Backend NestJS com autenticação via Supabase Auth (GoTrue), CRUD de usuários/condomínios/empresas/solicitações, máquina de status com validação por papel (`GlobalRole.PLATFORM_ADMIN`/`WORKER` + `CondominiumRole.RESIDENT`/`SYNDIC`), fluxo do prestador (orçamentos, avaliação e bloqueios por prestador/empresa), upload de imagens (attachments + avatar), armazenamento em MinIO (S3) ou local, e documentação Swagger em `/api`.
Comandos úteis:

```bash
npm run -w @condo-app/api prisma:studio # Interface do banco
```

Para suítes e comandos de teste, veja [Testes](#testes).

### Web (`apps/web`)

Frontend Next.js com formulários de login/cadastro, dashboard com avatar do usuário, lista de solicitações com filtro por área, criação de solicitação com upload de imagens (preview + validação), página de detalhes com timeline de histórico, galeria de anexos com preview de imagens, transições de status por papel, fila do prestador, painel de orçamentos (proposta do prestador + aprovação do síndico), avaliação pós-conclusão, tela de bloqueios (prestador/empresa), tela de administração (condomínios, empresas, entradas e usuários), estatísticas e gestão de moradores, página de perfil do usuário (edição de nome + avatar) e proteção de rotas via middleware.

---

## Testes

| Camada | Suítes | Casos | Comando (raiz) | Abrangência |
|--------|--------|-------|----------------|-------------|
| API unitária (Jest) | 46 | 568 | `npm run test -w @condo-app/api` | services, controllers, guards, DTOs, filtros, storage e máquina de estados |
| Web unitária (Jest) | 15 | 141 | `npm run test -w web` | `lib/`, serviços HTTP e regras de acesso/compartilhamento |
| API e2e (Jest + Supertest) | 8 | 31 | `npm run test:e2e` | health, auth/RBAC, cadastro por e-mail, avatar, usuários, condomínios/empresas e fluxo completo de solicitação |
| API e2e (Newman) | 1 coleção, 8 etapas | — | `npm run test:newman` | CRUD encadeado da coleção Postman canônica |
| Carga (k6) | 4 cenários | — | `npm run test:load:smoke` / `:load` / `:stress` / `:soak` | smoke, carga, estresse e soak com thresholds e métricas no Prometheus |
| Framework de automação | 6 suítes | 17 | `npm test -w @condo-app/automation-framework` | config, contexto, RequestManager, datasets, contrato OpenAPI, perfil de teste, TCL e relatório |
| Cobertura unitária (front + back) | — | — | `npm run test:cov` | resumo agregado de statements/branches/functions/lines + HTML em `apps/*/coverage/lcov-report/` |
| Cobertura unitária (API, gate) | — | — | `npm run test:cov:api` | threshold de 81% nas quatro métricas; resumo em `apps/api/coverage/coverage-summary.json` |
| Relatório unificado | — | — | `npm run report:test` | logs + Jest + Newman + cobertura da API em `artifacts/reports/` |

`npm test` na raiz roda apenas as suítes unitárias via Turborepo. Em 2026-12-12, as contagens unitárias foram aferidas por execução e as e2e pela quantidade de casos nos arquivos; elas evoluem conforme a suíte cresce. `packages/shared-types` não tem suíte própria — é exercitado indiretamente pelo typecheck e pelas suítes de API/web. Documentação detalhada: [`apps/api/README.md#testes`](apps/api/README.md#testes), [`apps/web/README.md#testes`](apps/web/README.md#testes), [`docs/README.md#testes`](docs/README.md#testes) e [framework de automação](packages/automation-framework/docs/ARCHITECTURE.md).

As suítes também são classificadas por criticidade (`smoke`, `regression`, `extended`) e tempo (`fast`, `slow`):

| Perfil | Comando (raiz) | Abrangência |
|--------|----------------|-------------|
| Smoke | `npm run test:smoke` | datasets, health, login/RBAC e Newman `Health` |
| Regressão rápida | `npm run test:regression:fast` | todas as suítes unitárias |
| Regressão lenta | `npm run test:regression:slow` | e2e Jest completa e Newman CRUD completo |
| Regressão completa | `npm run test:regression` | rápida + lenta |

Os arquivos e2e usam sufixo `.smoke.e2e-spec.ts` ou `.regression.e2e-spec.ts`; `npm run test:classify` valida a convenção. O runner Newman aceita `--folder` (ou `NEWMAN_FOLDER`), com default `E2E CRUD (Newman)`.

### e2e de integração (Supabase local)

Os testes em `apps/api/test/*.e2e-spec.ts` usam o **Supabase local de verdade** (Postgres + GoTrue), sem mock de banco, com dados únicos por execução e limpeza por prefixo. Não rodam no `npm run test` (unitário).

```bash
# 1. Suba o Supabase local e aplique migrations + seed
npx supabase start
npm run -w @condo-app/api prisma:migrate
npm run -w @condo-app/api prisma:seed

# 2. Configure o ambiente de teste (arquivo ignorado pelo git)
cp apps/api/.env.test.example apps/api/.env.test
# Preencha SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY e SUPABASE_JWT_SECRET

# 3. Execute
npm run test:smoke        # datasets + health/auth críticos + Newman "Health"
npm run test:e2e          # build do framework + Jest/Supertest instrumentado
npm run test:newman       # build + coleção Postman "E2E CRUD (Newman)" + log + cleanup
npm run test:regression   # unitárias + e2e completa + Newman completo
npm run test:datasets     # valida os datasets JSON/CSV do framework
npm run test:classify     # valida smoke/regression nos arquivos e2e
npm run report:test       # consolida logs, Jest, Newman e cobertura em artifacts/reports
npm run test:e2e:cleanup  # limpeza manual por prefixo E2E_PREFIX/e2e-email-prefix
```

Regras de segurança dos testes:

- Só executa contra URLs de **loopback** (`localhost`/`127.0.0.1`); aborta se `DATABASE_URL` ou
  `SUPABASE_URL` apontarem para outro host, inclusive Supabase Cloud.
- Exige `E2E_ALLOW_LOCAL_DB=true` no `.env.test` (ou no ambiente) como confirmação explícita.
- Não executa `supabase db reset`, `prisma migrate reset` nem `prisma migrate dev`.
- Cria dados com prefixo único por run (`E2E-<runId>-` e `e2e-<runId>-`) e remove apenas esses
  registros. Nunca usa `deleteMany({})` amplo.
- O Newman usa `docs/reference/api/condo-app.postman_collection.json`,
  `condo-app.postman_environment.json`, o fixture `docs/reference/api/fixtures/e2e.png` e grava
  `apps/api/newman-report.xml`.
- Se a API já estiver rodando em `3100`, pare-a ou use `NEWMAN_REUSE_SERVER=true` somente com
  o throttle relaxado do ambiente de teste.

O CI (`.github/workflows/ci.yml`) sobe o Supabase local, aplica migrations e seed, e roda as três camadas (unitária, e2e e Newman), além do gate de cobertura da API em job separado.

### Performance e observabilidade

A API expõe métricas Prometheus em `GET /metrics` (desabilitado por padrão,
protegido por `METRICS_TOKEN`) e a suíte k6 fica em `tests/load/k6/`. A stack
local usa Prometheus + Grafana via `docker-compose.observability.yaml`.

```bash
cp observability/.env.example observability/.env
export METRICS_TOKEN="$(openssl rand -hex 32)"
printf '%s' "$METRICS_TOKEN" > observability/prometheus/metrics-token
# Prometheus roda como nobody (65534); o bind mount precisa ser legível.
chmod 644 observability/prometheus/metrics-token
# Preencha METRICS_TOKEN com o mesmo valor e GRAFANA_ADMIN_PASSWORD em observability/.env
set -a; source observability/.env; set +a

# Prometheus/Grafana (+ API no Compose, se aplicável)
docker compose -f docker-compose.yaml -f docker-compose.observability.yaml \
  up -d api prometheus grafana

# Cenários (requer LOAD_TEST_EMAIL/LOAD_TEST_PASSWORD)
npm run test:load:typecheck
npm run test:load:smoke
npm run test:load
```

Dashboards: `http://localhost:3002` · Prometheus: `http://localhost:9090`.
Runbook completo em [`docs/operations/LOAD_TESTING.md`](docs/operations/LOAD_TESTING.md).
O workflow `.github/workflows/performance.yml` roda smoke diariamente e
load/stress sob demanda; thresholds do k6 falham o job.

---

## Fluxo de autenticação

Autenticação via **Supabase Auth (GoTrue)** — Supabase é a fonte de identidade (`auth.users`); o frontend nunca vê tokens, apenas cookies HttpOnly definidos pela API.

1. Usuário acessa `/register` — a API chama `POST /auth/register` com `{ name, email, password }` e retorna `{ email, message }`; o email de confirmação é enviado pelo GoTrue (Inbucket em dev, SMTP em prod). O condomínio **não** é escolhido no cadastro.
2. Usuário confirma o email pelo link (`/auth/callback`) e acessa `/login` — `POST /auth/login` valida no GoTrue. Sem vínculo, o painel oferece a busca de condomínio e o pedido de entrada (`POST /condominium/:id/join`).
3. API define cookies HttpOnly `auth-token` (access, ~1h) e `auth-refresh-token` (refresh, ~30d).
4. Frontend usa `withCredentials: true` — cookies enviados automaticamente; em 401 o axios tenta refresh via `POST /auth/refresh` (com promise lock) antes de redirecionar.
5. Middleware do Next.js verifica o cookie e protege rotas como `/dashboard`.
6. Recuperação de senha: `/forgot-password` → `POST /auth/forgot-password`; o link de redefinição (GoTrue) abre `/reset-password` → `POST /auth/reset-password`.
7. Sessões pendentes/recusadas (`PENDING`/`REJECTED`) podem se autenticar (para o próprio `/users/me`) mas recebem `403` em recursos que exigem aprovação.
8. Logout via `POST /auth/logout` — a API revoga a sessão atual no GoTrue com escopo `local` e limpa os dois cookies. O access token JWT emitido antes do logout ainda pode ser aceito até expirar (padrão: ~1h).

---

## Máquina de status

> A matriz canônica é `ALLOWED_TRANSITIONS` em `apps/api/src/modules/request/request.service.ts`. O detalhamento por papel (incluindo as rotas de orçamento) está em [`docs/reference/STATE_DIAGRAM.md`](docs/reference/STATE_DIAGRAM.md); o diagrama abaixo resume.

### Transições permitidas por papel

| Papel | Transições |
|-------|------------|
| **PLATFORM_ADMIN** | OPEN→PENDING/CANCELED, PENDING→CANCELED, BUDGETING→CANCELED, APPROVED→IN_PROGRESS/CANCELED, IN_PROGRESS→VALIDATING/CANCELED, VALIDATING→COMPLETED/ADJUSTING/CANCELED, ADJUSTING→BUDGETING/IN_PROGRESS/CANCELED, COMPLETED→CANCELED. Aprova orçamento (`BUDGETING→APPROVED`). |
| **SYNDIC** | OPEN→PENDING/CANCELED, PENDING→CANCELED, BUDGETING→CANCELED, APPROVED→CANCELED, IN_PROGRESS→CANCELED, VALIDATING→COMPLETED/ADJUSTING/CANCELED, ADJUSTING→BUDGETING/CANCELED, COMPLETED→CANCELED. Aprova orçamento (`BUDGETING→APPROVED`). |
| **WORKER** | Participa da cotação (`PENDING`/`BUDGETING` via endpoints de orçamento, escopo por área) e executa `APPROVED→IN_PROGRESS`, `IN_PROGRESS→VALIDATING` e `ADJUSTING→IN_PROGRESS` (somente se for o `assignedWorkerId`). |
| **RESIDENT** | Abertura de solicitações (sem transições de status) |

> `PENDING→BUDGETING` é automático ao enviar o **primeiro** orçamento; `BUDGETING→APPROVED` só existe via aprovação de um orçamento (não há mais atalhos do síndico para `COMPLETED` nem reabrir `BUDGETING→OPEN`).

### Leitura de solicitações por perfil

A política de acesso é centralizada em `apps/api/src/common/access/request-access.policy.ts`:

- `PLATFORM_ADMIN` — vê solicitações de todos os condomínios.
- `SYNDIC` / `RESIDENT` — vêem apenas solicitações do **próprio condomínio** e exigem cadastro de membro **aprovado**.
- `WORKER` — vê a **fila de cotação** (solicitações `PENDING`/`BUDGETING` cuja `area` bate com o `trade` do vínculo) e as solicitações em que é o `assignedWorkerId` (execução + histórico). Não vê solicitações `OPEN` nem de outras áreas/empresas, e é filtrado por `CondominiumRestriction` própria ou da sua empresa.
- Membros com cadastro pendente/recusado podem se autenticar (para o próprio `/users/me`), mas recebem `403 Forbidden` em recursos que exigem aprovação.

### Gestão de usuários por perfil

- `GET /users` e `GET /users/:id` — `SYNDIC` enxerga apenas usuários do **próprio condomínio** (inclusive via membership); `PLATFORM_ADMIN` enxerga todos.
- `PATCH /users/:id/access` — `SYNDIC` só aprova/revoga membros do **próprio condomínio**, exige cadastro aprovado, e não pode alterar o próprio acesso nem o acesso de `PLATFORM_ADMIN`s.

---

## Armazenamento de arquivos

O sistema utiliza o padrão Strategy para armazenamento de imagens:

- **MinIO (S3)** — driver `s3`, armazena no bucket privado `condo-app` via AWS SDK e gera links de leitura assinados com validade curta
- **Local** — driver `local`, salva em `./uploads/` e serve por links HMAC assinados com validade curta

O driver é selecionado pela variável `STORAGE_DRIVER` (valores: `s3` ou `local`).

Anexos de solicitações e avatares de usuário são salvos via `POST /attachments` e `PATCH /users/me/avatar`, respectivamente.

---

## Tecnologias

| Camada | Tecnologias |
|--------|-------------|
| Backend | Node.js, NestJS, Prisma 7, Supabase Auth (GoTrue), JWKS, PostgreSQL 17, MinIO (S3), class-validator, AWS SDK |
| Frontend | Next.js 16, React 19, Tailwind CSS v4, shadcn/ui, Axios, Phosphor Icons |
| Compartilhado | TypeScript, npm workspaces |
| Infra | Docker Compose (MinIO, MinIO Init, API, Web) + Supabase CLI, Helmet, Rate Limiting, Cookie HttpOnly, DB Indexes, Optimistic Locking |

---

## Roadmap

- [x] Autenticação via Supabase Auth (login/register com confirmação de email, forgot/reset password)
- [x] CRUD de condomínios
- [x] CRUD de solicitações com máquina de status por papel
- [x] Filtro por área na listagem
- [x] Página de detalhes com timeline de histórico
- [x] Exclusão com confirmação
- [x] Mobile-first responsivo
- [x] Upload de anexos (imagens em solicitações)
- [x] Upload de avatar de usuário
- [x] Perfil do usuário (edição de nome + avatar)
- [x] Armazenamento em MinIO (S3) com driver local alternativo
- [x] Helmet (security headers)
- [x] Rate limiting global (APP_GUARD)
- [x] Swagger condicional (SWAGGER_ENABLED)
- [x] Dockerfiles multi-stage (API + Web)
- [x] Docker Compose (MinIO + API + Web) — o PostgreSQL local é a stack do Supabase CLI
- [x] Cookie HttpOnly para JWT (access + refresh)
- [x] Auth para /uploads
- [x] Global exception filter
- [x] DB indexes
- [x] Validação de token via JWKS + fallback HS256
- [x] Healthcheck endpoint (`/health`, `/health/live`, `/health/ready`)
- [x] Graceful shutdown (enableShutdownHooks)
- [x] Optimistic locking para status
- [x] Structured audit log
- [x] Stale request cleanup (cron)
- [x] Fluxo de aprovação de acesso (`GET /users/prospects`, `PATCH /users/:id/access`)
- [x] Troca de condomínio ativa + role por condomínio
- [x] Fluxo do prestador: vínculo empresa↔prestador (`CompanyMembership`), orçamentos (`Budget` + `BudgetStatus`), avaliação (`Rating`) e bloqueios por prestador/empresa (`CondominiumRestriction`)
- [x] Cadastro de empresas (admin) e novas áreas de serviço
- [ ] PWA instalável + leitura offline — ver [`docs/plans/PWA_IMPLEMENTATION_PLAN.md`](docs/plans/PWA_IMPLEMENTATION_PLAN.md)
- [ ] Termos legais e política de privacidade — ver [`docs/plans/LEGAL_TERMS_PRIVACY_PLAN.md`](docs/plans/LEGAL_TERMS_PRIVACY_PLAN.md)
- [ ] Notificações em tempo real
- [ ] Aplicativo mobile
- [ ] Integrações externas (nota fiscal, pagamentos)

Veja `docs/operations/PRODUCTION_READINESS.md` para detalhes.
