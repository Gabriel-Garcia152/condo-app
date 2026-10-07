# Plano de Desenvolvimento — PWA (Instalável + Leitura Offline)

**Status:** Aprovado — **ainda não implementado** (confirmado em 2026-09-27: sem `manifest.ts`, sem `sw.js`, sem `next-pwa`)
**Revisão:** 2026-09-14 — fase 1: instalável + leitura offline; hooks de push apenas reservados no service worker (sem backend); particionamento de cache por usuário recomendado (decisão pendente)
**Escopo:** frontend apenas (workspace npm `web`, em `apps/web`) — backend e infra **não mudam**
**Framework:** Next.js 16.2.9 (App Router) + `@ducanh2912/next-pwa` (Workbox)
**Relacionado:** [ADR-0002](../adr/0002-cross-origin-authentication-strategy.md) (rewrites `/api/*`, adota-se same-origin no SW), [ADR-0003](../adr/0003-supabase-auth-migration.md) (cookies httpOnly)

> **Plano ativo — NÃO é histórico.** Use-o como guia de implementação.
> **Conferido contra o código em 2026-09-27.** Cinco correções aplicadas, para que o plano não
> produza código incompatível com o monorepo atual:
> 1. O workspace do web se chama **`web`**, não `@condo-app/web` (só a API usa escopo). Todos os
>    comandos `pnpm -w @condo-app/web …` foram convertidos para `npm run -w web …`.
> 2. O repositório é **npm** (`package-lock.json`), não pnpm — todos os comandos usam `npm`.
> 3. As rotas cacheadas estavam no plural: o código usa o **singular** (`/api/request`,
>    `/api/condominium`), e `GET /api/attachments/by-request/:id` também. `GET /api/requests/:id`
>    virou `GET /api/request/:id`; `GET /api/users/me` existe (`/users/me`, antes de `/:id`).
> 4. O `runtimeCaching` de imagens deve mirar `/uploads/*` **via rewrites na Vercel** — o proxy
>    `/api/*` não cobre `/uploads`, então em produção essa origem é cross-origin.
> 5. `GET /health` existe e não `GET /health/live` como única opção; `GET /condominium/:id/stats`
>    e `GET /users/prospects` também são leituras cacheáveis relevantes.

---

## Objetivo

Transformar o Condo Garcia em um PWA **instalável** com suporte a **leitura offline**
dos dados autenticados, e reservar os **hooks de notificação push** no service worker
para uso posterior (roadmap de notificações). Nenhuma mutação é enfileirada nesta fase:
criar/editar solicitações, subir anexos, trocar senha etc. **continuam exigindo rede** —
o usuário é avisado por um banner de conectividade em vez de ver "travar".

## Escopo (fase 1)

**Inclui:**
- Manifest nativo + `theme-color`/ícones → **instalável** (critério Lighthouse installability).
- Service worker com precache do shell de build (chunks hasheados via Workbox).
- Leitura offline: **HTML de navegação** (após 1ª visita) e **GETs autenticados de leitura**
  cacheados com `NetworkFirst` (dado mais recente enquanto estiver offline).
- Imagens `/uploads/*` cacheadas com `CacheFirst` (nomes uuid imutáveis — avatares/anexos).
- Banner "Você está offline" na área `/dashboard`.
- Hooks `push`/`notificationclick` no SW (**sem** lógica de subscribe / sem backend).
- Ícones PNG gerados por script (`sharp`, dev-only) e commitados.

**Exclui (fases futuras):**
- Notificações push completas (requer VAPID + endpoint de subscribe no backend).
- Offline-first com **fila de mutações** (IndexedDB + sync ao reconectar) e invalidação de
  cache após mutação.
- OAuth/instalação via loja (muito além do roadmap).

---

## Avaliação da estrutura atual (baseline)

| Área | Estado atual | Impacto PWA |
|------|--------------|-------------|
| Manifest | **Inexistente** — `layout.tsx:22-25` só define `title`/`description` | Sem manifesto não há instalação |
| Service worker | **Inexistente** — sem lib, sem registro, sem build artifact | Precisa criar geração no build |
| Ícones | `public/` só tem SVGs default (`file.svg`, `globe.svg`, etc.) | Falta ícone 192/512 maskable + apple-touch |
| API origin | Same-origin via rewrites (`next.config.ts:8-21`) — `/api/*` → backend | 1 único SW cobre tudo; sem CORS |
| Uploads | Estáticos em `/uploads` (`apps/api/src/main.ts:68-69`), proxied | CacheFirst para imagens (nomes imutáveis) |
| Sessão | Cookies httpOnly + `withCredentials` (`apps/web/lib/axios.ts:7-10`) | Fetch do SW herda cookies; refresh com promise-lock (`axios.ts:17-34`) |
| Fontes | `next/font/google` self-hosted (`layout.tsx:7-20`) | Offline-safe no build (sem CDN) |
| Renderização | SSR/dinâmico; páginas de dashboard sem layout compartilhado | HTML offline exige `NetworkFirst` para navigations (regra dedicada) |
| Render das imagens | `<img>` puro (`dashboard/page.tsx:46`, `avatar-upload.tsx:53`, request-form, request-attachments) | Cache é via SW; sem `next/image` para `/uploads` |
| Push | **Inexistente** (roadmap) | SW só reserva handlers |

**Conclusão:** a base é favorável (mesmo origin, cookies, fonts self-hosted). Falta tudo
que é "hoje zero": manifest, ícones, metadados móveis e o service worker.

---

## Etapas

### 1. Dependência e configuração do build
- Instalar `@ducanh2912/next-pwa` como dependência do workspace `web` (Workbox embarcado).
- Ajustar `next.config.ts`:
  - `withPWA({ dest: "public", register: false, disable: NODE_ENV === "development",
    disableWorkboxWarningsToLogs: true, workboxOptions: { ... } })`.
  - Preservar intactos: `output: "standalone"` (`next.config.ts:4`), `transpilePackages`,
    rewrites de `/api/*` (`next.config.ts:8-21`).
  - **Risco de integração:** o plugin é CJS; se o loader rejeitar o uso em `next.config.ts`
    (TS), converter para `next.config.mjs` mantendo o mesmo `default export`.
- `.gitignore` do `apps/web`: ignorar artefatos de build do SW
  (`public/sw.js`, `public/sw.js.map`, `public/workbox-*.js`, `public/precache-manifest.*`).

### 2. Manifest + metadados (nativo App Router)
- Criar `apps/web/src/app/manifest.ts` (`MetadataRoute.Manifest`):
  `name`, `short_name`, `description`, `start_url: "/dashboard"`, `scope: "/"`,
  `display: "standalone"`, `background_color`/`theme_color` compatíveis com o tema zinc
  (#09090b), `icons` [192, 512, maskable-512].
  - Usar **manifest nativo** (`app/manifest.ts`) e `manifest: false` no plugin, evitando
    conflito de `<link rel="manifest">` injetado por duas fontes.
- Atualizar `apps/web/src/app/layout.tsx`:
  - `export const viewport = { themeColor: "#09090b", width: "device-width", initialScale: 1, viewportFit: "cover" }`.
  - Em `metadata`: `applicationName`, `appleWebApp { capable: true, title, statusBarStyle }`,
    `formatDetection`, `icons.apple: "/icons/apple-touch-icon.png"` (Anexo B).

### 3. Ícones
- Adicionar `sharp` como devDependency do `apps/web`.
- Script `apps/web/scripts/generate-icons.mjs` (Anexo E): gera e grava em `public/icons/`:
  `icon-192.png`, `icon-512.png`, `maskable-512.png` (safe-zone ≥ 80%), `apple-touch-icon.png` (180px).
- Rodar 1x e **commitar os PNGs** (runtime não depende de `sharp`).

### 4. Service worker — rotas de cache e hooks (Anexos C e D)
- Registro manual: `register: false` + componente client `components/pwa/sw-register.tsx`
  (Anexo F) registrando `/sw.js` pós-load, apenas em `production`.
- `workboxOptions.runtimeCaching` (ordem importa — primeiro match vence):
  1. **Navegação (app shell HTML)**: `{ urlPattern: ({request}) => request.mode === "navigate", handler: "NetworkFirst" }`
     com `cacheName: "condo-app-pages"` — a 1ª visita online cacheia o HTML; offline navega
     pelo shell salvo.
  2. **Auth**: `{ urlPattern: ({url}) => url.pathname.startsWith("/api/auth"), handler: "NetworkOnly" }`
     — sessão/tokens nunca cacheados.
  3. **GETs de leitura autenticados**: `NetworkFirst` (TTL ~5 min) com regex sobre pathname:
     `/api/request`, `/api/request/:id`, `/api/attachments/by-request/:id`, `/api/users/me`,
     `/api/condominium`, `/api/condominium/:id/members`, `/api/condominium/:id/stats`,
     `/api/users/prospects`, `/api/health`. Offline → última resposta sincronizada.
  4. **Imagens `/uploads/*`**: `CacheFirst` (nomes uuid imutáveis), `maxAgeSeconds` ~30d.
     ⚠️ O rewrite do `next.config.ts` cobre **apenas `/api/:path*`** — `/uploads` **não** é
     proxied. Em produção (Vercel) essa URL é cross-origin e a regra `CacheFirst` só funciona
     para o próprio domínio. Opções: adicionar um rewrite para `/uploads/:path*` ou tratar
     `/uploads` como `StaleWhileRevalidate` cross-origin. Ver *Decisões em aberto*.
  5. **Mutações** (POST/PUT/PATCH/DELETE): não casam nenhuma regra → rede pura (padrão).
- **Custom worker** (`customWorkerSrc` do plugin) — Anexo D — com handlers `push`,
  `notificationclick`, `notificationclose` e constante `VAPID_PUBLIC_KEY = ""` (placeholder).
  Sem subscribe, sem comunicação com backend nesta fase.

#### 4.b Particionamento do cache por usuário *(recomendado — decisão pendente)*
O cache `NetworkFirst` dos GETs é por URL e **não** sabe qual usuário gravou a resposta.
Em dispositivo compartilhado (tablet de portaria), o próximo dono do aparelho pode ler, em
offline, dados do usuário anterior. O SW não lê cookies httpOnly, então a chave vem de um
handshake postMessage: o app envia `{type:'user-scope', id: user.id}` ao usar a sessão
e **limpa o scope no logout**; o SW prefixa `cacheName`/chave dos GETs `/api` com esse id.
Sem esse item, o cache compartilhado é o comportamento padrão (risco documentado).

### 5. UX offline
- Hook `hooks/use-online-status.ts` (`navigator.onLine` + eventos `online`/`offline`).
- Componente `components/ui/offline-banner.tsx`: banner fixo topo, apenas no dashboard,
  com "Você está offline — mostrando dados salvos".
- Como as páginas de dashboard não têm `layout.tsx`, criar `app/dashboard/layout.tsx`
  (client) renderizando `<OfflineBanner />` + `{children}` — shell único, sem tocar as páginas.
- App code de dados **não muda**: o cache de leitura é resolvido no SW.

### 6. Verificação e validação
- `npm run lint`, `npm run test`, `npm run build` (na raiz; os workspaces têm os scripts).
- Build de produção (`next start`) e checklist manual:
  - [ ] Toolbar Chrome → Lighthouse PWA ≥ 90 / installable
  - [ ] Prompt "Adicionar à tela inicial" aparece; ícones 192/512/maskable OK
  - [ ] `public/sw.js` gerado; registro ativo em produção (devtools → Application → Service workers)
  - [ ] Visitar `/dashboard` com rede → **desligar rede** → recarregar: shell + dados das
        últimas cards servidos do cache (NetworkFirst)
  - [ ] Imagens de avatar/anexo carregadas offline (CacheFirst `/uploads`)
  - [ ] Mutações offline falham com erro tratado + banner (sem crash silencioso)
  - [ ] `sw.js` contém `push`/`notificationclick`
  - [ ] Dev (HMR) segue sem SW ativo.
- (Opcional) Passo de CI: pós-build, assert de que `sw.js` existe e `manifest.ts` é exportado.

---

## Configuração externa necessária

- **Nenhuma infra nova.** O SW atua em secure context: localhost dev é isento; produção
  (Vercel/Render) já é HTTPS. Ícones ficam em `public/icons/` (copiados pelo `standalone`).
- Verificar `API_URL` quando a app roda em container — as rewrites (`next.config.ts:8-21`)
  já cobrem `/api` e `/uploads` com o mesmo origin (requisito para o SW funcionar).

## Decisões definitivas (fase 1)

| Tema | Decisão |
|------|---------|
| SW | `@ducanh2912/next-pwa` (Workbox) — precache automático do shell de build |
| Manifest | **Nativo** `app/manifest.ts`; plugin com `manifest: false` |
| Registro do SW | Manual (`register: false`) via componente client — mais controle e testável |
| Ícones | `sharp` dev-only + PNGs commitados; 192/512/maskable + apple-touch 180 |
| Leitura offline | `NetworkFirst` (HTML navegação + GETs `/api` leitura) e `CacheFirst` (`/uploads`) |
| Mutações offline | Bloqueadas na rede (sem fila nesta fase); banner avisa |
| Push | Só hooks no SW + placeholder VAPID; sem subscribe/backend (fase futura) |
| Dev | SW desabilitado em development (HMR); validação só no build prod |
| Cache multi-usuário | **4.b recomendado (handshake postMessage)** — decisão pendente |

## Riscos, lacunas e decisões pendentes

1. **Cache compartilhado entre usuários** (4.b). Em dispositivo compartilhado, leitura offline
   pode expor dados do usuário anterior. Mitigação proposta no item 4.b (handshake
   `user-scope`) — **decidir se entra nesta fase**.
2. **Dados desatualizados entre reconnect.** `NetworkFirst` com TTL ~5 min: após uma mutação
   feita por outro device, o dado cacheado pode ficar velho até o próximo sync online.
   Aceitável na fase 1; invalidação pós-mutação (broadcast no SW) fica para fase 2.
3. **Push não é funcional nesta fase** — apenas handlers prontos; o recurso completo depende
   de VAPID + endpoint de subscribe no backend (roadmap notificações).
4. **Integração CJS/ESM do plugin com `next.config.ts`.** Se o loader rejeitar, usar
   `next.config.mjs` (mesmo `default export`) — sem perda de config.
5. **Navegação offline depende de 1ª visita online** (NetworkFirst de navigations não
   pré-cacheia HTML SSR). Comportamento esperado; o shell vira "ultima sessão".
6. **Compatibilidade Workbox × Next 16.** Validar na primeira execução do `npm run build`
   (versões do plugin vs framework) antes de avançar as etapas 4-6.
7. **`start_url: "/dashboard"` redireciona para `/login` quando deslogado**
   (`middleware.ts:21-25`) — instalação abre login se a sessão expirou; comportamento aceito.
8. **`/uploads` não é coberto pelos rewrites** (o `next.config.ts` só faz proxy de `/api/:path*`).
   Em produção, a `CacheFirst` da regra 4 do Anexo C só cachearia se a imagem servida estiver
   na **mesma origem** do app — o que não é o caso. **Decidir entre:**
   (a) adicionar `source: "/uploads/:path*"` aos rewrites; ou
   (b) trocar a regra 4 para `StaleWhileRevalidate` e aceitar cross-origin; ou
   (c) usar `S3_PUBLIC_URL`/`LOCAL_PUBLIC_URL` como origem e deixar o SW tratar o host.
   Recomendação: (a) — mantém a mesma origem e o `httpOnly` do middleware de `/uploads` continua
   valendo.

---

## Anexo A — Configuração `next.config.ts` (alterações)

```ts
import type { NextConfig } from "next";
import withPWA from "@ducanh2912/next-pwa";

const nextConfig: NextConfig = {
  // ...config existente preservado (standalone, transpilePackages, rewrites de /api/*)...
  // workboxOptions: Anexo C
};

export default withPWA({
  dest: "public",
  register: false,
  manifest: false,
  disable: process.env.NODE_ENV === "development",
  disableWorkboxWarningsToLogs: true,
  workboxOptions: {
    cleanupOutdatedCaches: true,
    runtimeCaching: /* Anexo C */,
  },
})(nextConfig);
```

## Anexo B — `app/manifest.ts` e metadados

```ts
// apps/web/src/app/manifest.ts
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Condo Garcia — Gestão de condomínios",
    short_name: "Condo Garcia",
    description: "Gestão de condomínios",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#09090b",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
```

```ts
// apps/web/src/app/layout.tsx (delta)
export const viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  applicationName: "Condo Garcia",
  title: "Condo Garcia",
  description: "Gestão de condomínios",
  appleWebApp: { capable: true, title: "Condo Garcia", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  icons: { apple: "/icons/apple-touch-icon.png" },
};
```

## Anexo C — `workboxOptions.runtimeCaching`

```ts
runtimeCaching: [
  // 1. App shell HTML (navegação) — offline navega pela última sessão
  {
    urlPattern: ({ request }) => request.mode === "navigate",
    handler: "NetworkFirst",
    options: {
      cacheName: "condo-app-pages",
      networkTimeoutSeconds: 4,
      cacheableResponse: { statuses: [0, 200] },
    },
  },
  // 2. Auth — nunca cachear sessão/tokens
  {
    urlPattern: ({ url }) => url.pathname.startsWith("/api/auth"),
    handler: "NetworkOnly",
  },
  // 3. GETs de leitura autenticados — NetworkFirst (último dado sincronizado offline)
  //    Rotas conferidas contra os controllers em 2026-09-27: /request (singular),
  //    /attachments/by-request, /users/me, /users/prospects, /condominium,
  //    /condominium/:id/members, /condominium/:id/stats, /health.
  {
    urlPattern: ({ url }) =>
      /^\/(api\/(request|attachments\/by-request|users\/(me|prospects)|condominium|health))/.test(
        url.pathname,
      ),
    handler: "NetworkFirst",
    options: {
      cacheName: "condo-app-api",
      networkTimeoutSeconds: 4,
      expiration: { maxEntries: 200, maxAgeSeconds: 300 },
      cacheableResponse: { statuses: [0, 200] },
    },
  },
  // 4. Imagens /uploads/* — nomes uuid imutáveis → CacheFirst
  //    ⚠️ Requer rewrite de /uploads no next.config.ts em produção (ver *Decisões em aberto*)
  {
    urlPattern: ({ url }) => url.pathname.startsWith("/uploads"),
    handler: "CacheFirst",
    options: {
      cacheName: "condo-app-uploads",
      cacheableResponse: { statuses: [0, 200] },
      expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
    },
  },
],
```

> Mutações (POST/PUT/PATCH/DELETE) não casam nenhuma regra → comportamento de rede padrão.

## Anexo D — Custom worker (push hooks + escopo por usuário)

```ts
// apps/web/sw/custom.ts — mesclado ao SW pelo customWorkerSrc do plugin
/// <reference lib="webworker" />
export {};

declare const self: ServiceWorkerGlobalScope;
const VAPID_PUBLIC_KEY = ""; // placeholder — backend de push é fase futura

let userScope: string | null = null;
const apiCacheName = () => (userScope ? `condo-app-api:${userScope}` : "condo-app-api");

self.addEventListener("message", (event) => {
  if (event.data?.type === "user-scope") {
    userScope = event.data.id ?? null; // null no logout → limpa escopo
  }
});

self.addEventListener("push", (event) => {
  const data = event.data?.json();
  event.waitUntil(
    self.registration.showNotification(data?.title ?? "Condo Garcia", {
      body: data?.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? "/dashboard";
  event.waitUntil(self.clients.openWindow(url));
});
```

> O item **4.b** usa `userScope` para particionar as chaves dos GETs `/api` (Anexo C, regra 3).
> Sem ele, mantém `cacheName` fixo (cache compartilhado — risco #1).

## Anexo E — Geração de ícones (`sharp`, dev-only)

```js
// apps/web/scripts/generate-icons.mjs — npm run -w web exec node scripts/generate-icons.mjs
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

await mkdir("public/icons", { recursive: true });

const mkIcon = async (size, padding, file) => {
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
       <rect width="100%" height="100%" rx="${(size * 0.2).toFixed(0)}" fill="#18181b"/>
       <text x="50%" y="54%" font-family="sans-serif" font-size="${size * 0.55}"
             fill="#fafafa" text-anchor="middle" dominant-baseline="middle">C</text>
     </svg>`,
  );
  await sharp(svg).resize(size, size).png().toFile(`public/icons/${file}`);
};

await mkIcon(192, 0, "icon-192.png");
await mkIcon(512, 0, "icon-512.png");
await mkIcon(512, 0.1, "maskable-512.png"); // padding 10% → safe-zone ≥ 80%
await mkIcon(180, 0, "apple-touch-icon.png");
```

## Anexo F — Registro do SW e banner offline

```tsx
// apps/web/components/pwa/sw-register.tsx — registra /sw.js apenas em produção
"use client";
import { useEffect } from "react";

export function SwRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
```

```ts
// apps/web/hooks/use-online-status.ts
"use client";
import { useEffect, useState } from "react";

export function useOnlineStatus() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return online;
}
```

```tsx
// apps/web/src/app/dashboard/layout.tsx — shell do dashboard (novo)
"use client";
import { OfflineBanner } from "@/components/ui/offline-banner";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <OfflineBanner />
      {children}
    </>
  );
}
```

- `OfflineBanner` usa `useOnlineStatus()` e renderiza nada quando online; quando offline,
  banner fixo: "Você está offline — mostrando dados salvos".
- Montar `<SwRegister />` no `<Providers>` de `apps/web/src/providers.tsx` (ou no
  `RootLayout`).
- Para o item 4.b, o `auth-context` envia `{type:'user-scope', id}` no login/sync de
  sessão e `{type:'user-scope', id:null}` no logout.