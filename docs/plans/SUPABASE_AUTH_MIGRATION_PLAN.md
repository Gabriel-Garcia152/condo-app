# Plano de Desenvolvimento — Migração da Autenticação para Supabase Auth

**Status:** Aprovado — **implementado** (concluído em 2026-08-05, revisado em 2026-09-12)
**Revisão:** 2026-09-12 — alpha: drop + reseed; clientes anon + service role; confirm email ligado; validação JWKS + fallback HS256
**Última conferência contra o código:** 2026-09-27
**Relacionado:** [ADR-0003](../adr/0003-supabase-auth-migration.md)
**Estratégia de dev:** Supabase CLI local (`supabase start`) — paridade com prod
**Dono do schema do trigger:** migração Prisma (SQL cru)

> ## ⛔ Documento histórico — congelado
>
> A migração **foi executada**. Este plano é o registro do que foi planejado e continua válido como
> histórico da decisão, mas **não é um guia passo a passo aplicável hoje**: alguns passos foram
> implementados de forma diferente (ver *Divergências* abaixo).
>
> **Correções aplicadas em 2026-09-27** (apenas falsidades e erros operacionais):
> 1. **Status** atualizado de "pronto para implementação" para "implementado".
> 2. **Anexo A** (trigger SQL) **confere** com a migração real
>    `20260913153816_add_supabase_auth_fields/migration.sql` — mantido como está, apenas anotado.
> 3. **Anexo B** (promise lock do Axios) estava desatualizado: descrevia um interceptor de uma
>    instância só; o real usa **duas** (`api` e `refreshApi`), detecta a página de auth pelo
>    `pathname`, tem guard `isRedirectingToLogin` e chama `/auth/logout` antes do redirect. Substituído
>    pelo código atual.
> 4. **Fluxo de verify/reset**: o real usa `verifyOtp({ email, token, type })` — não
>    `exchangeCodeForSession` nem `token_hash`. `refresh` usa `refreshSession()`, não `grant_type` cru.
> 5. **Contagem de testes**: 236 → **243** (API). A web tem 76.
> 6. Removida a menção a `32 chars` do secret (nunca implementado) — ver `../operations/PRODUCTION_READINESS.md` (M1).
>
> Para o estado atual da autenticação, use [`../reference/ARCHITECTURE.md`](../reference/ARCHITECTURE.md) e [`../adr/0003-supabase-auth-migration.md`](../adr/0003-supabase-auth-migration.md).

---

## Objetivo

Migrar a identidade de JWT próprio (bcrypt + `@nestjs/jwt`) para Supabase Auth
(GoTrue), preservando cookie `auth-token` httpOnly, guards/roles no NestJS e
garantindo homogeneidade entre desenvolvimento e produção. O app está em fase **alpha**
e a perda de dados é aceitável: usuários existentes são **recriados do zero (drop + reseed)**,
sem migração nem transição de credenciais.

## Princípios de homogeneidade

1. A API lê apenas ENV VARS — dev aponta para o Supabase local, prod para o projeto cloud.
2. `DATABASE_URL` de dev passa a ser o Postgres do Supabase local (porta 54322).
3. Trigger `auth.users → public.users` (usuário **e** membership PENDING) versionado como migração Prisma → idêntico nos dois bancos.
4. Seeding de dev via `auth.admin.createUser` (cria linha em `auth.users` de verdade).
5. CI roda `supabase start` para exercitar o mesmo caminho de código do prod.
6. Storage continua MinIO nos dois ambientes (ADR-0001) — eixo não move nesta migração.

---

## Etapas

### 1. Infraestrutura de desenvolvimento
- `npx supabase@latest init` → cria `supabase/config.toml` no repo.
- `supabase start` sobe GoTrue + Postgres 17 locais (portas 54321/54322). O SMTP é fornecido
  nativamente pelo **Inbucket** do stack local (UI em `http://localhost:54324`) — emails
  transacionais (confirmação/reset) são capturados localmente, sem infraestrutura extra.
- Remover/desabilitar serviço `postgres` do `docker-compose.yaml`; manter `minio`, `api`, `web`.
- Container `api` alcança o Supabase do host via **`host.docker.internal:54322`** — no Linux,
  adicionar `extra_hosts: ["host.docker.internal:host-gateway"]` ao serviço; `DATABASE_URL` de
  dev vira `postgresql://postgres:postgres@host.docker.internal:54322/postgres`.
- Workflow: `supabase start` + `docker compose up -d minio api web`.
- Documentar onboarding em `apps/api/.env.example` e `apps/web/README.md`.

### 2. Variáveis de ambiente
- Entram: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`
  (o `JWT secret` é usado apenas como **fallback HS256** da validação por JWKS).
- Saem: `JWT_SECRET`, `JWT_EXPIRES_IN`, `bcrypt` — **no commit do cutover** (o app não sobe sem eles até o swap das env vars).
- Atualizar `.env.example`, `apps/api/.env.example`, `docker-compose.yaml`, `docker-compose.prod.yaml`.
- Fail-fast no boot (`getOrThrow` das 4 vars); prod exige URL https + key forte.

### 3. Prisma — schema + trigger
- `User.emailVerified Boolean @default(false)`; `passwordHash` **removido** (sem bcrypt residual).
- `User.condominiumId String?` — preenchido no signup via `raw_user_meta_data` (o frontend envia
  `condominiumId` em `options.data.user_metadata` na chamada inicial de `signUp`).
- Nova migração Prisma com SQL cru: função `handle_new_user()` extrai `condominiumId` do JSON
  `raw_user_meta_data->>'condominiumId'` (uuid), insere em `public.users` **e cria a
  `CondominiumMembership` (PENDING)** no mesmo momento — criação atômica no banco, sem gap de
  membership no fluxo novo (was risco #2); trigger `on_auth_user_updated` reflete
  `email_confirmed_at → emailVerified`.
- `prisma generate` + `prisma migrate deploy` contra os dois bancos (SQL completo no Anexo A).

### 4. Backend — módulo auth
- `auth.module.ts`: provider com **dois clients** Supabase:
  - **anon** (`SUPABASE_URL` + `SUPABASE_ANON_KEY`) para register/login/refresh — preserva o fluxo
    de confirmação de email (service role **confirmaria usuários automaticamente**);
  - **service role** (`SUPABASE_SERVICE_ROLE_KEY`) apenas para ops admin (seed,
    `auth.admin.updateUserById`, `createUser`).
  `JwtModule` e `bcrypt` (e dependências de criptografia legadas) saem **no commit do cutover**.
- `jwt.strategy.ts`: validação do access token **por JWKS** (`/auth/v1/.well-known/jwks.json`)
  **com fallback HS256** (`SUPABASE_JWT_SECRET`) — cobre projetos que emitem RS256 ou HMAC.
  Checa `aud='authenticated'`/`iss`/leeway de `exp`; carrega usuário do Prisma por `sub`; mantém
  checks `isActive` + membership; retorna `{ id, email, role, condominiumId, companyId, isActive,
  membershipStatus }` (o `membershipStatus` é o que a política de acesso usa para exigir aprovação).
- Middleware `/uploads` (`main.ts`): valida **apenas a assinatura matemática** do access token
  (JWKS → fallback HS256 + `aud`/`iss`) — **sem round-trip ao banco** e sem consulta a `public.users`.
- `auth.service.ts`: `register` → `signUp` (client anon) + membership criada pelo trigger;
  `login` → `signInWithPassword`; novo `refresh` → `supabase.auth.refreshSession({ refresh_token })`.
- `auth.controller.ts`: cookie `auth-refresh-token` httpOnly; `POST /auth/refresh` **re-setando os
  dois cookies** (`auth-token` + `auth-refresh-token`); logout **limpa os dois** cookies.
- `users.service.ts`: troca de senha via `auth.admin.updateUserById`.

### 5. Backend — reset/verificação de email
- `POST /auth/forgot-password` → `resetPasswordForEmail(email, { redirectTo })`.
- `POST /auth/reset-password` → `verifyOtp({ email, token, type: 'recovery' })` (uso único,
  vinculado ao e-mail) **antes** de `auth.admin.updateUserById({ password })` — sem isso o endpoint
  vira reset de senha arbitrário (risco #3).
- `POST /auth/verify-email` → `verifyOtp({ email, token, type: 'email' })`. **Não** se usa
  `exchangeCodeForSession` nem `token_hash`: os templates de e-mail mandam `?token=..&email=..&type=email`.
- Rate limiting: estes endpoints herdam **apenas** o limite global (3 req/s, 20 req/min) — não há
  override por handler. Ver `../operations/PRODUCTION_READINESS.md` (L8).

### 6. Frontend
- `lib/axios.ts`: interceptor de 401 tenta `POST /api/auth/refresh` antes do logout, **com fila
  (promise lock)** — múltiplas requisições simultâneas que recebem 401 aguardam a **mesma** chamada
  de refresh, evitando chamadas duplicadas que invalidariam a sessão do GoTrue (Anexo B). São duas
  instâncias do Axios (`api` e `refreshApi`) para o refresh não disparar o próprio interceptor.
- Página de callback `app/auth/callback/page.tsx` (lê `token` e `email` do query string).
- `login-form.tsx`: ativar "Esqueceu a senha?" → `POST /auth/forgot-password`.
- `condominiumId` no cadastro: o web **não** chama `signUp` — faz `POST /auth/register` e a **API**
  monta o `user_metadata` a partir do `CreateUserDto` antes de chamar `signUp`, para o trigger injetar
  em `public.users`.
- **Confirm email ligado:** `signUp` **não retorna sessão/access token** — `auth-context` e o
  `register-form` ganham estado "verifique a caixa de entrada" (sem redirect imediato para
  `/dashboard`); o contrato atual do `IAuthResponse` na UI muda.
- `error-handler.ts`: mensagens "Email not confirmed" e expiração de OTP.

### 7. Dados e migração de usuários
- **Estratégia (alpha, perda de dados aceitável): drop + reseed.** Nenhum dado de usuário é
  preservado — **não há** conversão `public.users → auth.users`, reset forçado de senha, nem
  preservação de `User.id`/FKs. Isso elimina os riscos #1, #5, #8 e #11 do plano original.
- Remover `bcrypt` e dependências de criptografia legadas do `package.json` **no commit do
  cutover** (campo `passwordHash` não é mantido).
- Seeding de dev e prod (alpha) via `auth.admin.createUser` (cria linha em `auth.users` de verdade)
  + `auth.admin.updateUserById` para roles SYNDIC/ADMIN/WORKER, `companyId` e memberships
  APPROVED — o trigger cria o padrão RESIDENT.

### 8. CI
- Job de testes executa `supabase start` (i.e. `supabase/action`), aplica migrações
  + trigger, roda suíte de auth. `DATABASE_URL` de CI passa a apontar para a porta **54322**
  (Supabase local), substituindo o serviço `postgres` atual (porta 5432).
- **Concluído:** workflow em `.github/workflows/ci.yml`; env vars (`SUPABASE_*`/`DATABASE_URL`)
  agora são lidas dinamicamente de `supabase status -o env` (sem chaves hardcoded);
  fluxo validado end-to-end em stack limpo (start → migrate → **243 testes** na API; 76 na web).
  Contagem reconferida em 2026-09-27.

### 9. Fechamento
- Atualizar docs: `PRODUCTION_READINESS.md` (seção de autenticação) e `apps/web/README.md`
  (onboarding). ADR-0003 já está **Accepted**.
- **Concluído:** `PRODUCTION_READINESS.md` atualizado (itens auth marcados ⟳, novas entradas
  GoTrue/JWKS/triggers, L6 resolvido, env/DB/Docker/Test Coverage/changelog); `apps/web/README.md`
  com onboarding Supabase (start + Inbucket). Migração fechada.

---

## Configuração externa necessária (Supabase Dashboard — produção)

- [x] Criar projeto Supabase e anotar `Project URL`, `anon key`, `service_role key`
      (Settings → API) e `JWT secret` (Settings → API → JWT Settings) — usado como fallback
      da validação por JWKS.
- [x] Authentication → Sign In / Up: habilitar **Confirm email**.
- [x] Authentication → URL Configuration:
  - **Site URL**: `https://condo-app-web-delta.vercel.app`
  - **Redirect URLs**: `https://condo-app-web-delta.vercel.app/auth/callback`,
    `https://condo-app-web-delta.vercel.app/reset-password`
- [x] Authentication → Email Templates: personalizar Confirmation e Reset Password
      (botão/link com redirectTo correto). **Feito via config.toml + `supabase/templates/`
      (confirmation.html, recovery.html), já ativos localmente**; para produção, colar o
      conteúdo dos mesmos arquivos no dashboard.
- [ ] Authentication → SMTP: configurar SendGrid/Resend (entregabilidade, 16h OTP).
- [x] **Segurança**: `service_role_key` e `JWT secret` apenas em ENV server-side;
      nunca no frontend, nele CI, nem em logs. **Feito:** chaves hardcoded removidas do CI
      (etapa 8 — lidas de `supabase status -o env`); frontend não tem chaves; compose de dev
      usa apenas os defaults locais do `supabase start`; prod exige as vars (`:?`).
- [ ] (Opcional) Providers OAuth (Google/GitHub) posteriormente em Authentication → Providers.

## Configuração externa — ambiente local (`supabase/config.toml`)

- [x] `site_url = "http://localhost:3001"` e `additional_redirect_urls` com callbacks locais.
- [x] `enable_confirmations = true`.
- [x] Email/OTP: **Inbucket nativo** do `supabase start` (UI em `http://localhost:54324`) —
      captura emails transacionais; nenhuma infra adicional.
- [x] Anotar env vars impressas pelo `supabase start` para `apps/api/.env`.
      **Feito:** `.env` local atualizado (DATABASE_URL 54322 + `SUPABASE_*`; `JWT_SECRET*` removidos).
- [x] Container `api` do compose: `extra_hosts: ["host.docker.internal:host-gateway"]` (Linux)
      e `DATABASE_URL=postgresql://postgres:postgres@host.docker.internal:54322/postgres`.

## Configuração externa — plataformas

- [x] **Render (API)**: adicionar `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
      `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`; remover `JWT_SECRET*`, `JWT_EXPIRES_IN`.
- [x] **Vercel (Frontend)**: remover `JWT_SECRET` se exposto (não deveria estar);
      garantir `API_URL` apontando para a API (rewrites ADR-0002).
- [x] **CI/CD**: provisionar ambiente de testes com Supabase local (etapa 8).

## Decisões definitivas

| Tema | Decisão |
|------|---------|
| Email em dev | **Inbucket** nativo do `supabase start` (porta 54324); sem Mailpit, sem infra extra |
| `condominiumId` no signup | Frontend envia em `user_metadata`; trigger extrai de `raw_user_meta_data` |
| Migração de usuários | **Drop + reseed** do zero (alpha) — sem reset forçado, sem conversão de ids |
| Confirmação de email | **Ligada** em dev e prod (fluxo completo com Inbucket; register mostra "verifique seu email") |
| Cliente Supabase (API) | **Dois clients**: anon p/ register/login/refresh; service role só p/ ops admin |
| Dependências legadas | `bcrypt`/`JwtModule` removidos **no commit do cutover** — concluído (swap das env vars) |
| Validação de token (API) | **JWKS com fallback HS256**; `/uploads` valida assinatura **sem round-trip ao banco** |
| Refresh no Axios | Fila com **promise lock** para reqs concorrentes (Anexo B) |

## Riscos, lacunas e decisões pendentes

> Revisão 2026-09-12 — após as decisões de **drop + reseed** (alpha, perda de dados aceitável),
> clientes **anon + service role**, **confirm email ligado** e validação **JWKS + fallback HS256**.
> Itens do plano original marcados **Resolvido** foram eliminados pelas novas decisões.

### Críticos — resolvidos pelas novas decisões

1. **Preservar `User.id` na migração de usuários.** `Request.requesterId`, `Budget.workerId` e
   `CondominiumMembership.userId` referenciam `public.users.id`. ~~Reset forçado não garante o mesmo
   uid~~ → **Resolvido:** alpha adota **drop + reseed**; nenhum usuário é convertido, `auth.admin
   .createUser` gera ids novos e as FKs são re-apontadas pelo reseed (sem script de cutover).

2. **Criar a `CondominiumMembership` (PENDING) no fluxo novo.** Hoje o `register` grava `User` +
   vínculo PENDING em transação (`auth.service.ts`). ~~API faz upsert pós-signUp~~ → **Resolvido:**
   o trigger `handle_new_user()` (Anexo A) cria o `User` **e** a `CondominiumMembership(PENDING)`
   a partir do `condominiumId` do `raw_user_meta_data` — criação atômica no banco, sem chamada
   extra e sem janela de orfanato. O `condominiumId` segue opcional no formulário.

### Segurança — fechar antes do merge do módulo auth

3. **`/auth/reset-password` não pode trocar senha sem validar o OTP.** Trocar via
   `auth.admin.updateUserById` exige `verifyOtp({ type: 'recovery', token_hash })` **antes**, com
   bind ao e-mail/usuário e uso único. Sem isso, endpoint vira reset de senha arbitrário.

4. **Validação do access token com `aud`/`iss`/`alg` explícitos.** Checar `aud = 'authenticated'`
   (e `iss` do projeto) no `jwt.strategy` e no middleware de `/uploads` — sem isso, JWTs
   `anon`/`service_role` (longevos) do mesmo projeto passam na validação matemática. **Atualizado:**
   a validação é por **JWKS** (`/auth/v1/.well-known/jwks.json`) **com fallback HS256**
   (`SUPABASE_JWT_SECRET`). Documentar leeway de `exp`.

5. **`/uploads` sem revogação de `isActive`.** Assinatura pura permite ler arquivos até `exp` após
   desativação da conta. Aceitável para MVP, mas: reduzir `exp` do access token, ou migrar para
   bucket privado + signed URL (MinIO suporta), e registrar a janela máxima tolerada.

6. **Cookies de sessão.** `auth-refresh-token` com `path=/api/auth` (não trafega em toda
   requisição), `httpOnly`, `secure`, `sameSite='lax'`; **logout limpa os dois cookies** (`auth-token`
   + `auth-refresh-token`); `POST /auth/refresh` **re-seta os dois**.

### Design — decidir e anotar como check-list

7. **Rotação de refresh entre abas.** O promise-lock do Anexo B é por aba; duas abas geram dois
   refreshes concorrentes e o GoTrue invalida a sessão (reuso). Mitigação: `BroadcastChannel` para
   compartilhar o lock, ou aceitar como limitação documentada.

8. **Provisionamento de SYNDIC/WORKER.** ~~Trigger fixa `role='RESIDENT'` sem fluxo~~ →
   **Resolvido:** o reseed usa `auth.admin.createUser` + `auth.admin.updateUserById` para definir
   `role`, `companyId`, `condominiumId` e memberships APPROVED (o trigger cria o padrão RESIDENT).

9. **Fonte de verdade de "usuário desativado".** Existem agora `User.isActive` (local) e a
   suspensão do GoTrue (`auth.admin`). Definir qual orquestra o outro (ex.: `isActive` espelha a
   suspensão via trigger/job, ou o app consulta o Supabase na validação) para não duplicar estado.
   **Resolvido (D-9):** `User.isActive` local é a fonte; a suspensão é acionada via `auth.admin`
   (o trigger `on_auth_user_updated` continua sincronizando `email_confirmed_at`).

10. **Reenvio de confirmação de e-mail.** Com "Confirm email" habilitado, o registro exige clique no
    link. **Resolvido:** `POST /auth/resend-confirmation` implementado via `anon.auth.resend({ type: 'signup' })`
    (usa `WEB_APP_URL/auth/callback` como `emailRedirectTo`); o `register-form` exibe estado
    "verifique seu e-mail" com botão **Reenviar e-mail de confirmação** (feedback de sucesso/erro).

### Cutover — simplificado pelo alpha

11. **Sequência de cutover.** ~~Conversão de usuários sem janela de login~~ → **Resolvido:**
    (a) `prisma migrate deploy` (schema + trigger) nos dois bancos; (b) swap das env vars
    (`SUPABASE_*` entram, `JWT_SECRET*`/`bcrypt` saem) **no mesmo commit** da remoção de
    `JwtModule`/`bcrypt`/`PasswordService` — o app não sobe em estado intermediário; (c) reseed.
    **Concluído:** `PasswordModule`/`bcrypt`/`@nestjs/jwt` removidos, env vars trocadas e seed de
    dev (`auth.admin.createUser`) aplicado e validado.
    Rollback: reverter o commit (env antigas continuam válidas enquanto `auth.users` e
    `public.users` coexistem).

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

> **Conferido em 2026-09-27.** O código abaixo é o que está em `apps/web/lib/axios.ts`. A primeira
> versão deste anexo usava **uma** instância do Axios e detectava endpoints de auth pela URL; o
> real usa **duas** instâncias (`api` com interceptor, `refreshApi` sem) — necessário para que o
> próprio `POST /auth/refresh` não dispare o interceptor recursivamente — e detecta a página de
> auth pelo `pathname`. Há ainda um guard `isRedirectingToLogin` para evitar redirects duplicados,
> e o `POST /auth/logout` é chamado (best-effort) antes de redirecionar.

```ts
import axios, { type InternalAxiosRequestConfig } from "axios";

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

export const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
});

const refreshApi = axios.create({
  baseURL: "/api",
  withCredentials: true,
});

let refreshPromise: Promise<boolean> | null = null;
let isRedirectingToLogin = false;

async function tryRefresh(): Promise<boolean> {
  await refreshApi.post("/auth/refresh");
  return true;
}

function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = tryRefresh()
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function redirectOnce() {
  if (!isRedirectingToLogin && typeof window !== "undefined") {
    isRedirectingToLogin = true;
    window.location.href = "/login";
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status !== 401 || typeof window === "undefined") {
      return Promise.reject(error);
    }

    const { pathname } = window.location;
    const isAuthPage =
      pathname.startsWith("/login") ||
      pathname.startsWith("/register") ||
      pathname.startsWith("/forgot-password") ||
      pathname.startsWith("/reset-password");

    if (isAuthPage) {
      return Promise.reject(error);
    }

    const config = error.config as RetryableConfig | undefined;

    if (config?._retry) {
      redirectOnce();
      return Promise.reject(error);
    }
    if (config) config._retry = true;

    const refreshed = await refreshSession();

    if (!refreshed) {
      try {
        await refreshApi.post("/auth/logout");
      } catch {
        // best-effort cookie cleanup
      }
      redirectOnce();
      return Promise.reject(error);
    }

    return api(config!);
  },
);
```