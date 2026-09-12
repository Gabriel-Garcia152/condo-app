# Plano de Desenvolvimento — Migração da Autenticação para Supabase Auth

**Status:** Em planejamento
**Relacionado:** [ADR-0003](adr/0003-supabase-auth-migration.md)
**Estratégia de dev:** Supabase CLI local (`supabase start`) — paridade com prod
**Dono do schema do trigger:** migração Prisma (SQL cru)

---

## Objetivo

Migrar a identidade de JWT próprio (bcrypt + `@nestjs/jwt`) para Supabase Auth
(GoTrue), preservando cookie `auth-token` httpOnly, guards/roles no NestJS e
garantindo homogeneidade entre desenvolvimento e produção.

## Princípios de homogeneidade

1. A API lê apenas ENV VARS — dev aponta para o Supabase local, prod para o projeto cloud.
2. `DATABASE_URL` de dev passa a ser o Postgres do Supabase local (porta 54322).
3. Trigger `auth.users → public.users` versionado como migração Prisma → idêntico nos dois bancos.
4. Seeding de dev via `auth.admin.createUser` (cria linha em `auth.users` de verdade).
5. CI roda `supabase start` para exercitar o mesmo caminho de código do prod.
6. Storage continua MinIO nos dois ambientes (ADR-0001) — eixo não move nesta migração.

---

## Etapas

### 1. Infraestrutura de desenvolvimento
- `npx supabase@latest init` → cria `supabase/config.toml` no repo.
- `supabase start` sobe GoTrue + Postgres 15 locais (portas 54321/54322). O SMTP é fornecido
  nativamente pelo **Inbucket** do stack local (UI em `http://localhost:54324`) — emails
  transacionais (confirmação/reset) são capturados localmente, sem infraestrutura extra.
- Remover/desabilitar serviço `postgres` do `docker-compose.yaml`; manter `minio`, `api`, `web`.
- Workflow: `supabase start` + `docker compose up -d minio api web`.
- Documentar onboarding em `apps/api/.env.example` e `apps/web/README.md`.

### 2. Variáveis de ambiente
- Entram: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`.
- Sai: `JWT_SECRET`, `JWT_EXPIRES_IN`, `bcrypt` e dependências de criptografia legadas.
- Atualizar `.env.example`, `apps/api/.env.example`, `docker-compose.yaml`, `docker-compose.prod.yaml`.
- Fail-fast no boot (`getOrThrow` das 4 vars); prod exige URL https + key forte.

### 3. Prisma — schema + trigger
- `User.emailVerified Boolean @default(false)`; `passwordHash` **removido** (sem bcrypt residual).
- `User.condominiumId String?` — preenchido no signup via `raw_user_meta_data` (o frontend envia
  `condominiumId` em `options.data.user_metadata` na chamada inicial de `signUp`).
- Nova migração Prisma com SQL cru: função `handle_new_user()` extrai `condominiumId` do JSON
  `raw_user_meta_data->>'condominiumId'` (uuid) e insere em `public.users`; trigger `on_auth_user_updated`
  reflete `email_confirmed_at → emailVerified`.
- `prisma generate` + `prisma migrate deploy` contra os dois bancos (SQL completo no Anexo A).

### 4. Backend — módulo auth
- `auth.module.ts`: provider `createClient` (`SUPABASE_URL` + service role); remover `JwtModule`
  e `bcrypt` (e dependências de criptografia legadas) imediatamente.
- `jwt.strategy.ts`: validação **HS256 com `SUPABASE_JWT_SECRET`** (passport-jwt, sem JWKS).
  Carrega usuário do Prisma por `sub`; mantém checks `isActive` + membership; retorna
  `{ id, email, role, condominiumId, companyId, isActive }`.
- Middleware `/uploads` (`main.ts`): valida **apenas a assinatura matemática** do access token
  (HS256 com `SUPABASE_JWT_SECRET`) — **sem round-trip ao banco** e sem consulta a `public.users`.
- `auth.service.ts`: `register` → `signUp`/`auth.admin.createUser` + perfil;
  `login` → `signInWithPassword`; novo `refresh` (grant_type=refresh_token).
- `auth.controller.ts`: cookie `auth-refresh-token` httpOnly; `POST /auth/refresh`.
- `users.service.ts`: troca de senha via `auth.admin.updateUserById`.

### 5. Backend — reset/verificação de email
- `POST /auth/forgot-password` → `resetPasswordForEmail(email, { redirectTo })`.
- `POST /auth/reset-password` → `auth.admin.updateUserById({ password })`.
- `POST /auth/verify-email` → `verifyOtp`/`exchangeCodeForSession`.
- Rate limiting existente mantido (endpoints de forgot/reset/verify).

### 6. Frontend
- `lib/axios.ts`: interceptor de 401 tenta `POST /api/auth/refresh` antes do logout, **com fila
  (promise lock)** — múltiplas requisições simultâneas que recebem 401 aguardam a **mesma** chamada
  de refresh, evitando chamadas duplicadas que invalidariam a sessão do GoTrue (Anexo B).
- Página de callback `app/auth/callback/page.tsx` (troca `code`/`token_hash`).
- `login-form.tsx`: ativar "Esqueceu a senha?" → `POST /auth/forgot-password`.
- `register-form.tsx` / chamadas de `signUp`: enviar `condominiumId` em
  `options.data.user_metadata` para o trigger injetar em `public.users`.
- `error-handler.ts`: mensagens "Email not confirmed" e expiração de OTP.

### 7. Dados e migração de usuários
- **Estratégia oficial:** forçar `resetPasswordForEmail` para **todos** os usuários ativos;
  sem transição híbrida, sem fallback bcrypt.
- Remover `bcrypt` e dependências de criptografia legadas do `package.json` **imediatamente**
  (campo `passwordHash` não é mantido).
- Seeding de dev via `auth.admin.createUser` (cria linha em `auth.users` de verdade).

### 8. CI
- Job de testes executa `supabase start` (i.e. `supabase/action`), aplica migrações
  + trigger, roda suíte de auth.

### 9. Fechamento
- Atualizar docs: ADR-0003 (Proposed → Accepted), `PRODUCTION_READINESS.md`, `apps/web/README.md`.

---

## Configuração externa necessária (Supabase Dashboard — produção)

- [ ] Criar projeto Supabase e anotar `Project URL`, `anon key`, `service_role key`
      (Settings → API) e `JWT secret` (Settings → API → JWT Settings).
- [ ] Authentication → Sign In / Up: habilitar **Confirm email**.
- [ ] Authentication → URL Configuration:
  - **Site URL**: `https://condo-app-web-delta.vercel.app`
  - **Redirect URLs**: `https://condo-app-web-delta.vercel.app/auth/callback`,
    `https://condo-app-web-delta.vercel.app/reset-password`
- [ ] Authentication → Email Templates: personalizar Confirmation e Reset Password
      (botão/link com redirectTo correto).
- [ ] Authentication → SMTP: configurar SendGrid/Resend (entregabilidade, 16h OTP).
- [ ] **Segurança**: `service_role_key` e `JWT secret` apenas em ENV server-side;
      nunca no frontend, nele CI, nem em logs.
- [ ] (Opcional) Providers OAuth (Google/GitHub) posteriormente em Authentication → Providers.

## Configuração externa — ambiente local (`supabase/config.toml`)

- [ ] `site_url = "http://localhost:3001"` e `additional_redirect_urls` com callbacks locais.
- [ ] `enable_confirmations = true`.
- [ ] Email/OTP: **Inbucket nativo** do `supabase start` (UI em `http://localhost:54324`) —
      captura emails transacionais; nenhuma infra adicional.
- [ ] Anotar env vars impressas pelo `supabase start` para `apps/api/.env`.

## Configuração externa — plataformas

- [ ] **Render (API)**: adicionar `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
      `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`; remover `JWT_SECRET*`, `JWT_EXPIRES_IN`.
- [ ] **Vercel (Frontend)**: remover `JWT_SECRET` se exposto (não deveria estar);
      garantir `API_URL` apontando para a API (rewrites ADR-0002).
- [ ] **CI/CD**: provisionar ambiente de testes com Supabase local (etapa 8).

## Decisões definitivas

| Tema | Decisão |
|------|---------|
| Email em dev | **Inbucket** nativo do `supabase start` (porta 54324); sem Mailpit, sem infra extra |
| `condominiumId` no signup | Frontend envia em `user_metadata`; trigger extrai de `raw_user_meta_data` |
| Migração de usuários | **Reset de senha forçado** para todos os ativos; sem híbrida com bcrypt |
| Dependências legadas | `bcrypt` e criptografia legada removidos **imediatamente** |
| Validação de token (API) | **HS256** com `SUPABASE_JWT_SECRET`; `/uploads` valida assinatura **sem round-trip ao banco** |
| Refresh no Axios | Fila com **promise lock** para reqs concorrentes (Anexo B) |

## Anexo A — Trigger SQL (migração Prisma, SQL cru)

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
  RETURN new;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Reflete confirmação de email em public.users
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

## Anexo B — Interceptor Axios com promise lock (`apps/web/lib/axios.ts`)

```ts
import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';

export const api: AxiosInstance = axios.create({
  baseURL: '/api',
  withCredentials: true,
});

// Promise lock: apenas uma chamada de refresh por vez.
// Reqs concorrentes que recebem 401 aguardam a MESMA promise e repetem o request.
let refreshPromise: Promise<void> | null = null;

const isAuthEndpoint = (url?: string) =>
  url?.startsWith('/auth/login') ||
  url?.startsWith('/auth/register') ||
  url?.startsWith('/auth/refresh');

const refreshSession = (): Promise<void> => {
  if (!refreshPromise) {
    refreshPromise = api
      .post<void>('/auth/refresh')
      .catch((error) => {
        refreshPromise = null;
        window.location.assign('/login?redirect=' + encodeURIComponent(window.location.pathname));
        return Promise.reject(error);
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as
      | (InternalAxiosRequestConfig & { _retried?: boolean })
      | undefined;

    if (error.response?.status !== 401 || !original || isAuthEndpoint(original.url) || original._retried) {
      return Promise.reject(error);
    }

    original._retried = true; // evita loop infinito se o refresh falhar ou retornar 401

    try {
      await refreshSession();
      return await api(original);
    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  },
);
```