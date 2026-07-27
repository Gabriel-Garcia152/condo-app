# Production Readiness Audit

Audit report for the Condo App — items identified, fixes applied, and remaining work.

**Audit date:** 2026-07-27
**Status:** 6 critical + 6 high + 7 medium + 5 low items fixed — **production-ready for MVP**
**Last updated:** 2026-07-27

---

## Completed Fixes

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

### 2. JWT_SECRET Mandatory

| | |
|---|---|
| **Severity** | CRITICAL |
| **Files** | `apps/api/.env.example`, `apps/api/src/modules/auth/auth.module.ts` |

- `auth.module.ts` uses `configService.getOrThrow<string>('JWT_SECRET')` — app crashes on startup if undefined
- `.env.example` updated with generation command: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- Added `PORT`, `CORS_ORIGIN`, `SWAGGER_ENABLED` to example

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
- `JWT_SECRET: ${JWT_SECRET:?Defina JWT_SECRET no .env}` — fails if unset
- API depends on postgres + minio (healthchecks)
- Web depends on api
- Dedicated `uploads_data` volume
- All secrets via environment variables (not hardcoded)
- `minio-init` creates bucket `condo-app` automatically
- PostgreSQL healthcheck via `pg_isready`

### 7. JWT_EXPIRES_IN from env

| | |
|---|---|
| **Severity** | HIGH |
| **File** | `apps/api/src/modules/auth/auth.module.ts` |

`JWT_EXPIRES_IN` read via `configService.getOrThrow('JWT_EXPIRES_IN')` instead of hardcoded `'7d'`. App crashes on startup if undefined — must be set in `.env`.

### 8. Cookie HttpOnly + SameSite for JWT

| | |
|---|---|
| **Severity** | HIGH |
| **Files** | `apps/api/src/modules/auth/auth.controller.ts`, `apps/api/src/modules/auth/strategies/jwt.strategy.ts`, `apps/web/lib/axios.ts`, `apps/web/providers/auth-context.tsx` |

**Backend:**
- `auth.controller.ts` sets `auth-token` cookie on login/register: `res.cookie('auth-token', token, { httpOnly: true, secure: true, sameSite: 'none', path: '/' })`
- `POST /auth/logout` endpoint clears cookie via `res.clearCookie('auth-token', ...)`
- `jwt.strategy.ts` reads token from cookie first, falls back to `Authorization: Bearer` header (Swagger compatibility)

**Frontend:**
- `lib/axios.ts` sends `withCredentials: true` — no longer injects `Authorization` header manually
- `auth-context.tsx` calls `GET /users/me` on mount (cookie-based); no `localStorage` token storage
- `services/auth.ts` calls `POST /auth/logout` to clear server-side cookie

### 9. /uploads Auth

| | |
|---|---|
| **Severity** | HIGH |
| **File** | `apps/api/src/main.ts` |

JWT validation middleware runs **before** `express.static('/uploads')`. Verifies `auth-token` cookie or `Authorization` header. Returns 401 if missing/invalid. Authenticated users access files normally; unauthenticated requests are rejected.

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

### 13. JWT Secret Validation

| | |
|---|---|
| **Severity** | MEDIUM |
| **File** | `apps/api/src/main.ts` |

`validateJwtSecret()` called in `bootstrap()` before `app.listen()`. Rejects secrets shorter than 32 characters or matching common defaults (`change_me`, `supersecret`, etc.). Logs `logger.fatal(...)` and calls `process.exit(1)` on failure.

### 14. Password Strength Validation

| | |
|---|---|
| **Severity** | MEDIUM |
| **File** | `apps/api/src/modules/users/dto/create-user.dto.ts` |

`@MinLength(6)` replaced with `@Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/)` — requires minimum 8 characters with at least one uppercase letter, one lowercase letter, and one digit.

### 15. Generic Error Messages

| | |
|---|---|
| **Severity** | MEDIUM |
| **Files** | `apps/api/src/modules/auth/auth.service.ts`, `apps/api/src/modules/users/users.service.ts` |

User enumeration removed:
- Duplicate email: "E-mail já cadastrado" → "Dados inválidos ou já utilizados"
- Invalid credentials: already consistent ("Credenciais inválidas")

### 16. File Type Validation (Magic Bytes)

| | |
|---|---|
| **Severity** | MEDIUM |
| **File** | `apps/api/src/common/utils/file-type.util.ts` |

Shared utility `isAllowedImage(buffer)` validates actual file content via magic bytes, not just MIME type. Supported formats: JPEG, PNG, GIF, WebP, BMP, TIFF, HEIC/HEIF. Used in `attachment.service.create()` and `users.service.updateAvatar()`. Old inline `isValidImageBuffer` removed.

### 17. Status Transition Rate Limit

| | |
|---|---|
| **Severity** | MEDIUM |
| **File** | `apps/api/src/modules/request/request.controller.ts` |

`@Throttle({ default: { limit: 5, ttl: 60000 } })` on `PATCH /requests/:id/status` — max 5 status changes per minute per IP, beyond global throttle.

### 18. Optimistic Locking

| | |
|---|---|
| **Severity** | MEDIUM |
| **File** | `apps/api/src/modules/request/request.service.ts` |

`updateStatus` uses `updateMany` with `where: { id, updatedAt: previousUpdatedAt }`. If `count === 0`, throws `ConflictException('Concorrent: status foi modificado por outro usuário. Recarregue a página.')`. Uses `$transaction` for atomicity: `[updateMany, statusHistory.create, findUnique]`.

### 19. Structured Audit Log

| | |
|---|---|
| **Severity** | MEDIUM |
| **File** | `apps/api/src/modules/request/request.service.ts` |

`Logger` added to `RequestService`. JSON events:
- `REQUEST_CREATED` — `{ requestId, userId, condominiumId, timestamp }`
- `STATUS_CHANGE` — `{ requestId, userId, userRole, condominiumId, from, to, timestamp }`

### 20. Healthcheck Endpoint

| | |
|---|---|
| **Severity** | LOW |
| **File** | `apps/api/src/app.controller.ts` |

`GET /health` — verifies DB connectivity via `SELECT 1`. Returns:
- `{ status: 'ok', timestamp, checks: { database: 'ok' } }` — 200
- `{ status: 'degraded', timestamp, checks: { database: 'error' } }` — 503

Swagger docs with `@ApiResponse` for 200 and 503. Auto-registered as container healthcheck in `docker-compose.yaml`.

### 21. Graceful Shutdown

| | |
|---|---|
| **Severity** | LOW |
| **File** | `apps/api/src/main.ts` |

`app.enableShutdownHooks()` — NestJS captures SIGTERM/SIGINT, executes `app.close()` (disconnects Prisma, flushes logs). Essential for Docker containers where PID 1 receives shutdown signals.

### 22. Structured Logging

| | |
|---|---|
| **Severity** | LOW |
| **File** | `apps/api/src/main.ts` |

Log levels configured via `NODE_ENV`:
- **Production:** `['error', 'warn', 'log']` (no debug/verbose noise)
- **Development:** `['error', 'warn', 'log', 'debug', 'verbose']`

NestJS uses JSON format in production by default.

### 23. CORS Whitelist

| | |
|---|---|
| **Severity** | LOW |
| **File** | `apps/api/src/main.ts` |

`CORS_ORIGIN` supports multiple origins separated by commas:
```env
CORS_ORIGIN="http://localhost:3001,https://app.condo.com"
```
Single origin continues to work (passed as string instead of array).

### 24. Stale Request Cleanup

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
| L6 | **Email verification** | No email confirmation on register — any email can be used. |
| L7 | **2FA** | No two-factor authentication for sensitive operations. |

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

### Auth Flow (Cookie-based)

1. `POST /auth/login` or `POST /auth/register` → sets `auth-token` HttpOnly cookie
2. Frontend uses `withCredentials: true` on all Axios requests
3. `JwtStrategy` reads from cookie, falls back to `Authorization` header
4. `POST /auth/logout` → clears cookie

### Upload Security

JWT validation middleware runs before `express.static`. Cookie or Bearer token required for `/uploads/*` paths.

### Optimistic Locking

Status transitions compare `updatedAt` timestamp atomically via `updateMany`. On conflict (`count === 0`), throws `ConflictException`.

### File Validation

1. MIME type check (must start with `image/`)
2. Magic byte validation via `isAllowedImage()` — supports JPEG, PNG, GIF, WebP, BMP, TIFF, HEIC/HEIF
3. Size limit: 5MB attachments, 2MB avatars (client + server)

### Database

- **Production:** Supabase PostgreSQL (managed, port 5432 direct / port 6543 pooler)
- **Development:** Local PostgreSQL via Docker Compose
- Prisma schema and migrations are identical in both environments
- See `docs/adr/0001-supabase-database-storage-strategy.md` for the decision record

### Docker

```bash
# Dev (infrastructure only — local PostgreSQL + MinIO)
docker compose up -d postgres minio minio-init

# Production (Supabase PostgreSQL + MinIO)
docker compose -f docker-compose.yaml -f docker-compose.prod.yaml up -d --build

# Run migrations on Supabase
DATABASE_URL="<supabase-connection-string>" npx prisma migrate deploy
```

### Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | — | PostgreSQL connection string ([Supabase format](https://supabase.com/docs/guides/database/connecting-to-postgres)) |
| `JWT_SECRET` | Yes | — | JWT signing key (min 32 chars) |
| `JWT_EXPIRES_IN` | Yes | — | JWT expiration (e.g. `7d`) |
| `STORAGE_DRIVER` | No | `s3` | `s3` or `local` |
| `CORS_ORIGIN` | Yes | — | Comma-separated origins |
| `SWAGGER_ENABLED` | No | `false` | Enable Swagger UI |
| `STALE_REQUEST_DAYS` | No | `30` | Days before auto-cancel |

---

## Test Coverage

- **12 suites / 92 tests** — all passing
- Covers: auth, users, condominium, request, attachment, storage
- StorageService facade mocked in user/avatar tests
- Attachment tests cover CRUD + access validation + file type rejection
- Request tests cover optimistic locking (ConflictException) + audit logging

---

## Changelog

| Date | Items |
|------|-------|
| 2026-07-27 | Initial audit: 6 CRITICAL items fixed (Helmet, JWT_SECRET, Rate Limiting, Swagger, Dockerfiles, Docker Compose) |
| 2026-07-27 | H1-H6: JWT_EXPIRES_IN env, Cookie HttpOnly, /uploads auth, Exception filter, DB indexes, N+1 fix |
| 2026-07-27 | M1-M7: Password validation, error messages, file magic bytes, status rate limit, optimistic locking, audit log |
| 2026-07-27 | L1-L5: Healthcheck, graceful shutdown, structured logging, CORS whitelist, stale request cleanup |
| 2026-07-27 | ADR-0001: Supabase PostgreSQL + MinIO Storage — database swap for production (zero code changes) |
