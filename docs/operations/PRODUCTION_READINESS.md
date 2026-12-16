# Production Readiness Audit

Audit report for the Condo Garcia — items identified, fixes applied, and remaining work.

**Audit date:** 2026-07-27
**Status:** 6 critical + 6 high + 7 medium + 5 low items fixed — **production-ready for MVP**
**Last updated:** 2026-10-08 (WORKER_FLOW: orçamentos, avaliação, bloqueios por prestador/empresa e cadastro de empresas)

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

### 2. SUPABASE_* Mandatory ⟳

| | |
|---|---|
| **Severity** | CRITICAL |
| **Files** | `apps/api/.env.example`, `apps/api/src/modules/auth/supabase/jwt-verifier.service.ts`, `apps/api/src/modules/auth/supabase/supabase.providers.ts` |

- **Antes:** `auth.module.ts` exigia `JWT_SECRET` local (efêmero, emitido pelo app).
- **Depois (Supabase):** `SUPABASE_URL` e `SUPABASE_JWT_SECRET` são lidos com `getOrThrow` em `JwtVerifierService` / `supabase.providers.ts`. O `SUPABASE_JWT_SECRET` é o **fallback HS256** da validação por JWKS (`/auth/v1/.well-known/jwks.json`); o app não sobe sem as duas variáveis.
- `.env.example` documenta como obter as 4 vars do `supabase status -o env`.
- **Não há validação de força/comprimento do secret** — apenas presença. Ver *Remaining Items* (M1).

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
| **Files** | `docker-compose.yaml`, `docker-compose.prod.yaml` |

Cinco serviços: `minio`, `minio-init`, `migrate`, `api`, `web`.
- **Não há serviço `postgres`** — o banco vem da stack Supabase (`supabase start`, porta 54322, alcançada via `host.docker.internal:54322` em dev; Supabase Cloud em prod)
- `migrate` roda `prisma migrate deploy`; o `api` depende da migração e de `minio-init` (`service_completed_successfully`)
- `minio-init` cria o bucket `condo-app` automaticamente
- MinIO usa `cgr.dev/chainguard/minio:latest`; o inicializador usa `cgr.dev/chainguard/minio-client:latest-dev`
- A imagem MinIO roda com UID/GID `65532`. Ao reutilizar um volume criado pelo container antigo, ajuste a propriedade uma vez (sem apagar os dados): `docker run --rm --user 0 --entrypoint /bin/sh -v condo-app_minio_data:/data cgr.dev/chainguard/minio-client:latest-dev -c 'chown -R 65532:65532 /data'`
- Como a imagem mínima não inclui `curl`, `minio-init` espera a API responder com `mc ready local`; a API depende da conclusão do inicializador
- Volume dedicado `uploads_data`
- `web` recebe `API_URL` como **build arg** (avaliado em build time pelo `next.config.ts`)
- **Segredos:** o compose de **dev** traz defaults inline para as `SUPABASE_*` (útil para `supabase start`); o override de **prod** (`docker-compose.prod.yaml`) troca tudo por `${VAR:?obrigatório}` e falha se alguma faltar
- `minio-init` espera o MinIO responder via `mc ready local` antes de criar o bucket; a API tem endpoint de health em `/health`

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
- `POST /auth/logout` revoga a sessão atual no GoTrue com escopo `local` e limpa os dois cookies
- `jwt.strategy.ts` lê `auth-token` do cookie primeiro, com fallback para `Authorization: Bearer`
  (compatibilidade Swagger/API); valida o token via JWKS + fallback HS256 (`aud='authenticated'`,
  `iss` do projeto, leeway de `exp`)
- `POST /auth/refresh` rotação de refresh token — re-setando os dois cookies

**Frontend:**
- `lib/axios.ts` envia `withCredentials: true`; interceptor de 401 tenta `POST /auth/refresh`
  antes do logout, com **fila (promise lock)** para requests concorrentes
- `auth-context.tsx` chama `GET /users/me` no mount (cookie); sem `localStorage` com tokens
- `services/auth.ts` chama `POST /auth/logout` para revogar a sessão atual e limpar os cookies

### 9. /uploads Auth ⟳

| | |
|---|---|
| **Severity** | HIGH |
| **File** | `apps/api/src/main.ts` |

**Atual (2026-10-27):** os arquivos locais só são servidos por URL HMAC com validade curta.
Anexos e avatares passam primeiro por rotas autenticadas da API; elas validam o acesso ao recurso
e redirecionam para URLs assinadas de até 15 minutos. O bucket S3/MinIO não recebe política de
leitura pública. Quando `STORAGE_DRIVER=s3`, o diretório local não é servido.

### 10. Global Exception Filter

| | |
|---|---|
| **Severity** | HIGH |
| **File** | `apps/api/src/common/filters/all-exceptions.filter.ts` |

`AllExceptionsFilter` registrado globalmente em `main.ts` via `app.useGlobalFilters(new AllExceptionsFilter())` (não via token `APP_FILTER`). Em produção retorna `{statusCode, message, timestamp, path}` — sem stack trace. Em desenvolvimento inclui `trace` e `stack`. Erros 5xx são logados via `Logger.error`.

### 11. DB Indexes

| | |
|---|---|
| **Severity** | HIGH |
| **Files** | `apps/api/prisma/schema.prisma`, migrations `20260727132704_add_indexes` e `20260805230009_add_condominium_membership` |

| **Files** | `apps/api/prisma/schema.prisma`, migrations `20260727132704_add_indexes`, `20260805230009_add_condominium_membership` e as migrações do WORKER_FLOW |

21 diretivas `@@index` no schema (+ 2 `@@unique` compostos):
- `User(condominiumId)`
- `CompanyMembership(companyId)`, `CompanyMembership(trade)`, `CompanyMembership(userId)` + `@@unique([userId, companyId])`
- `CondominiumRestriction(condominiumId)`, `CondominiumRestriction(companyId)`, `CondominiumRestriction(workerId)`
- `CondominiumMembership(condominiumId)`, `CondominiumMembership(status)` + `@@unique([userId, condominiumId])`
- `Request(condominiumId)`, `Request(requesterId)`, `Request(assignedWorkerId)`, `Request(status)`, `Request(createdAt)`
- `Budget(requestId)`, `Budget(workerId)`, `Budget(status)`
- `StatusHistory(requestId)`
- `Attachment(requestId)`
- `Rating(workerId)`, `Rating(authorId)`

> Não há mais `User(companyId)` — o vínculo do prestador com a empresa vive em `CompanyMembership`. Lista campo a campo em [`../reference/DATABASE.md`](../reference/DATABASE.md#índices).

### 12. N+1 in findAll

| | |
|---|---|
| **Severity** | HIGH |
| **File** | `apps/api/src/modules/request/request.service.ts` |

`history: true` removed from `findAll` and `create` queries — no longer loads all `StatusHistory` rows per request in list view. `findOne` and `updateStatus` keep the include for detail page.

### 13. SUPABASE_URL / HTTPS Validation ⟳

| | |
|---|---|
| **Severity** | MEDIUM |
| **Files** | `apps/api/src/main.ts`, `apps/api/src/modules/auth/supabase/supabase.providers.ts` |

O antigo `validateJwtSecret()` deu lugar a duas validações de boot:
- **`main.ts`**: em `NODE_ENV=production`, aborta (`logger.fatal` + `exit(1)`) se `SUPABASE_URL` não começar com `https://`
- **`supabase.providers.ts` → `normalizeUrl()`**: rejeita URL com path (tem que ser a Project URL, não a Data API `…/rest/v1`) e URL não-HTTPS em produção

A validação do token em si passa por JWKS; `SUPABASE_JWT_SECRET` é apenas o fallback HS256 e é exigido por `getOrThrow` (presença, não força).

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
  `auth.users → public.users` (cria só `User` no cadastro público; `CondominiumMembership(PENDING)` nasce no `join`;
  reflete `email_confirmed_at → emailVerified`)
- **Sincronização pós-signup**: `User` é criado pelo trigger com papel default; roles
  (`GlobalRole`/`CondominiumRole`, incl. `WORKER`) e vínculos (membership de condomínio e
  `CompanyMembership`) via seed/`updateAccess`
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

`@Throttle({ default: { limit: 5, ttl: 60000 } })` em `PATCH /request/:id/status` — máx. 5 mudanças de status por minuto por IP, acima do limite global. Também há overrides em `GET /condominium` (20/60s) e `POST /condominium/:id/join` (5/60s).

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

### 21. Healthcheck Endpoints

| | |
|---|---|
| **Severity** | LOW |
| **File** | `apps/api/src/app.controller.ts` |

Quatro endpoints:

| Rota | Comportamento |
|------|---------------|
| `GET /health/live` | Liveness. `{ status: 'ok', timestamp }` — **sem tocar o banco** |
| `GET /health` | Readiness. `SELECT 1` via Prisma → `{ status: 'ok', checks: { database: 'ok' } }` (200) ou `{ status: 'degraded', checks: { database: 'error' } }` (503) |
| `GET /health/ready` | Idêntico a `/health` |
| `GET /` | `Hello World!` (handler padrão do Nest, sem guard) |

Swagger documenta 200 e 503 via `@ApiResponse`.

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

### MEDIUM Priority

| # | Item | Description |
|---|------|-------------|
| M1 | **Validação de força do `SUPABASE_JWT_SECRET`** | Hoje só há `getOrThrow` (presença). A versão pré-cutover validava ≥32 chars no boot; a checagem não foi portada. Considerar exigir comprimento mínimo, já que é o segredo de fallback HS256. |
| M2 | **Orfãos no storage** | `DELETE /request/:id` apaga os registros `Attachment` mas não os objetos no MinIO. Não há job de limpeza. |
| M4 | **Sem e2e de browser no web** | A API tem e2e reais (Jest + Supertest e Newman) contra Supabase local, mas não há automação de navegação/UI: o Jest do web roda em `node`, sem `jsdom` ou Playwright. |
| M5 | **Sem error boundaries no Next** | Não existem `error.tsx`, `not-found.tsx` nem `loading.tsx` em `apps/web/src/app`. Uma exceção em renderização sobe para a tela de erro padrão do Next. |

### LOW Priority

| # | Item | Description |
|---|------|-------------|
| L7 | **2FA** | No two-factor authentication for sensitive operations. O GoTrue tem MFA configurável, mas `config.toml` o deixa desabilitado. |
| L8 | **Rate limit específico nos endpoints de auth** | Todos os endpoints de `/auth/*` são públicos e só herdam o limite global (3/s, 20/min). O GoTrue aplica o seu próprio rate limit, mas a camada API não. |
| L9 | **`WEB_APP_URL` ausente do `.env.example`** | `auth.service.ts` lê `WEB_APP_URL` (default `http://localhost:3001`) para montar os links de e-mail, mas a variável não está em `apps/api/.env.example` — só em `docker-compose.prod.yaml` como comentário. |

> ~~L6 Email verification~~ — **resolvido em 2026-09-13**: confirm email ligado no GoTrue
> (`enable_confirmations`), com verificação por link/OTP nas rotas `/auth/callback`.
>
> ~~L1–L5~~ (healthcheck, graceful shutdown, structured logging, CORS whitelist, stale cleanup) — concluídos em 2026-07-27, ver itens 21–25 acima.

---

## Architecture Notes

### Middleware Chain Order (main.ts)

```
AllExceptionsFilter (global)
  → helmet()
    → cookieParser()
      → createUploadAuthMiddleware em /uploads (somente driver local; valida HMAC e expiração)
        → express.static('/uploads') (somente driver local)
          → CORS (credentials: true, whitelist de CORS_ORIGIN)
            → ValidationPipe (whitelist, forbidNonWhitelisted, transform)
              → ThrottlerGuard (APP_GUARD) → JwtAuthGuard → RolesGuard
                → Swagger (se SWAGGER_ENABLED=true)
```

### Rate Limiting

Global `APP_GUARD` do `ThrottlerGuard` vale para todas as rotas (short: 3 req/s, long: 20 req/min).

Overrides por handler:

| Rota | Limite |
|------|--------|
| `GET /condominium` (público) | 20 req / 60s |
| `POST /condominium/:id/join` | 5 req / 60s |
| `PATCH /request/:id/status` | 5 req / 60s |
| `GET /attachments/:id/content`, `GET /users/:id/avatar` | 30 req/s e 120 req/min |

Os endpoints `/auth/*` **não** têm override próprio — ver *Remaining Items* (L8).

### Auth Flow (Supabase / GoTrue)

1. `POST /auth/register` → `auth.signUp` (client anon) com `{ name, email, password }` → cria usuário em `auth.users`; trigger
   `on_auth_user_created` insere `public.users` (sem condomínio/membership);
   GoTrue envia e-mail de confirmação → estado "verifique seu e-mail" na UI
2. Confirmação: link no e-mail → `/auth/callback` (troca token/OTP) → `emailVerified` sincronizado
   pelo trigger `on_auth_user_updated`
3. `POST /auth/login` → `signInWithPassword` → cookies `auth-token` (1h) + `auth-refresh-token` (30d). Sem vínculo, o painel oferece a busca e `POST /condominium/:id/join` (membership `PENDING`)
4. `POST /auth/refresh` → rotaciona refresh token e re-seta os dois cookies
5. `JwtStrategy` valida o access token por **JWKS com fallback HS256**; carrega usuário do Prisma
   por `sub`; checa `isActive` + membership
6. `POST /auth/logout` → chama `auth.admin.signOut(accessToken, 'local')` para revogar a sessão atual no GoTrue e limpa os dois cookies
7. Senha: "Esqueceu a senha?" no login → `/forgot-password` → e-mail com link →
   `/reset-password` (valida OTP `recovery` antes de `auth.admin.updateUserById({ password })`)

### Upload Security

Os endpoints de conteúdo de anexos e avatares exigem sessão e verificam a autorização antes de
emitir o redirect assinado. No driver local, `/uploads/*` valida a assinatura HMAC da URL e sua
expiração; no driver S3, o redirect usa uma URL pré-assinada pelo SDK.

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
| `SUPABASE_JWT_SECRET` | Yes | — | JWT secret do projeto (fallback HS256 p/ validação por JWKS). Validado por `getOrThrow` — presença, não força |
| `WEB_APP_URL` | No | `http://localhost:3001` | URL pública do web (link de confirmação/recuperação no e-mail). **Ausente de `apps/api/.env.example`** — ver L9 |
| `STORAGE_DRIVER` | No | `s3` | `s3` or `local` |
| `CORS_ORIGIN` | Yes | — | Comma-separated origins |
| `SWAGGER_ENABLED` | No | `false` | Enable Swagger UI (`/api`) |
| `STALE_REQUEST_DAYS` | No | `30` | Days before auto-cancel (`OPEN` only) |
| `PORT` | No | `3000` | Porta do servidor Nest |
| `NODE_ENV` | No | — | `production` ativa log levels restritos, shutdown hooks e exigir HTTPS em `SUPABASE_URL` |
| `MAX_FILE_SIZE` | No | `5242880` (5MB) | Limite de anexo |
| `AVATAR_MAX_FILE_SIZE` | No | `2097152` (2MB) | Limite de avatar |
| `S3_ENDPOINT` / `S3_PUBLIC_ENDPOINT` / `S3_REGION` / `S3_ACCESS_KEY` / `S3_SECRET_KEY` / `S3_BUCKET` / `S3_PUBLIC_URL` | Se `s3` | — | Endpoint interno, endpoint acessível pelo navegador para links assinados, credenciais e URL base legada |
| `LOCAL_PUBLIC_URL` / `UPLOAD_DIR` | Se `local` | `http://localhost:3000/uploads` / `./uploads` | Driver local |

> `JWT_SECRET`/`JWT_EXPIRES_IN` (legados) foram **removidos** no cutover — não existem mais.
> O `API_URL` do frontend é exclusivo do `apps/web` (build time); ver [`../../apps/web/README.md`](../../apps/web/README.md).

### Gotchas de operação (Supabase Auth)

- `SUPABASE_URL` na API deve ser a **Project URL** (`https://<ref>.supabase.co`), sem sufixo como `/rest/v1`. A API valida o path no boot (fail-fast). Um sufixo errado faz o `signUp` morrer no PostgREST (`PGRST125 invalid path`) e o erro virava 409 "e-mail já cadastrado" mascarado.
- Os templates de e-mail em `supabase/templates/` usam **links fixos** com `{{ .SiteURL }}` (não `{{ .RedirectTo }}`, que resoluve para a raiz do site): confirmação → `/auth/callback?...&type=email`, recuperação → `/reset-password?...&type=recovery`. Mantenha-os sincronizados com o conteúdo colado em Authentication → Emails (dashboard).
- Confirmação de e-mail depende de SMTP. No plano free o e-mail usa o SMTP padrão do Supabase (com assinatura/limite); custom SMTP (Resend etc.) é opcional. Sem ele, o e-mail não sai e o cadastro fica preso em "aguardando confirmação".
- `WEB_APP_URL` da API (Render) deve apontar para a web (ex.: `https://condo-app-web-delta.vercel.app`); usado como `emailRedirectTo`.
- `prisma migrate reset`/`db push` **não** limpa `AUTH_USERS`: emails já cadastrados no GoTrue continuam como "already registered". Para limpar, use o painel (Authentication → Users) ou o admin SDK.

---

## Test Coverage

| Camada | Suítes | Testes | Status | Comando (raiz) |
|--------|--------|--------|--------|----------------|
| Unitária — `apps/api` (Jest) | 46 | 568 | all passing | `npm run test -w @condo-app/api` |
| Unitária — `apps/web` (Jest) | 15 | 141 | all passing | `npm run test -w web` |
| Unitária — framework de automação (Jest) | 6 | 17 | all passing | `npm test -w @condo-app/automation-framework` |
| e2e — `apps/api` (Jest + Supertest) | 8 | 31 | executadas no CI | `npm run test:e2e` |
| e2e — coleção Postman (Newman) | 1 coleção, 8 etapas | — | executada no CI | `npm run test:newman` |

*Contagens verificadas em 2026-12-12; e2e apuradas dos 8 arquivos `apps/api/test/*.e2e-spec.ts`. Índice, comandos e pré-requisitos em [`docs/TESTING.md`](../TESTING.md) e no [README raiz](../../README.md#testes).*

### Cobertura unitária

| Workspace | Lines | Statements | Functions | Branches | Gate |
|-----------|------:|-----------:|----------:|---------:|------|
| `apps/api` | 90,88% | 90,01% | 91,07% | 81,23% | 81% (todos) |
| `apps/web` | 93,02% | 93,15% | 87,36% | 92,30% | — |

O gate da API é o `coverageThreshold` de `apps/api/package.json` — **81%** para
statements, branches, functions e lines — aplicado por `npm run test:cov:api` no
job `coverage` do CI. A web não define threshold. Medições de 2026-12-12 a partir
de `apps/api/coverage/coverage-summary.json` e
`apps/web/coverage/coverage-summary.json`.

Cobre: auth (Supabase/GoTrue mocks, JwtVerifier, JwtStrategy, RolesGuard), users, condominium, request, attachment, budget, rating, restriction, company, storage, filtro de access policy, magic bytes e filtro global de erros.
- StorageService facade mockado nos testes de usuário/avatar
- Testes de attachment cobrem CRUD + validação de acesso + rejeição por tipo
- Testes de request cobrem optimistic locking (`ConflictException`), FSM por papel e audit logging
- e2e cobrem health, auth/cookies, RBAC, usuários, condomínios/empresas e o fluxo completo de solicitações (anexos, orçamentos, execução, avaliação e bloqueios)
- CI: `supabase start` → `prisma migrate deploy` → seed → `npm run test` → `npm run test:e2e` → `npm run test:newman` (`.github/workflows/ci.yml`)

> Não há cobertura de componente/browser no web: o `jest.config.ts` usa `testEnvironment: "node"` e não há `jsdom` instalado. Ver *Remaining Items* (M4).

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
| 2026-09-27 | Revisão de consistência docs × código. Correções: `APP_FILTER` → `useGlobalFilters`; throttles por-handler listados corretamente (o de auth nunca existiu); rotas no plural → `/request` singular; removida a alegação de healthcheck `pg_isready` (não há serviço postgres); removida a alegação de check de 32 chars no secret (não implementado — registrado como M1); contagens de testes atualizadas (API 243, Web 76); `Remaining Items` expandido de 1 para 9 itens com lacunas reais (órfãos de storage, Budget/Rating sem superfície, ausência de e2e, error boundaries, logout sem revogação). |
| 2026-10-08 | WORKER_FLOW: orçamentos (`Budget`/`BudgetStatus`), avaliação (`Rating`), bloqueios por prestador/empresa (`CondominiumRestriction`), vínculo empresa↔prestador (`CompanyMembership`) e cadastro de empresas. Atalhos de status do síndico e reabrir `BUDGETING→OPEN` removidos. M3 (orçamento/avaliação sem superfície) resolvido; índice `User(companyId)` removido; 21 `@@index`; suítes API 29/404 e web 15/140. |
| 2026-10-27 | Logout agora revoga a sessão atual no GoTrue (`scope=local`), tenta renovar um access token expirado usando o refresh cookie e sempre limpa os cookies locais. |
| 2026-11-21 | Revisão das referências de testes: contagens atualizadas (API 30/415, web 15/141, e2e 5 suítes/24 casos + Newman), M4 reescrito como ausência de e2e de browser no web (as e2e de API existem), índice central em `docs/README.md#testes` e CI documentado com as três camadas. |
| 2026-12-07 | Revisão de consistência docs × código: contagens atualizadas (API 46/568, web 15/141, framework 6/17, e2e 8 suítes/31 casos + Newman), TCL7 (60/60 operações) e specs de cadastro por e-mail/avatar documentadas; endpoints de empresas, orçamentos, avaliação, bloqueios e memberships refletidos nos READMEs. |
| 2026-12-12 | Revisão das métricas de testes: contagens revalidadas (API 46/568, web 15/141, framework 6/17, e2e 8 suítes/31 casos + Newman), cobertura atual e gate de 81% documentados; o catálogo TCL passa a ignorar controllers `@ApiExcludeController` (ex.: `GET /metrics`, interno), mantendo TCL7 (60/60). |
