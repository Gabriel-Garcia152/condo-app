# API - Sistema de Gestão de Condomínios

## Sobre

API responsável por gerenciar:
- usuários e autenticação (Supabase Auth / GoTrue)
- condomínios, empresas e vínculos (memberships por condomínio e por empresa)
- solicitações de manutenção com máquina de status por papel
- orçamentos (`Budget`), avaliação (`Rating`) e bloqueios por prestador/empresa (`CondominiumRestriction`)
- upload de anexos (imagens de evidência, orçamento, etc.)
- avatar de usuário
- armazenamento de arquivos via MinIO (S3) ou local
- transições de status com validação por papel (RESIDENT, SYNDIC, WORKER, PLATFORM_ADMIN)

---

## Arquitetura

Monorepo com npm workspaces. Contratos compartilhados (enums, interfaces, inputs) vivem em `packages/shared-types` e são consumidos pela API via `@condo-app/shared-types`.

Estrutura modular no NestJS:

```
prisma/
  schema.prisma   # fonte de verdade do schema
  migrations/     # 11 migrações versionadas (inclui o trigger auth.users → public.users)
  seed.ts         # cria usuários via Supabase Admin API
prisma.config.ts  # Prisma 7: lê DATABASE_URL de process.env
src/
  common/
    access/         # request-access.policy.ts (escopo por papel/condomínio)
    filters/        # AllExceptionsFilter (registrado via useGlobalFilters)
    utils/          # file-type.util.ts (magic bytes)
  modules/
    auth/          # Supabase (login/register/refresh/logout), guards, strategies, dto
    users/         # CRUD, avatar, perfil (/me), prospects, memberships e aprovação de acesso
    condominium/   # CRUD, membros, stats, details e join
    company/       # CRUD de empresas prestadoras
    request/       # Solicitações com máquina de status e escopo por condomínio
    budget/        # Orçamentos por solicitação (criação, edição e aprovação)
    rating/        # Avaliação pós-conclusão por solicitação
    restriction/   # Bloqueios de prestador/empresa por condomínio
    attachment/    # Upload e gerenciamento de anexos vinculados a solicitações
    storage/       # Armazenamento de arquivos (Strategy: S3/Local)
    prisma/        # PrismaService (conexão com PostgreSQL)
  app.controller.ts # /, /health, /health/live, /health/ready
  main.ts           # bootstrap: AllExceptionsFilter, helmet, cookieParser,
                    #   middleware de /uploads, CORS, ValidationPipe, Swagger (/api)
```

Não há `src/config/`: as variáveis são validadas sob demanda com `ConfigService.getOrThrow()`
(presença, não formato) e `NODE_ENV=production` ativa log levels restritos, shutdown hooks e
exigência de HTTPS em `SUPABASE_URL`.

### Storage Service (Strategy Pattern)

O `StorageService` é um módulo `@Global` que seleciona o driver de armazenamento via `STORAGE_DRIVER`:

- `S3StorageService` — upload/delete via AWS SDK para MinIO; leitura por URL assinada curta
- `LocalStorageService` — salva em `./uploads/`, servido por URLs HMAC assinadas e temporárias
- `StorageServiceFacade` — fachada que delega para o driver correto

As respostas da API usam rotas autenticadas para anexos e avatares. Após validar o acesso, a API redireciona para uma URL temporária; o bucket S3/MinIO permanece privado.

---

## Banco de dados

Utiliza Prisma ORM v7 com PostgreSQL e adapter `@prisma/adapter-pg` (connection pool nativo).

### Modelos

- **User** — id, name, email, emailVerified, isActive, `platformRole` (`GlobalRole`?), `condominiumId`?, phone?, avatarUrl? (senha vive em `auth.users` do Supabase)
- **Condominium** — id, name, cnpj, address
- **Company** — id, name, cnpj (empresa prestadora)
- **CompanyMembership** — vínculo N:N usuário↔empresa, com `trade` (`ServiceArea`), `ratingAvg`, `ratingCount`
- **CondominiumMembership** — vínculo N:N usuário↔condomínio, com `role` (`CondominiumRole`), `status` (PENDING/APPROVED/REJECTED), `approvedById` e `approvedAt`
- **CondominiumRestriction** — bloqueio de `workerId` e/ou `companyId` em um condomínio, com `addedById`, motivo e data
- **Request** — id, title, description, area, status, requesterId, assignedWorkerId?, condominiumId
- **StatusHistory** — registro de cada transição de status
- **Budget** — orçamento vinculado a uma solicitação, com `price`, `estimatedDays`, `startDate`, `status` (`BudgetStatus`) e `workerId`
- **Attachment** — id, url, type, originalName, mimeType, size, storageKey, requestId
- **Rating** — avaliação (1–5) vinculada a uma solicitação, com `workerId`, `authorId` e `authorRole`

### Comandos principais:

```bash
npm run prisma:migrate   # prisma migrate deploy (o script usa deploy, não dev)
npm run prisma:generate  # prisma generate
npm run prisma:studio    # prisma studio
npm run prisma:seed      # ts-node prisma/seed.ts (cria usuários em auth.users)
```

> A configuração vem de `prisma.config.ts` (Prisma 7) — a URL é lida de `process.env["DATABASE_URL"]`,
> e não do bloco `datasource` do schema. Não existe chave `prisma.seed` no `package.json`, então
> `npx prisma db seed` não executa nada. Para criar um schema novo em dev, use
> `npx prisma migrate dev -n <nome>` direto; `prisma:migrate` é o comando de **aplicar** migrações
> já versionadas (usado no boot do container e no CI).

---

## Setup

### 1. Instalar dependências e build dos pacotes compartilhados

```bash
# Na raiz do monorepo:
npm install
npm run -w @condo-app/shared-types build
```

### 2. Variáveis de ambiente

Copie `.env.example` para `.env` e ajuste os valores:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:54322/postgres"

# Supabase Auth (obtidas com `npx supabase start` → status -o env)
SUPABASE_URL="http://127.0.0.1:54321"
SUPABASE_ANON_KEY="<ANON_KEY>"
SUPABASE_SERVICE_ROLE_KEY="<SERVICE_ROLE_KEY>"
SUPABASE_JWT_SECRET="<JWT_SECRET (fallback HS256)>"

# URL pública da aplicação web (usada nos links de confirmação/recuperação)
WEB_APP_URL="http://localhost:3001"

# Storage
STORAGE_DRIVER=s3
S3_ENDPOINT=http://localhost:9000
S3_PUBLIC_ENDPOINT=http://localhost:9000
S3_REGION=us-east-1
S3_ACCESS_KEY=minioadmin
S3_SECRET_KEY=minioadmin
S3_BUCKET=condo-app
S3_PUBLIC_URL=http://localhost:9000/condo-app

# Local storage (quando STORAGE_DRIVER=local)
LOCAL_PUBLIC_URL=http://localhost:3000/uploads
UPLOAD_DIR=./uploads

# Limites de upload
MAX_FILE_SIZE=5242880
AVATAR_MAX_FILE_SIZE=2097152
```

---

### 3. Subir banco + MinIO

```bash
docker compose up -d
```

Isso sobe (via `docker-compose.yaml` da raiz):
- MinIO API (porta 9000)
- MinIO Console (porta 9001)
- `minio-init` — cria o bucket `condo-app` automaticamente
- `api` e `web` (perfis `full`)

⚠️ **Não há serviço PostgreSQL no Compose.** O banco local é a stack do Supabase CLI
(`npx supabase start`, porta **54322**), que também sobe o GoTrue e o Inbucket para e-mails.
A `DATABASE_URL` do `.env` deve apontar para `localhost:54322` quando a API roda no host, ou
para `host.docker.internal:54322` quando roda dentro do container.

---

### 4. Rodar migrations

```bash
npm run prisma:migrate
```

---

### 5. Rodar aplicação

```bash
npm run dev      # watch mode (NÃO existe start:dev)
npm run build && npm run start:prod   # produção
```

---

## Endpoints principais

### Autenticação
- `POST /auth/register` — cadastro via Supabase `signUp` com `{ name, email, password }` (envia e-mail de confirmação; o condomínio é escolhido depois via `POST /condominium/:id/join`) (público)
- `POST /auth/verify-email` — valida token de confirmação de e-mail (público)
- `POST /auth/resend-confirmation` — reenvia o e-mail de confirmação (público)
- `POST /auth/login` — login (define access token + refresh token em cookies httpOnly; não retorna tokens no corpo) (público)
- `POST /auth/refresh` — renova tokens usando o cookie de refresh (responde apenas com dados do usuário) (público)
- `POST /auth/logout` — revoga a sessão atual no GoTrue com escopo local e limpa os cookies
- `POST /auth/forgot-password` — envia link de recuperação de senha (público)
- `POST /auth/reset-password` — redefine a senha validando o OTP de recuperação (público)

### Usuários
- `GET /users/me` — dados do usuário autenticado
- `PATCH /users/me` — atualizar dados do usuário autenticado
- `PATCH /users/me/avatar` — upload de avatar (multipart)
- `GET /users/:id/avatar` — redireciona (302) para URL assinada do avatar
- `GET /users/me/condominiums` — condomínios vinculados ao usuário
- `PATCH /users/me/active-condominium` — trocar o condomínio ativo do contexto
- `GET /users` — listar usuários (ADMIN, SYNDIC — SYNDIC só vê o próprio condomínio)
- `POST /users` — criar usuário (ADMIN, SYNDIC)
- `GET /users/:id` — buscar usuário
- `PATCH /users/:id` — atualizar usuário (ADMIN)
- `DELETE /users/:id` — excluir usuário (ADMIN)

### Gestão de acesso e vínculos
- `GET /users/prospects` — listar solicitações de acesso pendentes (SYNDIC, ADMIN)
- `PATCH /users/:id/access` — aprovar/recusar/revogar acesso de um membro
- `POST /users/:id/memberships` — adicionar vínculo a um condomínio
- `DELETE /users/:id/memberships/:condominiumId` — remover vínculo de condomínio

### Solicitações
> A API **não** tem prefixo global nem versionamento: as rotas são exatamente estas, no **singular**.

- `GET /request` — listar solicitações (escopo por papel)
- `POST /request` — criar solicitação
- `GET /request/:id` — detalhes da solicitação
- `PATCH /request/:id` — atualizar solicitação
- `DELETE /request/:id` — excluir solicitação (cascade de status, anexos, orçamento e avaliação)
- `PATCH /request/:id/status` — transição de status (throttle 5 req/60s)

### Orçamentos
- `POST /request/:requestId/budgets` — enviar orçamento (WORKER da área)
- `GET /request/:requestId/budgets` — listar orçamentos da solicitação
- `POST /request/:requestId/budgets/:budgetId/approve` — aprovar orçamento (SYNDIC, ADMIN)
- `PATCH /budgets/:id` — editar orçamento (WORKER autor)
- `DELETE /budgets/:id` — excluir orçamento (WORKER autor)

### Avaliação
- `POST /request/:requestId/rating` — avaliar serviço após conclusão (RESIDENT, SYNDIC)
- `GET /request/:requestId/rating` — consultar avaliação

### Bloqueios por prestador/empresa
- `GET /condominium/:id/restrictions` — listar bloqueios do condomínio
- `GET /condominium/:id/restrictions/targets` — listar prestadores/empresas bloqueáveis
- `POST /condominium/:id/restrictions` — criar bloqueio (SYNDIC, ADMIN)
- `DELETE /condominium/:id/restrictions/:restrictionId` — remover bloqueio

### Anexos
- `POST /attachments` — upload de anexo (multipart)
- `GET /attachments/by-request/:requestId` — listar anexos de uma solicitação
- `GET /attachments/:id/content` — redireciona (302) para o conteúdo assinado
- `DELETE /attachments/:id` — excluir anexo

### Condomínios
- `GET /condominium` — listar (público, throttle 20 req/60s)
- `POST /condominium` — criar (ADMIN)
- `GET /condominium/:id` — detalhes
- `GET /condominium/:id/details` — detalhes com dados auxiliares
- `GET /condominium/:id/members` — membros do condomínio (filtro por status)
- `GET /condominium/:id/stats` — estatísticas do condomínio
- `PATCH /condominium/:id` — atualizar (ADMIN)
- `DELETE /condominium/:id` — excluir (ADMIN)
- `POST /condominium/:id/join` — solicitar acesso (throttle 5 req/60s)

### Empresas
- `POST /companies` — criar empresa (ADMIN)
- `GET /companies` — listar/buscar empresas
- `PATCH /companies/:id` — atualizar empresa (ADMIN)

### Saúde
- `GET /health/live` — liveness (não toca o banco)
- `GET /health` e `GET /health/ready` — readiness (`SELECT 1`; 503 se o banco cair)
- `GET /` — `Hello World!`

---

## Migrations via npm scripts (da raiz)

```bash
npm run -w @condo-app/api prisma:migrate
npm run -w @condo-app/api prisma:studio
npm run -w @condo-app/api prisma:generate
npm run -w @condo-app/api prisma:seed
```

---

## Testes

### Unitários

**42 suítes / 551 testes** (verificado em 2026-12-07), todos passando. O `rootDir` do Jest é
`src/` e o `testRegex` é `.*\.spec\.ts$`. A cobertura alcança services e controllers de
`auth`, `users`, `condominium`, `request`, `attachment`, `budget`, `rating`, `restriction`,
`company` e `storage`, além de guards, estratégia JWT, DTOs, access policy, magic bytes,
filtro global de erros, bootstrap da aplicação e limpeza de solicitações antigas.

```bash
npm run test          # unitários
npm run test:watch
npm run test:cov      # unitários com cobertura e threshold
```

Na raiz, `npm run test:cov:api` é o gate de cobertura usado no CI. O resumo atual é
`90,12%` de statements, `81,05%` de branches, `90,63%` de functions e `90,97%` de lines,
com threshold de `81%` nas quatro métricas em `apps/api/package.json`. O relatório
unificado (`npm run report:test`) inclui esse resumo a partir de
`apps/api/coverage/coverage-summary.json`.

### e2e reais com Supabase

**8 suítes / 31 casos** em `test/*.e2e-spec.ts`:

- `health.smoke.e2e-spec.ts` — `GET /` e healthchecks
- `auth.smoke.e2e-spec.ts` — login seed e RBAC
- `auth.regression.e2e-spec.ts` — refresh, logout e validação por dataset
- `auth-lifecycle.regression.e2e-spec.ts` — register, verify-email (OTP), resend-confirmation, forgot/reset password e casos negativos
- `avatar.regression.e2e-spec.ts` — upload, redirect assinado, RBAC e 404 de avatar
- `users.regression.e2e-spec.ts` — CRUD, perfil, memberships, aprovação de acesso e RBAC
- `condominium-company.regression.e2e-spec.ts` — condomínios, empresas, pedido de entrada e RBAC
- `request-flow.regression.e2e-spec.ts` — solicitações, anexos, orçamentos, execução, avaliação, bloqueios e exclusão

Cada suíte declara `tier`/`speed` em `setupE2eSuite` e é selecionada pelos configs
`test/jest-e2e.smoke.json` e `test/jest-e2e.regression.json`.

Cada suíte sobe a aplicação Nest com `configureApp` e usa `supertest` contra o
**Supabase local real** (Postgres + GoTrue). Não há mock de banco.

Pré-requisitos:

```bash
npx supabase start
npm run prisma:migrate
npm run prisma:seed
cp .env.test.example .env.test   # preencha as chaves do `supabase status -o env`
```

O `.env.test` é ignorado pelo git. O runner carrega `.env` e depois `.env.test`
(com override), exige `E2E_ALLOW_LOCAL_DB=true` e só aceita `DATABASE_URL`/`SUPABASE_URL`
de loopback; URLs de Supabase Cloud/produção são recusadas. Os testes **não** resetam
o banco nem rodam migrations destrutivas.

```bash
npm run test:smoke        # na raiz: datasets + smoke Jest + Newman "Health"
npm run test:e2e          # Jest + Supertest via @condo-app/automation-framework
npm run test:e2e:smoke     # somente *.smoke.e2e-spec.ts
npm run test:e2e:regression # somente *.regression.e2e-spec.ts
npm run test:e2e:watch
npm run test:e2e:cleanup  # remove somente dados com E2E_PREFIX/e2e-email-prefix
npm run report:test       # consolida logs + Jest + Newman em artifacts/reports
```

Cada execução gera prefixos únicos (`E2E-<runId>-`, `e2e-<runId>-`). A limpeza remove
solicitações, anexos, orçamentos, avaliações, bloqueios, memberships e usuários por
prefixo/IDs; nunca usa `deleteMany({})` amplo. O seed precisa existir porque os testes
fazem login com `admin@condo.app`, `sindico@condo.app` etc.

### Newman (coleção Postman canônica)

```bash
npm run test:newman
```

O runner compila a API, sobe `dist/src/main.js` em `3100` se necessário e executa por
padrão a pasta **E2E CRUD (Newman)** de
`docs/reference/api/condo-app.postman_collection.json`. Use `--folder "Health"` (ou
`NEWMAN_FOLDER=Health`) para o smoke; o default continua sendo o fluxo completo
(8 etapas: setup, auth/usuários,
condomínio/empresa, solicitação/anexos, orçamentos, execução/avaliação, bloqueios e
cleanup). O runner grava `newman-report.xml` e chama `test:e2e:cleanup` ao final. O upload multipart usa
`docs/reference/api/fixtures/e2e.png`; o `workingDir` é a raiz do monorepo.
A empresa criada no fluxo não tem endpoint `DELETE`, então a limpeza final via Prisma
remove esse registro por prefixo.

---

## Convenções

- Sem `entities/` — Prisma como fonte de verdade
- DTOs para validação, implementando interfaces de `@condo-app/shared-types`
- Services para regras de negócio
- Enums e interfaces compartilhadas em `packages/shared-types`
- Enums no padrão `const + type` (compatível com Prisma 7)
- `RolesGuard` para controle de acesso por papel nas rotas
- Escopo de dados por `condominiumId` para RESIDENT e SYNDIC
- `StorageService` com Strategy pattern (S3/Local) via injeção de dependência
- Módulo `@Global` para que qualquer módulo acesse o storage

---

## Melhorias futuras

- [x] Módulo de orçamentos (`Budget`) — endpoints, UI e cobertura em testes unitários/e2e/Newman
- [x] Avaliação (`Rating`) — endpoint, UI e cobertura em testes unitários/e2e/Newman
- [ ] Notificações em tempo real
- [x] e2e de integração real com Supabase local + Newman (`test:e2e`, `test:newman`)
- [ ] 2FA para operações sensíveis
- [ ] Validação de comprimento mínimo do `SUPABASE_JWT_SECRET` (hoje só há `getOrThrow`)

Produção: a lista de lacunas abertas está em
[`../../docs/operations/PRODUCTION_READINESS.md`](../../docs/operations/PRODUCTION_READINESS.md) (7 itens,
seção *Remaining Items*).
