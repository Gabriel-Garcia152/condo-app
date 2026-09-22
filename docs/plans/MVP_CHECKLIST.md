# ✅ Checklist MVP — Condo Garcia

## 🔴 Fase 1 — Fundação (bloqueante)

- [x] Corrigir `datasource` no `schema.prisma` (adicionar `url` do banco)
- [x] Conectar `PrismaService` nos módulos existentes (`users`, `condominium`, `request`)
- [x] Criar módulo de autenticação (`auth`) com JWT + bcrypt
  - [x] Endpoint de registro (`POST /auth/register`)
  - [x] Endpoint de login (`POST /auth/login`) retornando JWT
  - [x] Implementar `JwtStrategy` e `JwtAuthGuard`
- [x] Criar guards de role (`RolesGuard` + decorator `@Roles()`)
  - [x] Proteger rotas por papel: `RESIDENT`, `SYNDIC`, `WORKER`
- [x] Extrair `PasswordService` para centralizar hash/compare com bcrypt
- [x] Corrigir `CondominiumModule` — import explícito do `PrismaModule`
- [x] Corrigir `DELETE /condominium/:id` — adicionar `@HttpCode(NO_CONTENT)`
- [x] Corrigir `auth.controller.spec` — mockar `ThrottlerGuard`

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
  - [ ] Worker lança orçamento (`POST /requests/:id/budgets`)
  - [ ] Listar orçamentos de uma solicitação (`GET /requests/:id/budgets`)
  - [ ] Síndico aprova orçamento → status: `BUDGETING` → `APPROVED`
  - [ ] Síndico recusa orçamento → status permanece `BUDGETING`
- [ ] Fluxo de execução
  - [ ] Worker inicia serviço → `APPROVED` → `IN_PROGRESS`
  - [ ] Worker marca como concluído → `IN_PROGRESS` → `VALIDATING`
  - [ ] Síndico valida → `VALIDATING` → `COMPLETED`
  - [ ] Síndico reprova → `VALIDATING` → `ADJUSTING` → `BUDGETING`
- [ ] Morador avalia serviço concluído (`POST /requests/:id/rating`)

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

- [x] Helmet (security headers)
- [x] Rate limiting global (APP_GUARD)
- [x] Swagger condicional (SWAGGER_ENABLED)
- [x] JWT_SECRET obrigatório
- [x] Dockerfiles multi-stage (API + Web)
- [x] Docker Compose completo (PostgreSQL + MinIO + API + Web)
- [x] Cookie HttpOnly + SameSite para JWT
- [x] Auth para /uploads (JWT middleware antes de static)
- [x] Global exception filter (AllExceptionsFilter)
- [x] DB indexes (Request, Attachment, StatusHistory, User, Budget)
- [x] JWT_EXPIRES_IN via env (não hardcoded)
- [x] Password strength validation (regex: 8+ chars, upper+lower+digit)
- [x] Healthcheck endpoint (/health com DB check)
- [x] Graceful shutdown (enableShutdownHooks)
- [x] JWT secret weak validation (startup check ≥32 chars)
- [x] Generic error messages (anti user-enumeration)
- [x] File type validation via magic bytes (shared utility)
- [x] Status transition rate limit (5 req/min per IP)
- [x] Optimistic locking (updatedAt version check)
- [x] Structured audit log (REQUEST_CREATED, STATUS_CHANGE events)
- [x] Structured logging (log levels per env)
- [x] CORS whitelist (multiple origins via comma)
- [x] Stale request cleanup (daily cron auto-cancels OPEN > 30d)
