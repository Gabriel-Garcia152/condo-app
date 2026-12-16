# Condo Garcia - Frontend (Web)

Frontend do Sistema de Gestão de Condomínios, desenvolvido com Next.js (App Router), React 19 e Tailwind CSS v4.

---

## Estrutura de Pastas

```
apps/web/
├── components/
│   ├── auth/              # login-form, register-form, forgot-password-form,
│   │                      # reset-password-form, avatar-upload
│   ├── requests/          # request-card, request-detail, request-form,
│   │                      # request-edit-dialog, request-attachments, status-actions,
│   │                      # budget-panel, rating-section
│   ├── bloqueios/         # restriction-dialogs (bloqueios de prestador/empresa)
│   ├── admin/             # admin-dashboard, company-edit-dialog,
│   │                      # condominium-edit-dialog, user-permissions-dialog
│   ├── condominium/       # condominium-search, join-condominium-dialog, pending-approval
│   ├── navigation/        # dashboard-shell (sidebar + header), condominium-select-menu
│   ├── landing/           # landing page
│   └── ui/                # button, input, card, dialog, table, badge… (shadcn/ui)
├── lib/                   # axios.ts (interceptor de refresh), error-handler.ts,
│                          # admin-users, cnpj, condominium-link, service-area, utils
├── providers/             # auth-context.tsx (AuthProvider + updateUser)
├── services/              # auth, requests, condominium, users, attachments,
│                          # companies, budgets, ratings, restrictions (+ .spec.ts)
├── src/app/
│   ├── (auth)/
│   │   ├── login/           # login/page.tsx
│   │   ├── register/        # register/page.tsx
│   │   ├── forgot-password/ # forgot-password/page.tsx
│   │   └── reset-password/  # reset-password/page.tsx
│   ├── auth/callback/       # page.tsx — lê ?token&email e chama POST /auth/verify-email
│   ├── dashboard/
│   │   ├── layout.tsx       # DashboardShell (sidebar + header) — envolve todas as sub-rotas
│   │   ├── page.tsx         # Painel principal
│   │   ├── requests/
│   │   │   ├── page.tsx     # Lista com filtro por área
│   │   │   ├── [id]/page.tsx
│   │   │   └── new/page.tsx
│   │   ├── admin/           # Painel admin: aprova/reprova solicitações de acesso
│   │   ├── moradores/       # Gestão de moradores do condomínio
│   │   ├── estatisticas/    # Estatísticas do condomínio
│   │   └── profile/         # Nome + avatar
│   ├── layout.tsx         # Layout raiz (AuthProvider, fontes, CSS)
│   ├── globals.css        # Estilos globais Tailwind v4
│   └── page.tsx           # Landing page
├── src/proxy.ts          # Protege /dashboard (redireciona para /login)
├── jest.config.ts        # testEnvironment: "node" (sem jsdom — ver Testes)
└── next.config.ts        # output: "standalone" + rewrites /api/:path* → API_URL
```

> Não existem `error.tsx`, `not-found.tsx` nem `loading.tsx` em `src/app`: erros de renderização
> caem na tela de erro padrão do Next. Ver `docs/operations/PRODUCTION_READINESS.md` (M5).

---

## Funcionalidades

### Solicitações

- **Listagem** (`/dashboard/requests`) — cards clicáveis com status, área e solicitante; filtro por área (Hidráulica, Elétrica, Alvenaria, Jardinagem, Pintura, Limpeza e Marcenaria)
- **Detalhes** (`/dashboard/requests/[id]`) — informações completas, timeline de histórico com setas temporais, botões de transição de status por papel, galeria de anexos com preview de imagens
- **Criação** (`/dashboard/requests/new`) — formulário com título, descrição, área e validação; upload de imagens com preview (máx. 5, 5MB cada)
- **Transições de status** — botões dinâmicos conforme o papel do usuário e status atual da solicitação
- **Exclusão** — disponível para ADMIN e SYNDIC com diálogo de confirmação

### Anexos

- Upload de imagens vinculadas a uma solicitação (tipo: Evidência, Documento de Orçamento, Comprovação, Nota Fiscal)
- Grid responsivo com preview de imagens inline (thumbnail clicável abre em nova aba)
- Validação client-side (5MB) e server-side
- Exclusão de anexos individuais

### Orçamentos, avaliação e bloqueios

- **Painel de orçamentos** (`budget-panel.tsx`) — prestador envia/edita/exclui propostas e o síndico/admin aprova um orçamento (`BUDGETING→APPROVED`)
- **Fila do prestador** — `WORKER` vê solicitações `PENDING`/`BUDGETING` da sua área e as que executará (`assignedWorkerId`)
- **Avaliação pós-conclusão** (`rating-section.tsx`) — morador/síndico atribui nota (1–5) e comentário após `COMPLETED`
- **Bloqueios** (`/dashboard/bloqueios`) — síndico/admin bloqueia e desbloqueia prestadores ou empresas em um condomínio

### Perfil do Usuário

- **Avatar** — upload com preview circular, hover overlay com ícone de câmera, validação (2MB)
- **Nome** — campo editável com salvamento via `PATCH /users/me`
- **Dados** — e-mail e perfil exibidos como somente leitura
- Avatar visível no header do dashboard (clicável → perfil)

### Autenticação (Supabase Auth via API)

- Login/registro consomem a API NestJS, que usa o Supabase (GoTrue) como identity provider
- **Confirm email habilitado** — registro mostra estado "verifique seu e-mail" com botão para reenviar; confirmação via `/auth/callback`
- Recuperação de senha: "Esqueceu a senha?" → `/forgot-password` → link por e-mail → `/reset-password` (token + e-mail no query)
- Sessão em cookies httpOnly (`auth-token` + `auth-refresh-token`); respostas de autenticação não expõem tokens ao JavaScript
- Interceptor Axios: refresh com retry (fila com promise lock) ao receber 401; chama `/auth/logout` e redireciona para `/login` se o refresh falhar (rotas públicas como a landing e o login não disparam redirect); o `AuthProvider` só hidrata a sessão via `GET /users/me` em rotas protegidas (`/dashboard`)
- Proxy Next.js (`src/proxy.ts`) protege rotas `/dashboard/*`

### Painel administrativo

- `/dashboard/admin` — lista as solicitações de acesso pendentes (`GET /users/prospects`), permite
  aprovar/recusar (`PATCH /users/:id/access`) e gerencia condomínios, empresas e permissões de usuário
- `/dashboard/moradores` — gestão dos moradores do condomínio
- `/dashboard/estatisticas` — estatísticas do condomínio (`GET /condominium/:id/stats`)
- `/dashboard/bloqueios` — bloqueios de prestadores/empresas (`/condominium/:id/restrictions`)

### Design

- Mobile-first responsivo (breakpoints `sm`, `lg`)
- Filtros em scroll horizontal no mobile
- Botões de ação adaptados (ícone apenas em telas pequenas)
- Tema escuro (zinc)

---

## Rotas

| Rota | Descrição | Acesso |
|------|-----------|--------|
| `/login` | Login | Público |
| `/register` | Cadastro (sem condomínio; vínculo após o login) | Público |
| `/forgot-password` | Recuperação de senha | Público |
| `/reset-password` | Redefinição de senha | Público |
| `/auth/callback` | Confirmação de e-mail / troca de token | Público |
| `/` | Landing page | Público |
| `/dashboard` | Painel de navegação | Autenticado |
| `/dashboard/requests` | Lista de solicitações | Autenticado |
| `/dashboard/requests/new` | Criar solicitação | Autenticado |
| `/dashboard/requests/[id]` | Detalhes da solicitação | Autenticado |
| `/dashboard/admin` | Aprovação de acesso (ADMIN, SYNDIC) | Autenticado + papel |
| `/dashboard/moradores` | Moradores do condomínio (SYNDIC, ADMIN) | Autenticado + papel |
| `/dashboard/estatisticas` | Estatísticas do condomínio (SYNDIC, ADMIN) | Autenticado + papel |
| `/dashboard/bloqueios` | Bloqueios por prestador/empresa (SYNDIC, ADMIN) | Autenticado + papel |
| `/dashboard/profile` | Perfil do usuário | Autenticado |

---

## Setup

```bash
# 1. Instalar dependências (raiz do monorepo)
npm install

# 2. Build dos tipos compartilhados
npm run -w @condo-app/shared-types build

# 3. Subir dependências (ver apps/api/README.md para o detalhe)
npx supabase start          # GoTrue + Postgres locais (54321/54322; e-mails no Inbucket 54324)
docker compose up -d minio minio-init
npm run -w @condo-app/api prisma:migrate
npm run -w @condo-app/api prisma:generate

# 4. Iniciar a API em um terminal e o frontend em outro
npm run dev -w @condo-app/api
npm run dev -w web
```

O servidor web fica em `http://localhost:3001`. O fluxo de auth depende da API e, portanto, de
`npx supabase start` + `npm run dev -w @condo-app/api` (**não existe `start:dev`**).

Alternativa: `npm run dev` na raiz sobe shared-types (build), API e web via **Turborepo**.

> Emails de confirmação/recuperação em dev são capturados pelo Inbucket local
> (`http://localhost:54324`); sem isso o registro fica com "verifique seu e-mail" sem e-mail recebido.

---

## Variáveis de ambiente

| Variável | Descrição | Padrão |
|----------|-----------|--------|
| `API_URL` | URL base da API — destino dos rewrites `/api/:path*` (avaliada em **build time**) | vazio |

`next.config.ts` **desabilita os rewrites** e emite um aviso no build se `API_URL` não estiver
definida — nesse caso o frontend chama `/api/*` na própria origem e recebe 404. Defina em
`apps/web/.env.local` (dev) e nas variáveis de ambiente da Vercel (prod):

```bash
echo "API_URL=http://localhost:3000" > apps/web/.env.local
```

> O cliente HTTP usa `baseURL: "/api"` — o frontend **nunca** fala com a API em cross-origin.
> Ver [`../../docs/adr/0002-cross-origin-authentication-strategy.md`](../../docs/adr/0002-cross-origin-authentication-strategy.md).

---

## Scripts

```bash
npm run dev        # Servidor de desenvolvimento (porta 3001)
npm run build      # Build de produção (output: "standalone")
npm run start      # Servidor de produção (porta 3001)
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
npm run test       # Jest
```

### Testes

**15 suites / 141 testes** (verificado em 2026-12-07), todos passando. `npm run test` na raiz: `npm run test -w web`.

- `lib/` (6 suítes) — `axios` (refresh, promise lock, guard de página de auth), `error-handler` (incl. "e-mail não confirmado"), `admin-users`, `cnpj`, `condominium-link` e `utils`
- `services/` (9 suítes) — `auth`, `requests`, `condominium`, `users`, `attachments`, `companies`, `budgets`, `ratings` e `restrictions`

Não há suíte e2e no web; a automação de fluxos completos fica na API (Jest + Supertest e Newman) — veja o [índice de testes](../../docs/README.md#testes).

⚠️ `jest.config.ts` usa `testEnvironment: "node"` e **não há `jsdom` instalado**: não existe
cobertura de componentes React. Testes de UI exigiriam adicionar o ambiente de DOM.

---

## Tecnologias

| Categoria | Tecnologia |
|-----------|------------|
| Framework | Next.js 16.4 (App Router) |
| UI | React 19, Tailwind CSS v4 |
| Componentes | shadcn/ui (Radix UI, CVA) |
| HTTP | Axios (instâncias `api` + `refreshApi`) |
| Ícones | @phosphor-icons/react |
| Tipos | TypeScript, @condo-app/shared-types |

---

## Não implementado (planejado)

- **PWA** instalável com leitura offline — [`../../docs/plans/PWA_IMPLEMENTATION_PLAN.md`](../../docs/plans/PWA_IMPLEMENTATION_PLAN.md). Hoje não há `manifest.ts`, `sw.js` nem `next-pwa`.
- **Notificações em tempo real** — sem push/SSE; a listagem não atualiza sozinha.
- **Error boundaries** — sem `error.tsx`/`not-found.tsx`/`loading.tsx`.
- **Testes de componente** — `jest.config.ts` roda em ambiente `node`.
