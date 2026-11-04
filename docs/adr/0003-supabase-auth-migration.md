# ADR-0003: Migração da Autenticação para Supabase Auth

**Status:** Accepted
**Updated:** 2026-09-12 — drop + reseed (alpha); clientes anon + service role; confirm email ligado; validação JWKS + fallback HS256
**Date:** 2026-08-05
**Last reviewed:** 2026-09-27
**Deciders:** Dev team

> **Revisão 2026-09-27.** A decisão e a implementação conferem com o código. Corrigidas seis divergências: o storage é MinIO (Opção A do ADR-0001), o web não usa o SDK do Supabase, `refresh` usa `refreshSession` (não `grant_type` cru), o callback usa `verifyOtp({ email, token, type: 'email' })` (não `exchangeCodeForSession`/`token_hash`), `membershipStatus` faz parte do shape do usuário da strategy, e os endpoints de auth não têm throttle por handler.

---

## Context

O Condo Garcia tem autenticação própria, sem integração com o Supabase Auth:

- **JWT HS256** via `@nestjs/jwt`, armazenado no cookie `httpOnly` `auth-token` (ADRs 0001 e 0002).
- **Hash de senha com bcrypt** (`PasswordService`, `saltRounds = 10`) no campo `User.passwordHash`.
- **Supabase** é usado hoje apenas como PostgreSQL gerenciado (`DATABASE_URL`) e Storage S3-compatible (`S3_ENDPOINT`).

### Lacunas identificadas

1. **Redefinição de senha não existe** — o link "Esqueceu a senha?" no login é um placeholder não-funcional (`apps/web/components/auth/login-form.tsx`).
2. **Validação de email não existe** — nenhum campo `emailVerified`, usuário criado ativo imediatamente.
3. **Sem refresh token** — o token expira com `JWT_EXPIRES_IN` e o usuário é forçado a relogar; não há revogação server-side.
4. **Recursos duplicados** — o Supabase já oferece autenticação, recovery de senha e confirmação de email prontos, hoje não aproveitados.

### Decisões anteriores relacionadas

- **ADR-0001** — Supabase PostgreSQL como banco de produção, com **MinIO** para storage (Opção A do ADR-0001, e é o que o `.env` realmente usa: `STORAGE_DRIVER=s3` + `S3_ENDPOINT=http://localhost:9000`).
- **ADR-0002** — Cookie first-party via `rewrites` do Next.js (proxy), `sameSite: 'lax'`, `withCredentials: true`.

## Opções Avaliadas

### Opção A — Supabase Auth, API NestJS valida os tokens (cookie preservado)

Substituir a emissão própria de JWT/bcrypt por **Supabase Auth (GoTrue)** como identity provider. A API continua protegendo os endpoints e o cookie `auth-token` httpOnly continua existindo, mas agora carrega o **access token do Supabase**, validado pela API.

- Registro/login chamam GoTrue (`signUp` / `signInWithPassword`) e sincronizam a linha pública em `public.users`.
- Validação do JWT do Supabase **por JWKS com fallback HS256** (`SUPABASE_JWT_SECRET`). `role` e `condominiumId` do app são buscados do Prisma por `sub` (o claim `role` do Supabase é `anon/authenticated`).
- Redefinição de senha e confirmação de email usam os fluxos prontos do GoTrue.

### Opção B — Supabase SSR completo (`@supabase/ssr` no Next.js)

Abandonar os endpoints de auth da API e o modelo cookie/axios. O Next.js passa a gerenciar a sessão via `@supabase/ssr`, com cookies próprios do Supabase, middleware usando `supabase.auth.getUser()` e guards delegando ao client.

### Opção C — Híbrida: manter JWT próprio, usar só recovery/verify do Supabase

Manter bcrypt/JWT atuais e consumir apenas os serviços pontuais do Supabase (`resetPasswordForEmail`, confirmação de email) como backend de email, sem migrar a identidade.

### Opção D — Status quo

Manter a autenticação própria sem redefinição de senha nem validação de email.

## Decision

**Escolhemos a Opção A: Supabase Auth como identity provider, mantendo a API NestJS como autoridade de autorização (guards/roles) e o cookie `auth-token` httpOnly com validação dos tokens do Supabase.**

### Rationale

1. **Resolve as lacunas com esforço mínimo de segurança.** Redefinição de senha e confirmação de email são entregues pelo GoTrue (envio de email, links com OTP, expiração, rate limiting) — não precisamos implementar tokens de reset, filas de email ou templates do zero.

2. **Preserva o modelo de segurança existente (ADRs 0001/0002).** O cookie httpOnly + proxy first-party da Vercel continuam, mantendo o token inacessível via JS (XSS). A infra de rede/cookie não muda.

3. **Menor invasão no frontend.** Ao contrário da Opção B, o web continua usando o Axios/`/api` existente; só ganha as páginas de callback (reset/verificação).

4. **Autorização continua na aplicação.** `RolesGuard`, `CurrentUser`, claims de `condominiumId`/`companyId` dependem da tabela `User` — validar por `sub` no Prisma mantém tudo intacto e evita conflito com o claim `role` do Supabase.

5. **Já temos Supabase em produção** (banco + storage). Adotar o Auth não adiciona nova infraestrutura nem novo provider.

### Por que não as outras opções

| Opção | Motivo da Rejeição |
|-------|-------------------|
| **B (SSR completo)** | Mudança radical no frontend e na API; abandona o modelo de autorização centralizado na aplicação (roles/condomínio); esforço desproporcional para o ganho |
| **C (Híbrida)** | Duplica a responsabilidade de identidade (bcrypt + Supabase) e não resolve refresh token/revogação; mantém fluxos de reset a meia implementação |
| **D (Status quo)** | Deixa as lacunas abertas (sem reset, sem verificação de email) |

## Consequences

### Positive

- Redefinição de senha e validação de email prontos (GoTrue), com templates configuráveis e SMTP customizado.
- Senhas passam a ser geridas e hasheadas pelo Supabase (sem bcrypt no app).
- Tokens com expiração curta + refresh token (sessão mais segura).
- Revogação/gestão de usuários via `auth.admin` (service role).
- Base para futuros providers OAuth (Google, GitHub) com esforço mínimo.

### Negative

- **Hashes bcrypt não são portáveis** — usuários existentes são recriados do zero (estratégia para o alpha: **drop + reseed**, sem transição híbrida, sem preservação de ids/FKs).
- `passwordHash` deixa de ser a fonte de verdade — necessidade de sincronizar `auth.users` → `public.users` via trigger (migração Prisma com SQL cru).
- `condominiumId` é injetado no signup via `raw_user_meta_data` (o frontend envia `user_metadata`), e o trigger o extrai do payload JSON — evita o conflito de criação do usuário sem condomínio; o campo segue nullable no schema (usuários sem condomínio, ex.: WORKER).
- Novas env vars e configuração no Dashboard (Site URL, redirects, templates de email, SMTP).
- Rotas de upload estático (`/uploads`) precisam validar o novo formato de token.

### Neutral

- O cookie continua se chamando `auth-token`, mas o conteúdo passa a ser o access token do Supabase.
- `JWT_SECRET` sai do app; entram `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`.
- Dependências: sai `bcrypt`; entra `@supabase/supabase-js` **na API**. O web **não** ganhou o SDK — o callback de confirmação/reset passa pela API (`POST /auth/verify-email`), então o frontend nunca vê o client.

## Implementation Steps

### 1. Configuração no Supabase Dashboard

1. Habilitar **"Confirm email"** (Authentication → Sign In / Up).
2. Configurar **Site URL** e **Redirect URLs** para o front (`https://condo-app-web-delta.vercel.app/*`).
3. Configurar templates de email (Confirmation, Reset Password) e **SMTP customizado** (SendGrid/Resend) para entregabilidade.
4. Anotar `Project URL`, `anon key` e `service_role key` (Settings → API).

> Em desenvolvimento, o `supabase start` já expõe SMTP via **Inbucket** (UI `http://localhost:54324`),
> capturando emails transacionais localmente — sem provedor externo.

### 2. Prisma — `apps/api/prisma/schema.prisma`

```prisma
model User {
  id            String       @id @default(uuid()) // = auth.users.id (UID do Supabase)
  name          String       @db.VarChar(50)
  email         String       @unique @db.VarChar(255)
  // passwordHash removido — a senha passa a viver exclusivamente em auth.users (GoTrue)
  emailVerified Boolean      @default(false)
  role          UserRole     @default(RESIDENT)
  condominiumId String?      // nullable → preenchido no signup via raw_user_meta_data (user_metadata)
  // ... demais campos e relações inalterados
}
```

- Migração: `DATABASE_URL=<supabase> npx prisma migrate deploy`.
- **Decisão (definitiva):** `condominiumId` permanece nullable e é injetado no signup — o frontend
  envia `condominiumId` em `options.data.user_metadata` na chamada de `signUp`; o trigger o extrai
  do payload JSON (`raw_user_meta_data`) e insere em `public.users`. Evita o conflito de o trigger
  criar o usuário sem conhecer o condomínio.

### 3. Banco — trigger de sincronização `auth.users` → `public.users`

```sql
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_condominium_id uuid;
BEGIN
  -- condominiumId chega no signup via raw_user_meta_data (user_metadata do frontend)
  v_condominium_id := NULLIF(new.raw_user_meta_data->>'condominiumId', '')::uuid;

  INSERT INTO public."User" (id, name, email, "emailVerified", "condominiumId", role)
  VALUES (new.id,
          coalesce(new.raw_user_meta_data->>'name', ''),
          new.email,
          new.email_confirmed_at IS NOT NULL,
          v_condominium_id,
          'RESIDENT')
  ON CONFLICT (id) DO NOTHING;

  -- Membership PENDING criada no banco, atômica com o User (elimina o gap do fluxo novo)
  IF v_condominium_id IS NOT NULL THEN
    INSERT INTO public."CondominiumMembership" (id, "userId", "condominiumId", status)
    VALUES (gen_random_uuid(), new.id, v_condominium_id, 'PENDING')
    ON CONFLICT ("userId", "condominiumId") DO NOTHING;
  END IF;

  RETURN new;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
```

- Trigger adicional (ou UPDATE no mesmo) para refletir `email_confirmed_at` em `public.users.emailVerified`:

```sql
CREATE OR REPLACE FUNCTION public.handle_auth_user_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public."User"
  SET "emailVerified" = (new.email_confirmed_at IS NOT NULL)
  WHERE id = new.id;
  RETURN new;
END;
$$;

CREATE TRIGGER on_auth_user_updated
  AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_update();
```

- **Versionamento:** o trigger é incluído **como migração Prisma (SQL cru)** — um único framework de
  migração aplica `public.User` + triggers de forma idêntica em dev e prod (`prisma migrate deploy`).

### 4. Backend — `apps/api/src/modules/auth`

- **`auth.module.ts`**: substituir `JwtModule.registerAsync` por **dois providers** Supabase:
  **client anon** (`SUPABASE_URL` + `SUPABASE_ANON_KEY`) para register/login/refresh — preserva o
  fluxo de confirmação de email (a service role confirmaria usuários automaticamente) — e client
  **service role** (`SUPABASE_SERVICE_ROLE_KEY`) apenas para ops admin (seed, `updateUserById`).
  Remover `JwtModule` e `bcrypt` (e dependências de criptografia legadas) **no commit do cutover**.
- **`strategies/jwt.strategy.ts`**: validar o access token do Supabase **por JWKS**
  (`/auth/v1/.well-known/jwks.json`) **com fallback HS256** (`SUPABASE_JWT_SECRET`) — cobre
  projetos que emitem tokens RS256 ou HMAC — checando `aud='authenticated'`/`iss`/leeway de `exp`,
  e carregar o usuário do Prisma por `sub` → retorna `{ id, email, role, condominiumId, companyId,
  isActive, membershipStatus }` (o `membershipStatus` vem de `CondominiumMembership` e é o que a
  política de acesso usa para exigir aprovação). `RolesGuard`/`CurrentUser` permanecem inalterados.
- **Middleware de `/uploads` (`main.ts`)**: validar **apenas a assinatura matemática** do access token (JWKS → fallback HS256 + `aud`/`iss`) — **sem round-trip ao banco** e sem consulta a `public.users`.
- **`auth.service.ts`**:
  - `register`: `signUp` (**client anon**) — o trigger cria `User` + `CondominiumMembership(PENDING)` no banco; roles/memberships APPROVED só via ops admin.
  - `login`: `supabase.auth.signInWithPassword` → nova sessão (access + refresh token).
  - novo `refresh`: `supabase.auth.refreshSession({ refresh_token })` (via SDK, não uma chamada raw de `grant_type`).
- **`auth.controller.ts`**: além do cookie `auth-token` (access token), setar cookie `auth-refresh-token` (httpOnly) e expor `POST /auth/refresh`.
- **`users.service.ts`**: `PATCH /users/:id` com senha usa `auth.admin.updateUserById` em vez de `PasswordService.hash`.

### 5. Backend — redefinição de senha e validação de email

- `POST /auth/forgot-password` → `supabase.auth.resetPasswordForEmail(email, { redirectTo })` (GoTrue `POST /auth/v1/recover`).
- `POST /auth/reset-password` (após link validado) → `verifyOtp({ email, token, type: 'recovery' })` **antes** de `auth.admin.updateUserById({ password })` — o OTP é de uso único e vinculado ao e-mail (o endpoint não pode trocar senha sem ele).
- `POST /auth/verify-email` (callback) → `supabase.auth.verifyOtp({ email, token, type: 'email' })`. Não se usa `exchangeCodeForSession` nem fluxo com `code`/`token_hash`: os templates de e-mail mandam `?token=..&email=..&type=email`.

### 6. Frontend — `apps/web`

- **`lib/axios.ts`**: interceptor de 401 passa a tentar `POST /api/auth/refresh` antes do logout, **com fila (promise lock)** — requisições concorrentes que recebem 401 aguardam a **mesma** chamada de refresh (uma única em andamento por vez) e repetem o request original; evita refreshes duplicados que invalidariam a sessão do GoTrue. São duas instâncias do Axios (`api` e `refreshApi`) para que o refresh não dispare o próprio interceptor.
- **`condominiumId` no cadastro**: o web **não** chama `signUp` diretamente — faz `POST /auth/register`. **Revisão 2026-11-03:** o cadastro público passou a enviar apenas `{ name, email, password }`; o trigger cria somente `public.users` (sem membership) e o vínculo é solicitado depois do login via `POST /condominium/:id/join`.
- **Confirm email ligado:** `signUp` não devolve sessão/access token — `auth-context` e o
  `register-form` ganham estado "verifique a caixa de entrada" (sem redirect imediato para
  `/dashboard`).
- **Nova página de callback** `app/auth/callback/page.tsx`: lê `token` e `email` do query string, chama `POST /auth/verify-email` e redireciona para o painel.
- **`components/auth/login-form.tsx`**: ativar o link "Esqueceu a senha?" → `POST /auth/forgot-password` + tela de confirmação de envio.
- **Mensagens de erro**: tratar "Email not confirmed" e expiração de OTP no `lib/error-handler.ts`.
- **`proxy.ts`** (ex-`middleware.ts`, `src/proxy.ts`): permanece checando presença do cookie `auth-token` (checagem de role fica no servidor, no `RolesGuard`).

### 7. Variáveis de ambiente

```env
# API (apps/api/.env, docker-compose.yaml, docker-compose.prod.yaml)
SUPABASE_URL="https://dwuinqygkvviuhxouidm.supabase.co"
SUPABASE_ANON_KEY="<anon key>"
SUPABASE_SERVICE_ROLE_KEY="<service_role key>"
SUPABASE_JWT_SECRET="<jwt secret>"  # fallback HS256 da validação por JWKS
# JWT_SECRET sai do app no commit do cutover (swap das env vars + remoção de bcrypt/JwtModule)
```

- Remover `bcrypt` e dependências de criptografia legadas do `package.json` **no commit do cutover**; adicionar `@supabase/supabase-js`.

### 8. Migração de usuários existentes (alpha — drop + reseed)

1. **Sem conversão de dados**: o app está em alpha e a perda de dados é aceitável. Usuários
   existentes são **descartados**; nenhum `public.users` é convertido para `auth.users` nem há
   preservação de ids/FKs — os riscos de cutover associados caem.
2. **Sem transição híbrida**: `passwordHash` e `PasswordService` (bcrypt) saem **no commit do
   cutover**, sem fallback em runtime — evita dívida técnica de dupla fonte de verdade.
3. Seeding (dev e alpha) cria usuários via `auth.admin.createUser` (gera linha em `auth.users`;
   o trigger popula `public.users` + membership PENDING) e `auth.admin.updateUserById` para
   definir `role`/`companyId`/memberships APPROVED de SYNDIC/ADMIN/WORKER.
4. Atualizar `docs/adr/0001` (divergência MinIO × Supabase Storage) e `apps/web/README.md` (seção de autenticação desatualizada).

## Security Considerations

- `SUPABASE_SERVICE_ROLE_KEY` nunca deve ir para o frontend nem para logs (server-only); o client
  **anon** serve os endpoints de usuário (register/login/refresh) e a service role só ops admin.
- Validar tokens do Supabase com leeway de expiração e checar `aud='authenticated'`/`iss`/`alg`.
- **Validação na API: JWKS com fallback HS256.** O middleware de `/uploads` valida apenas a
  assinatura matemática do JWT — **sem round-trip ao banco** (evita latência e indisponibilidade
  de DB para arquivos estáticos); rotas autenticadas (guards) mantêm o lookup no Prisma por `sub`.
- Rate limiting do `@nestjs/throttler` nos endpoints de forgot/reset/verify: hoje eles **só** herdam o limite global (3 req/s, 20 req/min) — não há override por handler, ao contrário do que este documento supunha. O GoTrue aplica o limite dele próprio no lado do servidor. Ver `docs/operations/PRODUCTION_READINESS.md` (L8).
- Cookies `auth-refresh-token` com `httpOnly`, `secure` e `sameSite: 'lax'`, consistentes com ADR-0002.
- Concorrência de refresh no frontend mitigada por promise lock no interceptor (uma única chamada de
  refresh por vez), evitando invalidar a sessão do GoTrue com refreshes simultâneos.

## References

- [Supabase Auth (GoTrue) docs](https://supabase.com/docs/guides/auth)
- [Supabase: Password Reset](https://supabase.com/docs/guides/auth/passwords)
- [Supabase: Email Confirmation](https://supabase.com/docs/guides/auth/auth-email)
- [Supabase: Auth admin API (service role)](https://supabase.com/docs/reference/javascript/auth-admin)
- [Supabase: Sync auth users to a table](https://supabase.com/docs/guides/auth/auth-user-management)
- [ADR-0001: Supabase PostgreSQL + MinIO Storage](0001-supabase-database-storage-strategy.md)
- [ADR-0002: Estratégia de Autenticação Cross-Origin](0002-cross-origin-authentication-strategy.md)
