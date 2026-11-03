# ADR-0002: Estratégia de Autenticação Cross-Origin (Vercel + Render)

**Status:** Accepted
**Date:** 2026-07-30
**Last reviewed:** 2026-10-14
**Deciders:** Dev team

> **Revisão 2026-09-27.** O status era `Proposed`, mas **toda** a implementação descrita nas seçõesOpções/Consequências está no código: rewrites ativos em `next.config.ts`, `sameSite: 'lax'`, `baseURL: "/api"` no Axios e `middleware.ts` reativado protegendo `/dashboard`. O "Fluxo Atual" abaixo descreve o estado **anterior** à decisão e foi mantido como registro histórico.
>
> **Nota 2026-10-14.** No Next.js 16 a convenção `middleware.ts` foi renomeada para `proxy.ts` (função `export function proxy`) e o arquivo passou para `src/proxy.ts` (o projeto usa `src/`). A proteção de `/dashboard` descrita aqui é a mesma, só mudou o nome/local do arquivo.
>
> Uma dependência posterior: a origem da identidade passou a ser o Supabase Auth — ver [`0003-supabase-auth-migration.md`](0003-supabase-auth-migration.md). As duas ADRs são complementares: esta resolve **como o cookie chega ao browser**, a 0003 resolve **quem emite o token**.

---

## Context

Na data da decisão, o sistema usava **JWT armazenado em cookie httpOnly** (`auth-token`) para autenticação. Em produção, o frontend (Next.js) roda na **Vercel** e o backend (NestJS) no **Render**, em domínios diferentes:

- Frontend: deploy Vercel
- Backend: deploy Render

A configuração original do cookie usava `sameSite: 'none'` com `secure: true` para permitir o envio cross-origin. No entanto, essa abordagem enfrentava problemas crescentes:

1. **Bloqueio de third-party cookies** — Safari (ITP) e Firefox (ETP) bloqueiam cookies cross-origin por padrão. O Chrome está gradualmente eliminando suporte via iniciativa **Privacy Sandbox**.
2. **Sem domínio próprio** — não é possível usar um domínio compartilhado entre frontend e backend (ex: `app.meudominio.com` + `api.meudominio.com` com cookie de domínio `.meudominio.com`).
3. **Render free plan** — o backend desliga após 15 minutos de inatividade, adicionando latência de cold start que pode interagir mal com o timeout de funções serverless da Vercel.

### Fluxo Atual (na data da decisão — superado)

```
Browser (vercel.app)
  │
  │ POST /auth/login ──────────────────► api.onrender.com
  │                                         │
  │ ◄── Set-Cookie: auth-token=<JWT>        │
  │       httpOnly, sameSite=none, secure   │
  │                                         │
  │ GET /users/me (cookie: auth-token) ──► api.onrender.com
```

> Hoje o browser fala **sempre** com a própria origem (`/api/*`) e a Vercel faz o proxy. O cookie é `sameSite: 'lax'` e `secure` é condicional a `NODE_ENV === 'production'`.

## Opções Avaliadas

### Opção A — Next.js Rewrites (Proxy via Vercel)

Criar **rewrites** no `next.config.ts` para que o Vercel sirva de proxy para o backend. O frontend faz requisições para `/api/*` no mesmo domínio (`vercel.app`), e o Vercel encaminha para o Render.

```
Browser (vercel.app)
  │
  │ POST /api/auth/login ──────────────► Vercel Edge/Serverless
  │                                        │
  │                                        └──► api.onrender.com
  │                                              │
  │ ◄── Set-Cookie: auth-token=<JWT> ◄──────────┘
  │       (domínio: vercel.app)
  │       httpOnly, sameSite=lax, secure
  │
  │ GET /api/users/me (cookie: auth-token) ──► Vercel ──► api.onrender.com
```

**Mudanças necessárias:**
- Adicionar `async rewrites()` no `next.config.ts`
- Alterar `baseURL` do Axios de `NEXT_PUBLIC_API_URL` para `"/api"`
- Mudar `sameSite` no cookie de `'none'` para `'lax'`
- Simplificar/remover CORS (same-origin)

**Prós:**
- Cookie se torna **first-party** — funciona em todos os navegadores
- Elimina dependência de third-party cookies
- `sameSite: 'lax'` é mais seguro que `'none'`
- Permite reativar o `middleware.ts` (proteção de rota no Edge)
- Zero mudanças na lógica de autenticação do backend
- Mantém cookie httpOnly (proteção contra XSS)

**Contras:**
- Requer mudanças no frontend e backend
- Cada request conta como invocação de serverless function na Vercel (limite de 100k/mês no plano free)
- **Cold start do Render** pode timeoutar a Vercel (timeout de 30s no free, Render demora 30-50s para acordar)
- A latência do proxy adiciona ~5-10ms por request

---

### Opção B — Authorization Header com Token em Memória

Abandonar o cookie httpOnly e passar o JWT via cabeçalho `Authorization: Bearer <token>`. O token é armazenado em **memória** (React state/context), nunca em localStorage.

```
Browser (vercel.app)
  │
  │ POST /auth/login ──────────────────► api.onrender.com
  │ ◄── { access_token, user }
  │
  │ token ← access_token (armazenado em memória)
  │
  │ GET /users/me (Authorization: Bearer <token>) ──► api.onrender.com
```

**Mudanças necessárias:**
- Remover `setAuthCookie` / `clearCookie` do backend (opcional)
- Frontend: guardar token em estado React (não cookie/localStorage)
- Adicionar interceptor Axios para injetar `Authorization` header
- Remover `withCredentials` e dependência de cookie

**Prós:**
- Sem dependência de cookies — funciona em qualquer navegador
- Sem third-party cookie blocking
- Sem mudanças no CORS ou infraestrutura
- Implementação relativamente simples

**Contras:**
- Token exposto a XSS (qualquer script malicioso no frontend pode ler o token da memória)
- Ao recarregar a página ou fechar a aba, o token é perdido — usuário precisa logar novamente
- Para evitar relogin, seria necessário armazenar o token em localStorage (aumenta ainda mais risco XSS) ou implementar refresh token
- Perde a segurança do cookie httpOnly (não acessível via JS)

---

### Opção C — Authorization Header com localStorage

Similar à Opção B, mas persiste o token em **localStorage** para manter a sessão entre recargas de página.

```
Browser (vercel.app)
  │
  │ POST /auth/login ──────────────────► api.onrender.com
  │ ◄── { access_token, user }
  │
  │ localStorage.setItem("token", access_token)
  │
  │ GET /users/me (Authorization: Bearer <token>) ──► api.onrender.com
```

**Mudanças necessárias:**
- Mesmas da Opção B, com persistência em localStorage
- Ler token do localStorage no carregamento da página
- Limpar localStorage no logout

**Prós:**
- Persistência entre recargas de página
- Funciona em qualquer navegador
- Sem third-party cookie blocking

**Contras:**
- **Vulnerável a XSS** — qualquer script injetado na página rouba o token
- Necessário limpar localStorage manualmente no logout
- Mais suscetível a ataques de engenharia social que cookies httpOnly
- Não é possível definir flags de segurança (httpOnly, secure, sameSite)

---

### Opção D — Domínio Personalizado

Comprar um domínio (ex: `meucondominio.app`) e configurar:
- Frontend: `app.meucondominio.app` na Vercel
- Backend: `api.meucondominio.app` no Render (ou subdomínio)

O cookie é configurado com `domain: .meucondominio.app` e `sameSite: 'lax'`.

**Prós:**
- Solução definitiva — cookies first-party, sem bloqueio
- Sem necessidade de proxy ou mudança de arquitetura
- Profissional (domínio próprio)

**Contras:**
- **Custo adicional** (domínio ~R\$ 40-80/ano)
- Requer configuração de DNS (Vercel + Render)
- Não resolve o problema imediatamente (registro + propagação DNS)
- O Render free plan não permite domínio customizado sem upgrade ([fonte](https://render.com/docs/custom-domains))

---

### Opção E — Backend no Mesmo Serviço (Vercel Serverless ou Render Static)

Migrar o backend para **serverless functions na Vercel** (NestJS adaptado) ou o frontend para **static site no Render**, unificando o domínio.

**Prós:**
- Mesmo domínio → cookie first-party
- Infraestrutura unificada

**Contras:**
- NestJS não é nativamente serverless-friendly — requer adaptações (`@nestjs/platform-express` não roda diretamente em Vercel Edge/Serverless sem wrapper)
- Migração de alto esforço
- Render para frontend Next.js SSR tem limitações no plano free
- Mudança radical na arquitetura de deploy

---

## Decision

**We choose Option A: Next.js Rewrites (Proxy via Vercel).**

### Rationale

1. **Cookie httpOnly preservado.** A abordagem mantém o token inacessível via JavaScript, mantendo a boa postura de segurança atual contra XSS.

2. **First-party cookie.** Uma vez que o request passa pelo mesmo domínio da Vercel, o cookie é tratado como first-party pelo navegador, eliminando o bloqueio de third-party cookies.

3. **Código modificado, não lógica.** As alterações são de infraestrutura (rewrite no Next.js, `baseURL` do Axios, `sameSite` do cookie). A lógica de autenticação (geração de JWT, guards, validação) permanece intacta em ambos os lados.

4. **Preparação para middleware.** Com o cookie no mesmo domínio, o `middleware.ts` do Next.js pode ser reativado para proteger rotas no Edge, eliminando o flash de conteúdo não autorizado.

5. **Caminho evolutivo.** Se no futuro houver um domínio próprio, a migração é trivial — basta apontar o DNS para Vercel e Render, ajustar o `destination` do rewrite, e mudar o `sameSite` para `'lax'` (ou manter como está).

### Por que não as outras opções

| Opção | Motivo da Rejeição |
|-------|-------------------|
| **B (Memória)** | Perde sessão ao recarregar a página — UX inaceitável para um app usado diariamente |
| **C (localStorage)** | Risco de segurança XSS desnecessário; cookie httpOnly é estritamente superior |
| **D (Domínio)** | Domínio próprio tem custo; não ideal para MVP |
| **E (Mesmo serviço)** | Esforço de migração desproporcional ao problema; arquitetura atual é funcional |

## Consequences

### Positive

- Autenticação cross-origin funciona em Safari, Firefox e Chrome sem bloqueio
- `sameSite` muda de `'none'` (menos seguro) para `'lax'` (mais seguro)
- Permissão para reativar `middleware.ts` com proteção de rotas no Edge
- CORS pode ser simplificado ou desativado
- Nenhuma mudança na lógica de autenticação do backend (JWT, guards, services)

### Negative

- Cold start do Render pode causar timeout na Vercel (30s Vercel free vs 30-50s Render free)
  - **Mitigação:** Usar UptimeRobot (grátis) para pingar o backend a cada 5 min
- Cada request conta como invocação serverless na Vercel (limite de 100k/mês no free)
  - **Mitigação:** Para um app de condomínio com poucos usuários, dificilmente será atingido
- Latência adicional de ~5-10ms por request devido ao proxy
- Duas mudanças de configuração (frontend + backend) necessárias simultaneamente

### Neutral

- `NEXT_PUBLIC_API_URL` deixa de ser necessária (substituída por `API_URL` no lado servidor)
- Vercel passa a ser ponto único de entrada (single origin)
- Se o Render for substituído no futuro, só muda o `destination` no rewrite

## Implementation Steps

### 1. Frontend — `next.config.ts`

```ts
const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@condo-app/shared-types"],
  poweredByHeader: false,
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.API_URL}/:path*`,
      },
    ];
  },
};
```

Adicionar `API_URL` nas environment variables da Vercel:
```
API_URL=https://condo-api.onrender.com
```

### 2. Frontend — `lib/axios.ts`

```ts
export const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
});
```

### 3. Backend — `auth.controller.ts`

```ts
sameSite: "lax",  // antes: "none"
```

### 4. Backend — `main.ts` (opcional) — **não implementado**

CORS pode ser simplificado já que as requisições virão do mesmo domínio via proxy. Mantido como sugestão para o futuro:

```ts
const allowedOrigins = isProduction
  ? [] // ou false — CORS não é necessário com proxy
  : ['http://localhost:3001'];
```

> **Estado atual:** `main.ts` mantém CORS ativo em **todos** os ambientes, com `credentials: true` e whitelist de `CORS_ORIGIN` (split por vírgula, default `http://localhost:3001`). A simplificação acima não foi aplicada.

### 5. Reativar a proteção de rotas (`proxy.ts`) — **implementado**

Após confirmar que o cookie funciona como first-party, reativar a proteção de rotas no Edge (hoje em `src/proxy.ts`, ex-`middleware.ts`):

```ts
export function proxy(request: NextRequest) {
  const token = request.cookies.get("auth-token")?.value;
  const { pathname } = request.nextUrl;

  const isProtected = protectedRoutes.some((route) =>
    pathname.startsWith(route)
  );
  const isAuth = authRoutes.some((route) => pathname.startsWith(route));

  if (isProtected && !token) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuth && token) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}
```

## References

- [Next.js Rewrites Documentation](https://nextjs.org/docs/app/api-reference/next-config-js/rewrites)
- [MDN: Set-Cookie / SameSite](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie#samesitesamesite-value)
- [Chromium: SameSite Updates](https://www.chromium.org/updates/same-site)
- [WebKit: Tracking Prevention](https://webkit.org/tracking-prevention-policy/)
- [Render Free Plan Limits](https://render.com/docs/free-plan)
- [Vercel Free Plan Limits](https://vercel.com/docs/limits/overview)
