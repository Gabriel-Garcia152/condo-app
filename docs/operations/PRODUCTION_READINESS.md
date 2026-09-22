# Production Readiness Audit

Audit report for the Condo Garcia — items identified, fixes applied, and remaining work.

**Audit date:** 2026-07-27
**Status:** 6 critical + 6 high + 7 medium + 5 low items fixed — **production-ready for MVP**
**Last updated:** 2026-09-13 (Supabase Auth migration)

---

## Completed Fixes

> Nota 2026-09-13: a autenticação foi migrada de JWT próprio (bcrypt + `@nestjs/jwt`) para
> **Supabase Auth (GoTrue)**. Itens marcados com "⟳" foram revalidados/adaptados nessa migração.

### 1. Helmet Security Headers

| | |
|---|---|
| **Severity** | CRITICAL |
| **File** | `apps/api/src/main.ts` |
| **Package** | `helmet` (v8.x) |

`app.use(helmet())` added before CORS and static file middleware. Applies:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Strict-Transport-Security` (1 year, includeSubDomains)
- `X-XSS-Protection: 0`
- `Content-Security-Policy` (default)
- `X-DNS-Prefetch-Control: off`
- `Referrer-Policy: strict-origin-when-cross-origin`

### 2. JWT_SECRET Mandatory ⟳

| | |
|---|---|
| **Severity** | CRITICAL |
| **Files** | `apps/api/.env.example`, `apps/api/src/modules/auth/supabase/jwt-verifier.service.ts` |

- **Antes:** `auth.module.ts` exigia `JWT_SECRET` local (efêmero, emitido pelo app).
- **Depois (Supabase):** `SUPABASE_JWT_SECRET` é lido com `getOrThrow` em `JwtVerifierService`
  como **fallback HS256** da validação por JWKS (`/auth/v1/.well-known/jwks.json`). O app não
  sobe sem `SUPABASE_URL` + `SUPABASE_JWT_SECRET`.
- `.env.example` documenta como obter as 4 vars do `supabase status -o env`.

### 3. Global Rate Limiting

| | |
|---|---|
| **Severity** | CRITICAL |
| **File** | `apps/api/src/app.module.ts` |

`APP_GUARD` registered with `ThrottlerGuard` — now protects **all** endpoints without per-handler decorators.

| Window | Limit |
|--------|-------|
| short | 3 req / 1s |
| long | 20 req / 60s |

Redundant `@UseGuards(ThrottlerGuard)` removed from `auth.controller.ts`.
Status transitions have per-handler `@Throttle({ default: { limit: 5, ttl: 60000 } })`.

### 4. Swagger Gated

| | |
|---|---|
| **Severity** | CRITICAL |
| **File** | `apps/api/src/main.ts` |

Swagger UI only enabled when `SWAGGER_ENABLED=true`. Default is `false`. Added `.addBearerAuth()` for token-authenticated testing in dev.

### 5. Dockerfiles (API + Web)

| | |
|---|---|
| **Severity** | CRITICAL |
| **Files** | `apps/api/Dockerfile`, `apps/web/Dockerfile` |

**API** — Multi-stage (node:22-alpine):
- Builder: `npm ci` → shared-types build → prisma generate → nest build
- Production: `npm ci --omit=dev` → copies dist + prisma client
- Non-root user (`appuser:1001`)
- `uploads/` directory created with correct ownership

**Web** — Multi-stage (node:22-alpine):
- Builder: `npm ci` → shared-types build → next build
- Production: copies `.next/standalone` + `.next/static` + `public`
- Non-root user (`appuser:1001`)
- `next.config.ts` updated: `output: "standalone"`, `poweredByHeader: false`

`.dockerignore` files added for API, web, and root.

### 6. Docker Compose (API + Web Services)

| | |
|---|---|
| **Severity** | CRITICAL |
| **File** | `docker-compose.yaml` |

Services `api` and `web` added with:
- `SUPABASE_URL: ${SUPABASE_URL:?Defina SUPABASE_URL}` e demais `SUPABASE_*` — falha se ausentes (prod)
- API depends on minio (healthcheck) e alcança o Supabase do host via `host.docker.internal:54322`
- Web depends on api
- Dedicated `uploads_data` volume
- All secrets via environment variables (not hardcoded)
- `minio-init` creates bucket `condo-app` automatically
- PostgreSQL healthcheck via `pg_isready`

### 7. JWT_EXPIRES_IN from env ⟳

| | |
|---|---|
| **Severity** | HIGH |
| **File** | `apps/api/src/modules/auth/supabase/jwt-verifier.service.ts` |

- **Antes:** `JWT_EXPIRES_IN` via `configService.getOrThrow` no backend.
- **Depois (Supabase):** expiração do token é controlada pelo GoTrue em `config.toml`
  (`auth.jwt_expiry = 3600`). O backend valida o `exp` do JWT via JWKS/HS256; não há
  `JWT_EXPIRES_IN` no código. Dois cookies de sessão: `auth-token` (1h) + `auth-refresh-token`
  (30 dias).

### 8. Cookie HttpOnly + SameSite for JWT ⟳

| | |
|---|---|
| **Severity** | HIGH |
| **Files** | `apps/api/src/modules/auth/auth.controller.ts`, `apps/api/src/modules/auth/strategies/jwt.strategy.ts`, `apps/web/lib/axios.ts`, `apps/web/providers/auth-context.tsx` |

**Backend (Supabase Auth):**
- `auth.controller.ts` define **dois cookies** via `setAuthCookies`: `auth-token` (access token
  Supabase, 1h) e `auth-refresh-token` (refresh token, 30d) — ambos `httpOnly`,
  `secure`, `sameSite`, `path: '/'`
- `POST /auth/logout` limpa os dois cookies via `clearAuthCookies`
- `jwt.strategy.ts` lê `auth-token` do cookie primeiro, com fallback para `Authorization: Bearer`
  (compatibilidade Swagger/API); valida o token via JWKS + fallback HS256 (`aud='authenticated'`,
  `iss` do projeto, leeway de `exp`)
- `POST /auth/refresh` rotação de refresh token — re-setando os dois cookies

**Frontend:**
- `lib/axios.ts` envia `withCredentials: true`; interceptor de 401 tenta `POST /auth/refresh`
  antes do logout, com **fila (promise lock)** para requests concorrentes
- `auth-context.tsx` chama `GET /users/me` no mount (cookie); sem `localStorage` com tokens
- `services/auth.ts` chama `POST /auth/logout` para limpar os cookies no servidor

### 9. /uploads Auth ⟳

| | |
|---|---|
| **Severity** | HIGH |
| **File** | `apps/api/src/main.ts` |

JWT validation middleware runs **before** `express.static('/uploads')`. Verifies `auth-token` cookie or `Authorization` header.

**Depois (Supabase):** a validação agora é assinatura matemática do **access token do Supabase**
via JWKS (`/auth/v1/.well-known/jwks.json`) com fallback HS256 (`SUPABASE_JWT_SECRET`), checando
`aud`/`iss` — **sem round-trip ao banco** e sem consulta a `public.users`. Retorna 401 se ausente/inválido.

### 10. Global Exception Filter

| | |
|---|---|
| **Severity** | HIGH |
| **File** | `apps/api/src/common/filters/all-exceptions.filter.ts` |

`AllExceptionsFilter` registered globally via `APP_FILTER`. In production returns `{statusCode, message, timestamp, path}` only — no stack trace. In development includes `trace` and `stack`. 5xx errors logged via `Logger.error`.

### 11. DB Indexes

| | |
|---|---|
| **Severity** | HIGH |
| **File** | `apps/api/prisma/schema.prisma`, migration `20260727132704_add_indexes` |

10 `@@index` directives added:
- `User(condominiumId, companyId)`
- `Request(condominiumId, requesterId, status, createdAt)`
- `Budget(requestId, workerId)`
- `StatusHistory(requestId)`
- `Attachment(requestId)`

### 12. N+1 in findAll

| | |
|---|---|
| **Severity** | HIGH |
| **File** | `apps/api/src/modules/request/request.service.ts` |

`history: true` removed from `findAll` and `create` queries — no longer loads all `StatusHistory` rows per request in list view. `findOne` and `updateStatus` keep the include for detail page.

### 13. JWT Secret Validation ⟳

| | |
|---|---|
| **Severity** | MEDIUM |
| **File** | `apps/api/src/main.ts` |

`validateJwtSecret()` → renomeada para validação Supabase: `SUPABASE_URL` exigindo HTTPS em
produção (`normalizeUrl` em `supabase.providers.ts`) e `SUPABASE_JWT_SECRET` mínimo de 32 chars
(fail-fast no boot). A validação do token em si passa por JWKS; o segredo é apenas o fallback HS256.

### 14. Password Strength Validation ⟳

| | |
|---|---|
| **Severity** | MEDIUM |
| **File** | `apps/api/src/modules/users/dto/create-user.dto.ts` |

`@Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/)` mantido nos DTOs (defesa em camada NestJS).
A validação efetiva agora também é feita pelo **GoTrue** no `signup` (`minimum_password_length`
em `config.toml`), já que o hash de senha vive apenas em `auth.users`.

### 15. Generic Error Messages ⟳

| | |
|---|---|
| **Severity** | MEDIUM |
| **Files** | `apps/api/src/modules/auth/auth.service.ts`, `apps/api/src/modules/users/users.service.ts` |

User enumeration removed:
- Duplicate email no registro: "Dados inválidos ou já utilizados" (mapeia o erro "already registered" do GoTrue)
- Invalid credentials: "Credenciais inválidas"
- O GoTrue nunca é exposto cru nas respostas — os erros passam pelo mapeamento do `AuthService`.

### 16. Supabase Auth — Identity Provider (novo, 2026-09-13)

| | |
|---|---|
| **Severity** | CRITICAL |
| **Files** | `apps/api/src/modules/auth/supabase/*`, `apps/api/src/modules/auth/`, `apps/web/services/auth.ts`, `apps/web/src/app/auth/*` |

Registro, login, refresh, verificação de e-mail, reenvio e reset/recovery delegados ao **GoTrue**:
- **Dois clients**: anon (register/login/refresh/verify/resend) e service role (ops admin: seed,
  `auth.admin.updateUserById`, `createUser`)
- **Confirm email ligado** (`enable_confirmations`): `signUp` não abre sessão; resposta tem estado
  "verifique seu e-mail"; rotas `/auth/callback`, `/forgot-password`, `/reset-password`
- **Triggers** (`public.handle_new_user`/`handle_auth_user_update`) sincronizam
  `auth.users → public.users` (cria `User` + `CondominiumMembership(PENDING)` atômicos;
  reflete `email_confirmed_at → emailVerified`)
- **Sincronização pós-signup**: `User` é criado pelo trigger com papel default; roles
  SYNDIC/ADMIN/WORKER, `companyId` e memberships APPROVED via seed/`updateAccess`
- Reenvio de confirmação: `POST /auth/resend-confirmation` (com rate limit do GoTrue)

### 17. File Type Validation (Magic Bytes)

| | |
|---|---|
| **Severity** | MEDIUM |
| **File** | `apps/api/src/common/utils/file-type.util.ts` |

Shared utility `isAllowedImage(buffer)` validates actual file content via magic bytes, not just MIME type. Supported formats: JPEG, PNG, GIF, WebP, BMP, TIFF, HEIC/HEIF. Used in `attachment.service.create()` and `users.service.updateAvatar()`. Old inline `isValidImageBuffer` removed.

### 18. Status Transition Rate Limit

| | |
|---|---|
| **Severity** | MEDIUM |
| **File** | `apps/api/src/modules/request/request.controller.ts` |

`@Throttle({ default: { limit: 5, ttl: 60000 } })` on `PATCH /requests/:id/status` — max 5 status changes per minute per IP, beyond global throttle.

### 19. Optimistic Locking

| | |
|---|---|
| **Severity** | MEDIUM |
| **File** | `apps/api/src/modules/request/request.service.ts` |

`updateStatus` uses `updateMany` with `where: { id, updatedAt: previousUpdatedAt }`. If `count === 0`, throws `ConflictException('Concorrent: status foi modificado por outro usuário. Recarregue a página.')`. Uses `$transaction` for atomicity: `[updateMany, statusHistory.create, findUnique]`.

### 20. Structured Audit Log

| | |
|---|---|
| **Severity** | MEDIUM |
| **File** | `apps/api/src/modules/request/request.service.ts` |

`Logger` added to `RequestService`. JSON events:
- `REQUEST_CREATED` — `{ requestId, userId, condominiumId, timestamp }`
- `STATUS_CHANGE` — `{ requestId, userId, userRole, condominiumId, from, to, timestamp }`

### 21. Healthcheck Endpoint

| | |
|---|---|
| **Severity** | LOW |
| **File** | `apps/api/src/app.controller.ts` |

`GET /health` — verifies DB connectivity via `SELECT 1`. Returns:
- `{ status: 'ok', timestamp, checks: { database: 'ok' } }` — 200
- `{ status: 'degraded', timestamp, checks: { database: 'error' } }` — 503

Swagger docs with `@ApiResponse` for 200 and 503. Auto-registered as container healthcheck in `docker-compose.yaml`.

### 22. Graceful Shutdown

| | |
|---|---|
| **Severity** | LOW |
| **File** | `apps/api/src/main.ts` |

`app.enableShutdownHooks()` — NestJS captures SIGTERM/SIGINT, executes `app.close()` (disconnects Prisma, flushes logs). Essential for Docker containers where PID 1 receives shutdown signals.

### 23. Structured Logging

| | |
|---|---|
| **Severity** | LOW |
| **File** | `apps/api/src/main.ts` |

Log levels configured via `NODE_ENV`:
- **Production:** `['error', 'warn', 'log']` (no debug/verbose noise)
- **Development:** `['error', 'warn', 'log', 'debug', 'verbose']`

NestJS uses JSON format in production by default.

### 24. CORS Whitelist

| | |
|---|---|
| **Severity** | LOW |
| **File** | `apps/api/src/main.ts` |

`CORS_ORIGIN` supports multiple origins separated by commas:
```env
CORS_ORIGIN="http://localhost:3001,https://app.condo.com"
```
Single origin continues to work (passed as string instead of array).

### 25. Stale Request Cleanup

| | |
|---|---|
| **Severity** | LOW |
| **File** | `apps/api/src/modules/request/stale-request-cleanup.service.ts` |

`StaleRequestCleanupService` with `@Cron(CronExpression.EVERY_DAY_AT_3AM)`:
- Auto-cancels `OPEN` requests older than `STALE_REQUEST_DAYS` (default: 30 days)
- Structured log event: `STALE_REQUESTS_CLEANUP` with `{ closedCount, cutoffDate, staleDays, timestamp }`
- `@nestjs/schedule` added as dependency; `ScheduleModule.forRoot()` in `AppModule`

---

## Remaining Items

### LOW Priority

| # | Item | Description |
|---|------|-------------|
| L7 | **2FA** | No two-factor authentication for sensitive operations. |

> ~~L6 Email verification~~ — **resolvido em 2026-09-13**: confirm email ligado no GoTrue
> (`enable_confirmations`), com verificação por link/OTP nas rotas `/auth/callback`.

---

## Architecture Notes

### Middleware Chain Order (main.ts)

```
helmet → uploadAuthMiddleware (/uploads) → express.static(/uploads) → CORS → ValidationPipe → Swagger (if enabled)
```

### Rate Limiting

Global `APP_GUARD` applies to all routes (short: 3 req/s, long: 20 req/min).
Status transitions: per-handler limit of 5 req/min on `PATCH /requests/:id/status`.
Auth endpoints: per-handler overrides (5 req/60s, block 300s).

### Auth Flow (Supabase / GoTrue)

1. `POST /auth/register` → `auth.signUp` (client anon) → cria usuário em `auth.users`; trigger
   `on_auth_user_created` insere `public.users` + `CondominiumMembership(PENDING)`;
   GoTrue envia e-mail de confirmação → estado "verifique seu e-mail" na UI
2. Confirmação: link no e-mail → `/auth/callback` (troca token/OTP) → `emailVerified` sincronizado
   pelo trigger `on_auth_user_updated`
3. `POST /auth/login` → `signInWithPassword` → cookies `auth-token` (1h) + `auth-refresh-token` (30d)
4. `POST /auth/refresh` → rotaciona refresh token e re-seta os dois cookies
5. `JwtStrategy` valida o access token por **JWKS com fallback HS256**; carrega usuário do Prisma
   por `sub`; checa `isActive` + membership
6. `POST /auth/logout` → limpa os dois cookies
7. Senha: "Esqueceu a senha?" no login → `/forgot-password` → e-mail com link →
   `/reset-password` (valida OTP `recovery` antes de `auth.admin.updateUserById({ password })`)

### Upload Security

JWT validation middleware runs before `express.static`. Cookie or Bearer token required for
`/uploads/*` paths. Valida a assinatura do access token do Supabase via JWKS (fallback HS256)
sem round-trip ao banco.

### Optimistic Locking

Status transitions compare `updatedAt` timestamp atomically via `updateMany`. On conflict (`count === 0`), throws `ConflictException`.

### File Validation

1. MIME type check (must start with `image/`)
2. Magic byte validation via `isAllowedImage()` — supports JPEG, PNG, GIF, WebP, BMP, TIFF, HEIC/HEIF
3. Size limit: 5MB attachments, 2MB avatars (client + server)

### Database

- **Produção:** Supabase PostgreSQL (managed). **Desenvolvimento:** Supabase stack local
  (`supabase start`), porta 54322. Prisma migrações idênticas nos dois ambientes.
- **Auth:** `auth.users` (GoTrue) é a fonte de identidade; `public.users` é sincronizado por
  triggers (`handle_new_user`/`handle_auth_user_update`) versionados como migração Prisma (SQL cru).
- `User.passwordHash` **não existe** — hash de senha só em `auth.users`.
- Veja `../plans/SUPABASE_AUTH_MIGRATION_PLAN.md` (Anexo A — SQL dos triggers) e
  `../adr/0003-supabase-auth-migration.md`.

### Docker

```bash
# Dev (infra + app) — Supabase separado
supabase start                     # GoTrue + Postgres locais (54321/54322, email no 54324)
docker compose up -d minio api web

# Produção (Supabase cloud + MinIO)
docker compose -f docker-compose.yaml -f docker-compose.prod.yaml up -d --build

# Migrations no Supabase (local ou cloud)
DATABASE_URL="<supabase-connection-string>" npx prisma migrate deploy

# Seed de dev (cria usuários em auth.users via service role)
DATABASE_URL=... SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
  npm run -w @condo-app/api prisma:seed
```

### Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | — | PostgreSQL connection string ([Supabase format](https://supabase.com/docs/guides/database/connecting-to-postgres)) |
| `SUPABASE_URL` | Yes | — | Project URL (ex.: `http://127.0.0.1:54321` local) — **NUNCA** a Data API (…/rest/v1); sem path |
| `SUPABASE_ANON_KEY` | Yes | — | Anon key (register/login/refresh/verify/resend) |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | — | Service role key (ops admin: seed, updateUserById) |
| `SUPABASE_JWT_SECRET` | Yes | — | JWT secret do projeto (fallback HS256 p/ validação por JWKS; mínimo 32 chars) |
| `WEB_APP_URL` | No | `http://localhost:3001` | URL pública do web (link de confirmação/recuperação no e-mail) |
| `STORAGE_DRIVER` | No | `s3` | `s3` or `local` |
| `CORS_ORIGIN` | Yes | — | Comma-separated origins |
| `SWAGGER_ENABLED` | No | `false` | Enable Swagger UI |
| `STALE_REQUEST_DAYS` | No | `30` | Days before auto-cancel |

> `JWT_SECRET`/`JWT_EXPIRES_IN` (legados) foram **removidos** no cutover — não existem mais.

### Gotchas de operação (Supabase Auth)

- `SUPABASE_URL` na API deve ser a **Project URL** (`https://<ref>.supabase.co`), sem sufixo como `/rest/v1`. A API valida o path no boot (fail-fast). Um sufixo errado faz o `signUp` morrer no PostgREST (`PGRST125 invalid path`) e o erro virava 409 "e-mail já cadastrado" mascarado.
- Os templates de e-mail em `supabase/templates/` usam **links fixos** com `{{ .SiteURL }}` (não `{{ .RedirectTo }}`, que resoluve para a raiz do site): confirmação → `/auth/callback?...&type=email`, recuperação → `/reset-password?...&type=recovery`. Mantenha-os sincronizados com o conteúdo colado em Authentication → Emails (dashboard).
- Confirmação de e-mail depende de SMTP. No plano free o e-mail usa o SMTP padrão do Supabase (com assinatura/limite); custom SMTP (Resend etc.) é opcional. Sem ele, o e-mail não sai e o cadastro fica preso em "aguardando confirmação".
- `WEB_APP_URL` da API (Render) deve apontar para a web (ex.: `https://condo-app-web-delta.vercel.app`); usado como `emailRedirectTo`.
- `prisma migrate reset`/`db push` **não** limpa `AUTH_USERS`: emails já cadastrados no GoTrue continuam como "already registered". Para limpar, use o painel (Authentication → Users) ou o admin SDK.

---

## Test Coverage

- **22 suites / 236 tests** (API) + **8 suites / 72 tests** (Web) — all passing
- Covers: auth (Supabase/GoTrue mocks), users, condominium, request, attachment, storage
- StorageService facade mocked in user/avatar tests
- Attachment tests cover CRUD + access validation + file type rejection
- Request tests cover optimistic locking (ConflictException) + audit logging
- CI roda a suíte completa contra stack Supabase local limpo (`supabase start` → migrate → tests)

---

## Changelog

| Date | Items |
|------|-------|
| 2026-07-27 | Initial audit: 6 CRITICAL items fixed (Helmet, JWT_SECRET, Rate Limiting, Swagger, Dockerfiles, Docker Compose) |
| 2026-07-27 | H1-H6: JWT_EXPIRES_IN env, Cookie HttpOnly, /uploads auth, Exception filter, DB indexes, N+1 fix |
| 2026-07-27 | M1-M7: Password validation, error messages, file magic bytes, status rate limit, optimistic locking, audit log |
| 2026-07-27 | L1-L5: Healthcheck, graceful shutdown, structured logging, CORS whitelist, stale request cleanup |
| 2026-07-27 | ADR-0001: Supabase PostgreSQL + MinIO Storage — database swap for production (zero code changes) |
| 2026-09-13 | Migração de identidade para Supabase Auth: JWT próprio/bcrypt → GoTrue (JWKS+HS256, dois cookies httpOnly, confirm email, refresh thread, recovery/reset, resend-confirmation, triggers auth→public, seed via service role). Legados `JWT_SECRET*`/`bcrypt`/`@nestjs/jwt` removidos. L6 (email verification) resolvido. |
| 2026-09-14 | Fix fluxo de confirmação em produção: templates com link fixo `{{ .SiteURL }}/auth/callback` (`type=email`) e `reset-password` (`type=recovery`); register passa a expor o erro real do GoTrue (400 em vez de 409 genérico); login distingue "e-mail não confirmado"; boot valida `SUPABASE_URL` sem path; callback redireciona para o painel. |
