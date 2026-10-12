# ADR-0001: Supabase PostgreSQL + MinIO Storage

**Status:** Accepted
**Date:** 2026-07-27
**Last reviewed:** 2026-09-27
**Deciders:** Dev team

> **Revisão 2026-09-27.** A decisão central (Supabase PG + MinIO) segue valida e implementada. Três pontos deste documento mudaram desde então e foram corrigidos abaixo: o PostgreSQL local saiu do Docker Compose, a versão do Postgres subiu de 15 para 17, e o **Supabase Auth passou a ser o identity provider** (ver [`0003-supabase-auth-migration.md`](0003-supabase-auth-migration.md)), o que contradizia a afirmação de "Auth não leveraged".

---

## Context

The Condo Garcia needs a managed PostgreSQL provider for production deployment. Currently the application uses:

- **Database:** PostgreSQL 17, via Supabase CLI local stack (port 54322) — *não* via Docker Compose
- **Storage:** MinIO (S3-compatible) for request attachments and user avatars

We need to decide how to run PostgreSQL in production while keeping storage reliable and cost-effective.

### Options Evaluated

| Option | Database | Storage | Effort | Cost |
|--------|----------|---------|--------|------|
| **A** — Supabase DB + MinIO | Supabase PostgreSQL | MinIO (self-hosted or managed) | Zero code changes | Low |
| **B** — Supabase DB + Supabase Storage (S3) | Supabase PostgreSQL | Supabase Storage via S3 API | Env var changes + testing | Low |
| **C** — Full Supabase | Supabase PostgreSQL | Supabase native Storage (JS SDK) | New driver + dependencies | Low |

## Decision

**We choose Option A: Use Supabase PostgreSQL for the database, keep MinIO for file storage.**

### Rationale

1. **Zero code changes.** Prisma already reads `DATABASE_URL` from environment. The schema uses `provider = "postgresql"` with no hardcoded connection strings — no Prisma 7, a URL vem de `apps/api/prisma.config.ts` (`process.env["DATABASE_URL"]`). Swapping the database requires only an env var change.

2. **Supabase PostgreSQL is production-ready.** Managed, scalable, with built-in connection pooling (PgBouncer), point-in-time recovery, and daily backups.

3. **MinIO meets our storage needs.** S3-compatible, self-hosted or easily replaceable. The `StorageService` Strategy pattern already abstracts storage — swapping to another S3 provider or Supabase later is trivial.

4. **Simplicity.** No new dependencies, no new drivers, no schema changes. The migration path is straightforward.

5. **Future flexibility.** If we outgrow MinIO, we can migrate storage to Supabase (Option B or C) by adding a new `StorageService` implementation — the interface is already defined.

## Consequences

### Positive

- Production PostgreSQL managed by Supabase (backups, monitoring, scaling)
- No application code changes required
- Local development uses the same Supabase local stack as production schema-wise (`supabase start`, porta 54322); only MinIO runs in Docker Compose
- Storage driver remains swappable via `STORAGE_DRIVER` env var

### Negative

- MinIO must be hosted/managed separately from Supabase (two dashboards)
- Supabase Realtime and Edge Functions are still not leveraged. **Supabase Auth, however, is** — it became the identity provider in [ADR-0003](0003-supabase-auth-migration.md), which supersedes the "Auth not leveraged" claim in the original version of this document
- Storage and database are on different providers (operational overhead)

### Neutral

- `DATABASE_URL` format changes to Supabase's connection string
- Prisma migrations deploy the same way (`prisma migrate deploy`)
- Connection pooling: the NestJS process is long-running, so use the **direct** connection (port 5432). The transaction pooler (**6543**) is only for serverless/edge. `apps/api/.env.example` documents the direct host; a long-lived Node process gains nothing from PgBouncer in transaction mode.

## Migration Steps

1. Create Supabase project in [supabase.com/dashboard](https://supabase.com/dashboard)
2. Copy the PostgreSQL connection string from **Settings > Database > Connection string** (host direto, porta 5432 — ver *Neutral* acima)
3. Update `DATABASE_URL` in production environment
4. Deploy migrations: `DATABASE_URL=<supabase> npx prisma migrate deploy`
5. Seed if needed: `DATABASE_URL=... SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run -w @condo-app/api prisma:seed`

> Não existe chave `prisma.seed` no `apps/api/package.json`, então `npx prisma db seed` não executa nada. O comando real é o script npm acima, que roda `prisma/seed.ts` via `ts-node` (o seed usa a Supabase Admin API para criar os usuários em `auth.users`).

## Environment Variables

```env
# Produção (Supabase Cloud) — conexão direta
DATABASE_URL="postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:5432/postgres"

# Desenvolvimento (stack Supabase local)
DATABASE_URL="postgresql://postgres:postgres@localhost:54322/postgres"

# Docker Compose (dev) — o container alcança a stack local via host.docker.internal
DATABASE_URL="postgresql://postgres:postgres@host.docker.internal:54322/postgres"
```

> A porta `54322` vem de `supabase/config.toml` (`[db] port`). Não há serviço `postgres` no `docker-compose.yaml`.

## References

- [Supabase PostgreSQL docs](https://supabase.com/docs/guides/database/connecting-to-postgres)
- [Prisma + Supabase](https://supabase.com/docs/guides/getting-started/quickstarts/nestjs)
- [Supabase Connection Pooling](https://supabase.com/docs/guides/database/connecting-to-postgres#connection-pooling)
