# ✅ Checklist MVP — Condo Garcia

> ## ⛔ Documento histórico — congelado
>
> **Status:** concluído e arquivado. Registra o MVP **antes** do cutover para Supabase Auth (2026-08-05) e **não** descreve o estado atual do sistema.
>
> **Não use este arquivo como referência de implementação.** Para o estado atual, use:
> - [`../reference/ARCHITECTURE.md`](../reference/ARCHITECTURE.md)
> - [`../operations/PRODUCTION_READINESS.md`](../operations/PRODUCTION_READINESS.md)
> - [`../adr/0003-supabase-auth-migration.md`](../adr/0003-supabase-auth-migration.md)
>
> **Correções aplicadas em 2026-09-27** (apenas para que o texto não seja enganoso):
> 1. Os itens marcados `[x]` que citam **bcrypt, `PasswordService`, `JWT_SECRET` e `JWT_EXPIRES_IN`** foram feitos na autenticação própria e **não existem mais** — foram removidos pelo cutover (drop + reseed). Onde o checklist diz "JWT + bcrypt", leia "Supabase Auth (GoTrue) + JWKS".
> 2. A validação de **32 chars no secret** e a de **força de senha por regex** nunca foram implementadas; foram marcadas `[x]` por engano. Hoje a API só verifica **presença** via `getOrThrow`.
> 3. O **Docker Compose não tem serviço PostgreSQL** — o banco local é a stack do Supabase CLI (porta 54322).
> 4. Rotas em `/requests/...` (Fase 3) foram corrigidas para o singular `/request/...`, que é o que o código usa.
> 5. As Fases 3 e 4 continuam **não implementadas** — confirmado em 2026-09-27.

---

## 🔴 Fase 1 — Fundação (bloqueante)

- [x] Corrigir `datasource` no `schema.prisma` (adicionar `url` do banco)
- [x] Conectar `PrismaService` nos módulos existentes (`users`, `condominium`, `request`)
- [x] Criar módulo de autenticação (`auth`) com JWT + bcrypt ¹
  - [x] Endpoint de registro (`POST /auth/register`)
  - [x] Endpoint de login (`POST /auth/login`) retornando JWT
  - [x] Implementar `JwtStrategy` e `JwtAuthGuard` ²
- [x] Criar guards de role (`RolesGuard` + decorator `@Roles()`)
  - [x] Proteger rotas por papel: `RESIDENT`, `SYNDIC`, `WORKER`
- [x] Extrair `PasswordService` para centralizar hash/compare com bcrypt ¹
- [x] Corrigir `CondominiumModule` — import explícito do `PrismaModule`
- [x] Corrigir `DELETE /condominium/:id` — adicionar `@HttpCode(NO_CONTENT)`
- [x] Corrigir `auth.controller.spec` — mockar `ThrottlerGuard`

¹ **Removido no cutover de 2026-08-05**: bcrypt, `PasswordService` e `User.passwordHash` saíram; a senha vive só em `auth.users` (GoTrue). Ver [ADR-0003](../adr/0003-supabase-auth-migration.md).
² A `JwtStrategy` continua existindo, mas valida o access token do Supabase **por JWKS** (fallback HS256) em vez de um secret local.

---

## 🟡 Fase 2 — Fluxo Core de Solicitações

- [x] Implementar `UsersService` com Prisma
  - [x] `create` — cadastrar novo usuário vinculado ao condomínio
  - [x] `findAll` — listar usuários
  - [x] `findOne` — buscar por ID
- [x] Implementar `CondominiumService` com Prisma
  - [x] `create` — cadastrar novo condomínio
  - [x] `findAll` — listar condomínios
  - [x] `findOne` — buscar por ID
  - [x] Testes unitários completos (create, findAll, findOne, update, remove)
- [x] Implementar `RequestService` com Prisma
  - [x] `create` — morador abre nova solicitação (status inicial: `OPEN`)
  - [x] `findAll` — listar solicitações com filtro por status e condomínio
  - [x] `findOne` — buscar detalhes de uma solicitação
  - [x] Escopo de acesso: RESIDENT vê próprias, SYNDIC vê do condomínio, WORKER vê todos exceto `OPEN`, ADMIN vê todas (política centralizada + gate de membership aprovada)
- [x] Endpoint de transição de status (`PATCH /request/:id/status`)
  - [x] Síndico aprova → `OPEN` → `PENDING`
  - [x] Síndico rejeita → `OPEN` → `CANCELED`
  - [x] Worker inicia execução → `APPROVED` → `IN_PROGRESS`
  - [x] Worker conclui → `IN_PROGRESS` → `VALIDATING`
  - [x] Síndico valida → `VALIDATING` → `COMPLETED`
  - [x] Síndico pede ajuste → `VALIDATING` → `ADJUSTING`
  - [x] Admin pode transitar entre todos os status
  - [x] Validação de transições inválidas por papel (`ForbiddenException`)
- [x] Popular `StatusHistory` a cada mudança de status
- [x] Proteger rotas com JWT + guards de papel
- [x] Documentar endpoints com Swagger
- [x] DTOs com validação (class-validator)
- [x] Testes unitários completos (controller + service)

---

## 🟡 Fase 3 — Orçamento e Execução

- [ ] Criar módulo/endpoints de orçamento (`Budget`)
  - [ ] Worker lança orçamento (`POST /request/:id/budgets`)
  - [ ] Listar orçamentos de uma solicitação (`GET /request/:id/budgets`)
  - [ ] Síndico aprova orçamento → status: `BUDGETING` → `APPROVED`
  - [ ] Síndico recusa orçamento → status permanece `BUDGETING`
- [ ] Fluxo de execução
  - [ ] Worker inicia serviço → `APPROVED` → `IN_PROGRESS`
  - [ ] Worker marca como concluído → `IN_PROGRESS` → `VALIDATING`
  - [ ] Síndico valida → `VALIDATING` → `COMPLETED`
  - [ ] Síndico reprova → `VALIDATING` → `ADJUSTING` → `BUDGETING`
- [ ] Morador avalia serviço concluído (`POST /request/:id/rating`)

> **Estado real em 2026-09-27:** `Budget` e `Rating` existem **só no schema Prisma** (com cascade delete em `Request`), mas **não há módulo, controller, DTO nem UI**. As transições `BUDGETING`/`ADJUSTING` existem no enum `RequestStatus` e no state machine (`request-state-machine.ts`) — é o fluxo de execução da Fase 2 que já cobre `APPROVED → IN_PROGRESS → VALIDATING → COMPLETED/ADJUSTING` **sem** a etapa de orçamento. Rastro de decisão: `docs/operations/PRODUCTION_READINESS.md` (M3).

---

## 🟢 Fase 4 — Fora do MVP (backlog)

- [x] Upload de anexos (imagens) por etapa do fluxo
- [x] Upload de avatar do usuário
- [x] Página de perfil do usuário (edição de nome + avatar)
- [x] Storage Service (Strategy pattern: S3/MinIO + Local)
- [x] Exclusão de solicitações com cascade delete
- [ ] Notificações em tempo real (WebSocket / Push Notification)
- [ ] Exportação de solicitações em PDF (individual)
- [ ] Exportação de relatório em Excel (síndico)
- [ ] Emissão de nota fiscal pelo prestador
- [ ] Bloco de notas privado para síndicos
- [ ] Regra de assembléia para solicitações de alto valor
- [ ] Aplicativo mobile (`apps/mobile`)
- [ ] Sistema de permissão de empresas por condomínio

---

## 🔒 Produção (audit — ver `../operations/PRODUCTION_READINESS.md`)

> Auditoria de 2026-07-27. Confirmada em 2026-09-27, com as ressalvas marcadas ³.

- [x] Helmet (security headers)
- [x] Rate limiting global (APP_GUARD)
- [x] Swagger condicional (SWAGGER_ENABLED)
- [x] ~~JWT_SECRET~~ → hoje `SUPABASE_JWT_SECRET` é obrigatório (validação por JWKS + fallback HS256) ³
- [x] Dockerfiles multi-stage (API + Web)
- [x] Docker Compose (MinIO + API + Web) ³
- [x] Cookie HttpOnly + SameSite para JWT
- [x] Auth para /uploads (validação de assinatura do token antes do static)
- [x] Global exception filter (AllExceptionsFilter)
- [x] DB indexes (Request, Attachment, StatusHistory, User, Budget)
- [x] ~~JWT_EXPIRES_IN~~ → expiração passou a ser gerenciada pelo GoTrue ³
- [ ] Password strength validation (regex: 8+ chars, upper+lower+digit) ³
- [x] Healthcheck endpoint (`/health` com DB check; `pg_isready` não é usado)
- [x] Graceful shutdown (enableShutdownHooks)
- [ ] JWT secret weak validation (startup check ≥32 chars) ³
- [x] Generic error messages (anti user-enumeration)
- [x] File type validation via magic bytes (shared utility)
- [x] Status transition rate limit (5 req/min per IP)
- [x] Optimistic locking (updatedAt version check)
- [x] Structured audit log (REQUEST_CREATED, STATUS_CHANGE events)
- [x] Structured logging (log levels per env)
- [x] CORS whitelist (multiple origins via comma)
- [x] Stale request cleanup (daily cron auto-cancels OPEN > 30d)

³ **Ressalva (2026-09-27).** Três itens acima estavam marcados `[x]` sem corresponder ao código:
- **Compose sem PostgreSQL** — o `docker-compose.yaml` tem MinIO, API e Web; o banco local é a stack do Supabase CLI (`supabase start`, porta 54322). A description original dizia "PostgreSQL + MinIO + API + Web".
- **Validação de 32 chars** — nunca implementada. Não há `config/env.validation.ts`: as variáveis são lidas sob demanda via `ConfigService.getOrThrow()` (presença, não formato). Registrado como pendência **M1** em `../operations/PRODUCTION_READINESS.md`.
- **Regex de força de senha** — nunca existiu na aplicação; a política de senha é do GoTrue (`supabase/config.toml`), não do app.

## 📊 Estilo do documento

- **Aprovação de acesso** (morador pede acesso ao condomínio, síndico aprova) e **multi-condomínio** foram entregues depois do MVP e **não** constam neste checklist. Ver [`MULTI_CONDOMINIUM_PLAN.md`](MULTI_CONDOMINIUM_PLAN.md).
- **PWA** (service worker, manifesto, offline) está planejado e não implementado. Ver [`PWA_IMPLEMENTATION_PLAN.md`](PWA_IMPLEMENTATION_PLAN.md).
