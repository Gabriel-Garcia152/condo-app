# ADR-0003: Migração da Autenticação para Supabase Auth

**Status:** Proposed
**Date:** 2026-08-05
**Deciders:** Dev team

---

## Context

O Condo App tem autenticação própria, sem integração com o Supabase Auth:

- **JWT HS256** via `@nestjs/jwt`, armazenado no cookie `httpOnly` `auth-token` (ADRs 0001 e 0002).
- **Hash de senha com bcrypt** (`PasswordService`, `saltRounds = 10`) no campo `User.passwordHash`.
- **Supabase** é usado hoje apenas como PostgreSQL gerenciado (`DATABASE_URL`) e Storage S3-compatible (`S3_ENDPOINT`).

### Lacunas identificadas

1. **Redefinição de senha não existe** — o link "Esqueceu a senha?" no login é um placeholder não-funcional (`apps/web/components/auth/login-form.tsx`).
2. **Validação de email não existe** — nenhum campo `emailVerified`, usuário criado ativo imediatamente.
3. **Sem refresh token** — o token expira com `JWT_EXPIRES_IN` e o usuário é forçado a relogar; não há revogação server-side.
4. **Recursos duplicados** — o Supabase já oferece autenticação, recovery de senha e confirmação de email prontos, hoje não aproveitados.

### Decisões anteriores relacionadas

- **ADR-0001** — Supabase PostgreSQL como banco de produção (embora o `.env` real também use Storage S3 do Supabase, Opção B do ADR).
- **ADR-0002** — Cookie first-party via `rewrites` do Next.js (proxy), `sameSite: 'lax'`, `withCredentials: true`.

## Opções Avaliadas

### Opção A — Supabase Auth, API NestJS valida os tokens (cookie preservado)

Substituir a emissão própria de JWT/bcrypt por **Supabase Auth (GoTrue)** como identity provider. A API continua protegendo os endpoints e o cookie `auth-token` httpOnly continua existindo, mas agora carrega o **access token do Supabase**, validado pela API.

- Registro/login chamam GoTrue (`signUp` / `signInWithPassword`) e sincronizam a linha pública em `public.users`.
- Validação do JWT do Supabase via HS256 (`SUPABASE_JWT_SECRET`) ou RS256 (JWKS). `role` e `condominiumId` do app são buscados do Prisma por `sub` (o claim `role` do Supabase é `anon/authenticated`).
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

- **Hashes bcrypt não são portáveis** — usuários existentes precisam refazer o fluxo de reset de senha (ou período de transição híbrido).
- `passwordHash` deixa de ser a fonte de verdade — necessidade de sincronizar `auth.users` → `public.users` via trigger (ou chamada da API).
- `condominiumId` obrigatório conflita com o signup no Supabase (o trigger cria o usuário antes de saber o condomínio) — exige completar o perfil após o signup ou torná-lo nullable.
- Novas env vars e configuração no Dashboard (Site URL, redirects, templates de email, SMTP).
- Rotas de upload estático (`/uploads`) precisam validar o novo formato de token.

### Neutral

- O cookie continua se chamando `auth-token`, mas o conteúdo passa a ser o access token do Supabase.
- `JWT_SECRET` sai do app; entram `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`.
- Dependências: sai `bcrypt`; entram `@supabase/supabase-js` (API) e, no web, o client para o callback de reset/verificação.

## Implementation Steps

### 1. Configuração no Supabase Dashboard

1. Habilitar **"Confirm email"** (Authentication → Sign In / Up).
2. Configurar **Site URL** e **Redirect URLs** para o front (`https://condo-app-web-delta.vercel.app/*`).
3. Configurar templates de email (Confirmation, Reset Password) e **SMTP customizado** (SendGrid/Resend) para entregabilidade.
4. Anotar `Project URL`, `anon key` e `service_role key` (Settings → API).

### 2. Prisma — `apps/api/prisma/schema.prisma`

```prisma
model User {
  id            String       @id @default(uuid()) // = auth.users.id (UID do Supabase)
  name          String       @db.VarChar(50)
  email         String       @unique @db.VarChar(255)
  passwordHash  String?      // nullable → obsoleto; senha passa a viver em auth.users
  emailVerified Boolean      @default(false)
  role          UserRole     @default(RESIDENT)
  condominiumId String?      // nullable → definido no fluxo "completar perfil"
  // ... demais campos e relações inalterados
}
```

- Migração: `DATABASE_URL=<supabase> npx prisma migrate deploy`.
- **Decisão pendente:** tornar `condominiumId` nullable **ou** manter obrigatório e preencher via API após o signup.

### 3. Banco — trigger de sincronização `auth.users` → `public.users`

```sql
CREATE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public."User" (id, name, email, "emailVerified", role)
  VALUES (new.id, coalesce(new.raw_user_meta_data->>'name', ''),
          new.email, new.email_confirmed_at IS NOT NULL, 'RESIDENT')
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
```

- Trigger adicional (ou UPDATE no mesmo) para refletir `email_confirmed_at` em `public.users.emailVerified`.

### 4. Backend — `apps/api/src/modules/auth`

- **`auth.module.ts`**: substituir `JwtModule.registerAsync` pela configuração do client Supabase (`SupabaseModule`/provider `createClient` com `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`). Remover `JwtModule` (ou mantê-lo só para legado de uploads durante a transição).
- **`strategies/jwt.strategy.ts`**: validar o access token do Supabase (HS256 com `SUPABASE_JWT_SECRET` ou JWKS RS256) e carregar o usuário do Prisma por `sub` → retorna `{ id, email, role, condominiumId }`. `RolesGuard`/`CurrentUser` permanecem inalterados.
- **`auth.service.ts`**:
  - `register`: `supabase.auth.signUp` (ou `auth.admin.createUser` com service role) + gravar/atualizar `User` público (perfil + `condominiumId`).
  - `login`: `supabase.auth.signInWithPassword` → nova sessão (access + refresh token).
  - novo `refresh`: `grant_type=refresh_token` para renovar a sessão.
- **`auth.controller.ts`**: além do cookie `auth-token` (access token), setar cookie `auth-refresh-token` (httpOnly) e expor `POST /auth/refresh`.
- **`main.ts`**: middleware de `/uploads` passa a validar o token do Supabase (antes `jwtService.verify`).
- **`users.service.ts`**: `PATCH /users/:id` com senha usa `auth.admin.updateUserById` em vez de `PasswordService.hash`.

### 5. Backend — redefinição de senha e validação de email

- `POST /auth/forgot-password` → `supabase.auth.resetPasswordForEmail(email, { redirectTo })` (GoTrue `POST /auth/v1/recover`).
- `POST /auth/reset-password` (após link validado) → `supabase.auth.updateUser({ password })` ou `auth.admin.updateUserById` com service role.
- `POST /auth/verify-email` (callback) → `supabase.auth.verifyOtp({ type: 'signup' | 'recovery', token_hash })` / `exchangeCodeForSession`.

### 6. Frontend — `apps/web`

- **`lib/axios.ts`**: interceptor de 401 passa a tentar `POST /api/auth/refresh` antes do logout (mantém o fluxo atual como fallback).
- **Nova página de callback** `app/auth/callback/page.tsx` (ou `app/reset-password/page.tsx`): lê `code`/`token_hash`, chama verify/exchange e redireciona.
- **`components/auth/login-form.tsx`**: ativar o link "Esqueceu a senha?" → `POST /auth/forgot-password` + tela de confirmação de envio.
- **Mensagens de erro**: tratar "Email not confirmed" e expiração de OTP no `lib/error-handler.ts`.
- **`middleware.ts`**: permanece checando presença do cookie `auth-token`; opcionalmente validar via `getUser()`.

### 7. Variáveis de ambiente

```env
# API (apps/api/.env, docker-compose.yaml, docker-compose.prod.yaml)
SUPABASE_URL="https://dwuinqygkvviuhxouidm.supabase.co"
SUPABASE_ANON_KEY="<anon key>"
SUPABASE_SERVICE_ROLE_KEY="<service_role key>"
SUPABASE_JWT_SECRET="<jwt secret>"
# JWT_SECRET sai (ou fica apenas durante a transição)
```

- Remover `bcrypt` do `package.json`; adicionar `@supabase/supabase-js`.

### 8. Migração de usuários existentes

1. **Forçar reset de senha**: disparar `resetPasswordForEmail` para todos os usuários ativos (o link de recovery vale para o Supabase mesmo sem hash prévio).
2. **Transição híbrida (alternativa)**: manter `passwordHash` nullable e `PasswordService` durante X semanas — login tenta Supabase e, se o usuário não tiver conta no Supabase, migra em runtime usando bcrypt como fallback.
3. Atualizar `docs/adr/0001` (divergência MinIO × Supabase Storage) e `apps/web/README.md` (seção de autenticação desatualizada).

## Security Considerations

- `SUPABASE_SERVICE_ROLE_KEY` nunca deve ir para o frontend nem para logs (server-only).
- Validar tokens do Supabase com leeway de expiração e checar `aud`/`exp`.
- Manter rate limiting do `@nestjs/throttler` nos endpoints de forgot/reset/verify.
- Cookies `auth-refresh-token` com `httpOnly`, `secure` e `sameSite: 'lax'`, consistentes com ADR-0002.

## References

- [Supabase Auth (GoTrue) docs](https://supabase.com/docs/guides/auth)
- [Supabase: Password Reset](https://supabase.com/docs/guides/auth/passwords)
- [Supabase: Email Confirmation](https://supabase.com/docs/guides/auth/auth-email)
- [Supabase: Auth admin API (service role)](https://supabase.com/docs/reference/javascript/auth-admin)
- [Supabase: Sync auth users to a table](https://supabase.com/docs/guides/auth/auth-user-management)
- [ADR-0001: Supabase PostgreSQL + MinIO Storage](0001-supabase-database-storage-strategy.md)
- [ADR-0002: Estratégia de Autenticação Cross-Origin](0002-cross-origin-authentication-strategy.md)
