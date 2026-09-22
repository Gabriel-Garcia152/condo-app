# ADR-0001: Supabase PostgreSQL + MinIO Storage

**Status:** Accepted
**Date:** 2026-07-27
**Deciders:** Dev team

---

## Context

The Condo Garcia needs a managed PostgreSQL provider for production deployment. Currently the application uses:

- **Database:** PostgreSQL 15 via Docker Compose (local only)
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

1. **Zero code changes.** Prisma already reads `DATABASE_URL` from environment. The schema uses `provider = "postgresql"` with no hardcoded connection strings. Swapping the database requires only an env var change.

2. **Supabase PostgreSQL is production-ready.** Managed, scalable, with built-in connection pooling (PgBouncer), point-in-time recovery, and daily backups.

3. **MinIO meets our storage needs.** S3-compatible, self-hosted or easily replaceable. The `StorageService` Strategy pattern already abstracts storage — swapping to another S3 provider or Supabase later is trivial.

4. **Simplicity.** No new dependencies, no new drivers, no schema changes. The migration path is straightforward.

5. **Future flexibility.** If we outgrow MinIO, we can migrate storage to Supabase (Option B or C) by adding a new `StorageService` implementation — the interface is already defined.

## Consequences

### Positive

- Production PostgreSQL managed by Supabase (backups, monitoring, scaling)
- No application code changes required
- Local development continues unchanged (Docker Compose postgres + minio)
- Storage driver remains swappable via `STORAGE_DRIVER` env var

### Negative

- MinIO must be hosted/managed separately from Supabase (two dashboards)
- Supabase features like Realtime, Auth, and Edge Functions are not leveraged in this decision
- Storage and database are on different providers (operational overhead)

### Neutral

- `DATABASE_URL` format changes to Supabase's connection string
- Prisma migrations deploy the same way (`prisma migrate deploy`)
- Connection pooling: use **port 5432** (direct) for long-running NestJS process, **port 6543** (pooler) only for serverless/edge

## Migration Steps

1. Create Supabase project in [supabase.com/dashboard](https://supabase.com/dashboard)
2. Copy the PostgreSQL connection string from **Settings > Database > Connection string**
3. Update `DATABASE_URL` in production environment
4. Deploy migrations: `DATABASE_URL=<supabase> npx prisma migrate deploy`
5. Seed if needed: `DATABASE_URL=<supabase> npx prisma db seed`

## Environment Variables

```env
# Production (Supabase)
DATABASE_URL="postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres"

# Local development (unchanged)
DATABASE_URL="postgresql://user:password@localhost:5432/nest_app?schema=public"
```

## References

- [Supabase PostgreSQL docs](https://supabase.com/docs/guides/database/connecting-to-postgres)
- [Prisma + Supabase](https://supabase.com/docs/guides/getting-started/quickstarts/nestjs)
- [Supabase Connection Pooling](https://supabase.com/docs/guides/database/connecting-to-postgres#connection-pooling)
