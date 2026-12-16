# Arquitetura do Condo Garcia

## Visão Geral

O **Condo Garcia** é uma aplicação de gerenciamento de solicitações de manutenção estrutural para condomínios. Adota uma arquitetura **monorepo** orquestrada por **Turborepo** com três pacotes: backend (NestJS), frontend (Next.js) e tipos compartilhados.

```
condo-app/
  apps/
    api/        # Backend REST — NestJS + Prisma + PostgreSQL + MinIO
    web/        # Frontend SPA — Next.js App Router + Tailwind + shadcn/ui
  packages/
    shared-types/  # Tipos, enums e interfaces compartilhados
```

---

> Diagramas complementares: [`COMPONENT_DIAGRAM.md`](COMPONENT_DIAGRAM.md)
> (componentes e fluxo de requisição), [`USE_CASE_DIAGRAM.md`](USE_CASE_DIAGRAM.md)
> (casos de uso por ator), [`STATE_DIAGRAM.md`](STATE_DIAGRAM.md) (máquina de
> estados) e [`WORKFLOW.md`](WORKFLOW.md) (fluxos).

---

## Backend (`apps/api`)

### Stack

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js 22 (pino nos Dockerfiles e no CI) |
| Framework | NestJS 11 |
| ORM | Prisma 7 (config em `prisma.config.ts`, datasource sem `url` no schema) |
| Banco | PostgreSQL 17 (Supabase local ou Cloud) |
| Storage | MinIO (S3) ou local (Strategy pattern) |
| Autenticação | Supabase Auth (GoTrue) como fonte de identidade + `passport-jwt` para verificação (JWKS com fallback HS256) |
| Validação | class-validator + class-transformer |
| Documentação | Swagger (@nestjs/swagger), apenas com `SWAGGER_ENABLED=true` |
| Upload | Multer (via @nestjs/platform-express) |

> **Rotas sem prefixo global e sem versionamento:** `app.setGlobalPrefix()` não é chamado. Os controllers declaram os caminhos diretamente (`auth`, `users`, `condominium`, `request`, `attachments`, `companies`, `budget`, `rating`, `restriction`). Atenção: `request` e `condominium` são **singulares** no código — as rotas reais são `/request` e `/condominium`. Os controllers de `budget`/`rating`/`restriction` não têm prefixo próprio: declaram rotas aninhadas (`/request/:id/budgets`, `/request/:id/rating`, `/condominium/:id/restrictions`).

### Organização Modular

O backend segue o padrão de **módulos NestJS**:

```
src/
  common/
    access/request-access.policy.ts   # Política de acesso por papel (fonte única)
    filters/all-exceptions.filter.ts  # Filtro global de erros
    utils/file-type.util.ts           # Validação por magic bytes
  modules/
    prisma/        # Módulo global — expõe PrismaService
    storage/       # Módulo global — StorageServiceFacade (S3/Local)
    auth/          # Supabase Auth + verificação JWT + guards de roles
    users/         # CRUD de usuários + avatar + perfil (/me) + prospects + acesso
    condominium/   # CRUD de condomínios + membros + estatísticas + join
    request/       # CRUD de solicitações + máquina de estados + cron de limpeza
    budget/        # Orçamentos do prestador + aprovação do síndico (WORKER_FLOW)
    rating/        # Avaliação pós-conclusão (morador/síndico) + média no vínculo
    restriction/   # Bloqueios por condomínio (prestador ou empresa) + alvos
    company/       # Catálogo e cadastro de empresas (admin)
    attachment/    # Upload e gerenciamento de anexos
```

Cada módulo encapsula: **controller**, **service**, **DTOs** e, quando necessário, **guards** e **decorators**. Não há camada de repositório separada — o Prisma é a abstração de persistência.

### Módulos Globais

**Dois** módulos são declarados `@Global()` para injeção em qualquer módulo sem reimportação:

- **PrismaModule** — expõe `PrismaService` (acesso ao banco, via `@prisma/adapter-pg` + `pg.Pool`)
- **StorageModule** — expõe `StorageServiceFacade` (upload/delete de arquivos)

### Fluxo de Requisição

```
HTTP Request
  → NestJS Middleware (CORS)
    → Guards (JwtAuthGuard, RolesGuard)
      → Controller (validação via ValidationPipe + DTOs)
        → Service (lógica de negócio + PrismaService)
          → Response (serializada via DTOs de resposta)
```

### Storage Service (Strategy Pattern)

O armazenamento de arquivos é abstraído por um Strategy pattern com seleção via variável `STORAGE_DRIVER`:

```
StorageServiceFacade (fachada)
  ├── S3StorageService    (STORAGE_DRIVER=s3)  → MinIO via AWS SDK
  └── LocalStorageService (STORAGE_DRIVER=local) → ./uploads/ + HMAC URLs temporárias
```

- **Interface**: `StorageService` — `upload()`, `delete()`, `getPublicUrl()`
- **Upload**: anexos de solicitações (`POST /attachments`, pasta `requests/`) e avatares (`PATCH /users/me/avatar`, pasta `avatars/`)
- **Delete**: limpeza de avatares antigos e de anexos removidos
- **Leitura**: anexos e avatares usam rotas autenticadas da API; após verificar autorização, a API redireciona para uma URL assinada com validade curta. O bucket MinIO/S3 fica privado.
- **Driver local**: `/uploads/*` exige uma assinatura HMAC de curta duração baseada em `SUPABASE_JWT_SECRET`; não aceita qualquer sessão autenticada para ler arquivos arbitrários.
- **Chave do objeto**: `${pasta}/${Date.now()}-${nome-sanitizado}`; o `S3Client` usa `forcePathStyle: true` para compatibilidade com MinIO

> A URL exposta ao frontend é uma rota same-origin via `/api`; o redirect final para S3 contém assinatura temporária. Isso importa para o SW do PWA — ver [`../plans/PWA_IMPLEMENTATION_PLAN.md`](../plans/PWA_IMPLEMENTATION_PLAN.md).

### Máquina de Estados (Solicitações)

O coração do domínio está no módulo `request/`. Cada solicitação percorre um fluxo de status validado por uma **matriz de transições permitidas** por role:

```mermaid
stateDiagram-v2
    [*] --> OPEN
    OPEN --> PENDING: ADMIN/SYNDIC aprova
    OPEN --> CANCELED: ADMIN/SYNDIC cancela
    PENDING --> BUDGETING: primeiro orçamento (automático)
    PENDING --> CANCELED: ADMIN/SYNDIC cancela
    BUDGETING --> APPROVED: aprovação de um orçamento
    BUDGETING --> CANCELED: ADMIN/SYNDIC cancela
    APPROVED --> IN_PROGRESS: ADMIN/WORKER (atribuído) inicia
    APPROVED --> CANCELED: ADMIN/SYNDIC cancela
    IN_PROGRESS --> VALIDATING: ADMIN/WORKER conclui
    IN_PROGRESS --> CANCELED: ADMIN/SYNDIC cancela
    VALIDATING --> COMPLETED: ADMIN/SYNDIC valida
    VALIDATING --> ADJUSTING: ADMIN/SYNDIC solicita ajuste
    VALIDATING --> CANCELED: ADMIN/SYNDIC cancela
    ADJUSTING --> BUDGETING: reabre cotação (zera propostas)
    ADJUSTING --> IN_PROGRESS: WORKER reexecuta
    ADJUSTING --> CANCELED: ADMIN/SYNDIC cancela
    COMPLETED --> CANCELED: ADMIN/SYNDIC
    COMPLETED --> [*]
    CANCELED --> [*]
```

> O diagrama completo — transições por papel e o fluxo do prestador (`PENDING→BUDGETING`,
> `BUDGETING→APPROVED`, `ADJUSTING→*`) — está em [`STATE_DIAGRAM.md`](STATE_DIAGRAM.md). As
> rotas de orçamento são implementadas em `budget.service.ts`; os "atalhos" antigos do síndico
> para `COMPLETED` e o reabrir `BUDGETING→OPEN` foram removidos (WORKER_FLOW, decisão 4).

Cada transição gera um registro em `StatusHistory`, garantindo rastreabilidade completa.

---

## Frontend (`apps/web`)

### Stack

| Camada | Tecnologia |
|---|---|
| Framework | Next.js 16 (App Router) |
| UI | React 19 + Tailwind CSS 4 + Radix UI + shadcn/ui |
| Ícones | Phosphor Icons |
| HTTP | Axios (principal) + fetch wrapper (alternativo) |
| Estado | React Context API |

### Estrutura de Rotas

```
src/app/
  page.tsx                          # Landing page (pública)
  layout.tsx                        # Layout raiz (Providers, fontes Geist, globals.css)
  (auth)/
    login/page.tsx                  # Login
    register/page.tsx               # Registro
    forgot-password/page.tsx        # Recuperação de senha
    reset-password/page.tsx         # Redefinição (await searchParams: token, email)
  auth/callback/
    page.tsx                        # Confirmação de e-mail
    callback-content.tsx            # Client component ( Suspense) que chama a API
  dashboard/
    layout.tsx                      # Layout do dashboard (server) → <DashboardShell>
    page.tsx                        # Painel principal
    requests/
      page.tsx                      # Lista de solicitações com filtro
      new/page.tsx                  # Criar nova solicitação (com upload)
      [id]/page.tsx                 # Detalhes + timeline + anexos + ações
    moradores/page.tsx               # Gestão de moradores (SYNDIC, PLATFORM_ADMIN)
    estatisticas/page.tsx           # Estatísticas do condomínio (SYNDIC)
    bloqueios/page.tsx              # Bloqueios por prestador/empresa (SYNDIC, PLATFORM_ADMIN)
    admin/page.tsx                  # Área administrativa (PLATFORM_ADMIN, checagem client-side)
    profile/page.tsx                # Perfil do usuário (nome + avatar)
```

O grupo `(auth)` não contribui segmento de URL. **Não existem** `error.tsx`, `not-found.tsx`, `loading.tsx` nem route handlers (`src/app/api/`) — são lacunas conhecidas.

A navegação do `DashboardShell` é filtrada por papel: `requests` (todos), `moradores` (`SYNDIC`, `PLATFORM_ADMIN`), `estatisticas` (`SYNDIC`), `bloqueios` (`SYNDIC`, `PLATFORM_ADMIN`), `admin` (`PLATFORM_ADMIN`), `profile` (todos).

### Componentes

> A visão macro dos componentes (web, API, shared-types, automação e infra) e o
> fluxo de uma requisição estão em [`COMPONENT_DIAGRAM.md`](COMPONENT_DIAGRAM.md).

```
components/
  admin/
    admin-dashboard.tsx             # Painel administrativo com abas (condomínios, empresas, entradas, usuários)
    condominium-edit-dialog.tsx     # Modal: editar nome/CNPJ/endereço do condomínio
    company-edit-dialog.tsx         # Modal: editar nome/CNPJ da empresa
    user-permissions-dialog.tsx     # Modal: cargo global + vínculos por condomínio + dados do prestador
  auth/
    login-form.tsx                  # Formulário de login
    register-form.tsx               # Formulário de cadastro
    forgot-password-form.tsx        # Solicitação de link de recuperação
    reset-password-form.tsx         # Definição da nova senha
    avatar-upload.tsx               # Upload de avatar com preview circular
  bloqueios/
    restriction-dialogs.tsx         # Diálogos de bloquear/desbloquear prestador/empresa (compartilhados)
  condominium/
    condominium-search.tsx          # Busca de condomínio para join
    pending-approval.tsx            # Estado "aguardando aprovação" (membership PENDING)
    join-condominium-dialog.tsx     # Diálogo de pedido de entrada (abre o menu da sidebar)
  landing/
    backdrop.tsx, logo.tsx
    landing-header.tsx, landing-hero.tsx, landing-features.tsx,
    landing-how-it-works.tsx, landing-audience.tsx, landing-cta.tsx,
    landing-footer.tsx              # Landing page pública
  navigation/
    dashboard-shell.tsx             # Sidebar + header + conteúdo (navegação por papel)
    condominium-select-menu.tsx     # Menu de condomínio: troca + adicionar (sidebar)
  requests/
    request-form.tsx                # Criação com upload de imagens
    request-detail.tsx              # Detalhes + status actions + orçamentos + avaliação + delete
    request-attachments.tsx         # Grid de anexos com preview de imagens
    request-edit-dialog.tsx         # Edição de solicitação
    status-actions.tsx              # Botões de transição por papel (`TRANSITIONS_BY_ROLE`)
    request-card.tsx                # Card de listagem
    budget-panel.tsx                # Seção de orçamentos (proposta do worker / aprovação do síndico)
    rating-section.tsx              # Formulário de avaliação pós-`COMPLETED`
  ui/                               # shadcn/ui (Radix UI + CVA)
    avatar, badge, button, card, dialog, dropdown-menu, input, label,
    popover, select, separator, sheet, table, textarea
```

> A nomenclatura real é **kebab-case** (`request-form.tsx`), não PascalCase.

### Serviços

Camada de acesso à API (todos usam a instância `api` do Axios, `baseURL: "/api"`):

```
services/
  auth.ts          # login, register, verifyEmail, forgotPassword, resetPassword,
                   # resendConfirmation, getMeService (/users/me), logoutService
  users.ts         # getMe, updateMe, listUsers, updateUser, listProspects,
                   # listMembers, updateUserAccess, addUserMembership,
                   # removeUserMembership
  requests.ts      # listRequests, getRequest, createRequest, updateRequest,
                   # updateRequestStatus, deleteRequest
  attachments.ts   # uploadAttachment, getAttachmentsByRequest, deleteAttachment, uploadAvatar
  condominium.ts   # getCondominium, getCondominiumDetails, searchCondominiums,
                   # createCondominium, updateCondominium, getDashboardStats, joinCondominium
  budgets.ts       # listBudgets, createBudget, updateBudget, deleteBudget, approveBudget
  ratings.ts       # getRating, createRating
  restrictions.ts  # listRestrictions, listRestrictionTargets, createRestriction, deleteRestriction
  companies.ts     # listCompanies, searchCompanies, createCompany, updateCompany
```

`lib/` contém apenas módulos de decisão pura, sem I/O: `axios.ts` (instâncias + interceptor de refresh), `error-handler.ts` (mensagens por código HTTP), `utils.ts` (`cn()`), `cnpj.ts` (máscara/limpeza de CNPJ), `service-area.ts` (rótulos das áreas), `condominium-link.ts` (o seletor de condomínio mostra o quê) e `admin-users.ts` (rótulos, status e filtros da tabela de usuários). **Não há** wrapper `fetch` alternativo — todo o tráfego HTTP passa pelo Axios.

As regras de negócio ficam fora do componente de propósito: o ambiente de teste do web é `node` (`jest.config.ts`), sem React, então é assim que "usuário pendente não pode ser considerado ativo" e "filtro de condomínio é por vínculo, não pelo ponteiro ativo" viram teste de verdade, e não uma asserção sobre um snapshot de árvore.

### Estado

Sem Redux/Zustand/Jotai/TanStack Query. O estado global é React Context:

- **`providers/index.tsx`** — `ThemeProvider` (`next-themes`, `attribute="class"`, `defaultTheme="dark"`, `enableSystem={false}`) envolvendo o `AuthProvider`
- **`providers/auth-context.tsx`** — expõe `{ user, isAuthenticated, isLoading, login, register, verifyEmail, logout, updateUser }`. Em rotas protegidas (`/dashboard`) chama `GET /users/me` para restaurar a sessão a partir do cookie; em rotas públicas (landing, login, cadastro) não dispara a requisição

### Proteção de Rotas

- **Proxy** (`src/proxy.ts`): verifica o cookie `auth-token`. `protectedRoutes = ["/dashboard"]` → sem cookie, redireciona para `/login?redirect=<pathname>`. `authRoutes = ["/login", "/register", "/forgot-password", "/reset-password"]` → com cookie, redireciona para `/dashboard`.
- **Roles**: o proxy **não** aplica autorização por papel — a checagem de papel acontece no client (renderização condicional no `DashboardShell`) e **no servidor, no `RolesGuard` da API**, que é a fronteira de segurança real.

### Comunicação com API

Estratégia única: **same-origin via rewrite do Next.js**.

```
Browser → POST /api/auth/login  (mesma origem)
        → next.config.ts rewrites: /api/:path*  →  ${API_URL}/:path*
        → NestJS
```

`API_URL` é a **única** variável de ambiente do frontend e é avaliada em build time (também é `build arg` no Dockerfile). Sem ela, o rewrite é desativado com um warning no boot do Next.

- `lib/axios.ts` usa `withCredentials: true` (os cookies viajam sozinhos — **nenhum token é injetado em header**)
- No `401`, o interceptor chama `POST /auth/refresh` uma única vez sob um *promise lock*, replaya a requisição original e, se o refresh falhar, chama `POST /auth/logout` e redireciona para `/login`

---

## Pacote Compartilhado (`packages/shared-types`)

Contém definições de tipos que transitam entre frontend e backend:

- **7 Enums** — `GlobalRole`, `CondominiumRole`, `MembershipStatus`, `RequestStatus`, `ServiceArea`, `BudgetStatus`, `AttachmentType` — declarados como `const` + type export (padrão compatível com Prisma 7), além do type `EffectiveRole`. O `UserRole` monolítico foi dividido em `GlobalRole` (papel global, em `User.platformRole`) e `CondominiumRole` (papel por vínculo, em `CondominiumMembership.role`); `EffectiveRole` é a união dos dois, devolvida como `req.user.role`
- **28 Interfaces** — `IUser`, `ICondominium`, `ICondominiumDetails`, `IMember`, `IRequest`, `IStatusHistoryEntry`, `IAttachment`, `IBudget`, `IRating`, `ICompany`, `ICompanyMembership`, `ICondominiumRestriction`, `IWorkerSummary`, `ICompanySummary`, `IRestrictionTargets`, `IJwtPayload`, `ICurrentUser`, `IAuthResponse`, `IRegisterResult`, `IUserProspect`, `IDashboardStats`, `IRequestStats`, `IUserStats`, entre outras
- **20 Inputs** — `ICreateUserInput`, `ICreateCondominiumInput`, `ICreateCompanyInput`, `ICreateRequestInput`, `ICreateAttachmentInput`, `ICreateBudgetInput`, `ICreateRatingInput`, `ICreateRestrictionInput`, `ILoginInput`, `IJoinCondominiumInput`, `IUpdateUserAccessInput`, entre outros

O frontend consome via `transpilePackages` no `next.config.ts`; o backend implementa essas interfaces nos DTOs. Build com `tsc` (`dist/`), consumido por ambos os apps.

---

## Fluxo de Dados — Exemplo (Upload de Anexo)

```
Frontend (request-attachments.tsx)
  → attachments.ts (uploadAttachment)
    → POST /attachments (FormData via Axios)
      → Backend AttachmentController
        → Multer intercepta arquivo (valida tipo e tamanho)
        → AttachmentService.create()
          → StorageServiceFacade.upload() → MinIO ou Local
          → Prisma: cria registro Attachment no banco
        ← { id, url, type, originalName, mimeType, size }
      ← Response com URL pública
    → Componente adiciona anexo na lista (state)
```

---

## Responsividade (Mobile-First)

A interface adota uma abordagem **mobile-first**: todas as telas são projetadas a partir do menor viewport, com adaptações progressivas via breakpoints do Tailwind (`sm:`, `md:`, `lg:`).

### Práticas adotadas

- **Padding**: `p-4` é o valor base no mobile, expandindo para `sm:p-6` e `lg:p-8`
- **Botões de ação**: textos são ocultados no mobile com `hidden sm:inline`, exibindo apenas o ícone
- **Formulários**: botões ocupam largura total (`w-full`) no mobile e largura automática (`sm:w-auto`) em telas maiores
- **Listas de filtro**: usam scroll horizontal (`overflow-x-auto flex-nowrap`) com scrollbar oculto para não quebrar layout
- **Cards de anexo**: grid responsivo 2/3/4 colunas com preview de imagem
- **Avatar**: componente com hover overlay para upload
- **Tipografia**: `text-xl` no mobile, `sm:text-2xl` em tablets

---

## Infraestrutura

- **Banco**: PostgreSQL 17. Não há serviço `postgres` no `docker-compose.yaml` — em dev vem da stack Supabase local (`supabase start`, porta 54322, alcançada via `host.docker.internal`); em produção, do Supabase Cloud
- **Storage**: Chainguard MinIO (portas 9000/9001) via Docker Compose com bucket `condo-app` criado automaticamente pelo container `minio-init`
- **Serviços Compose**: `minio`, `minio-init`, `migrate` (roda `prisma migrate deploy`), `api`, `web`. O `api` depende de `migrate` e `minio-init` (ambos concluídos com sucesso); `minio-init` aguarda o MinIO responder antes de criar o bucket
- **Task Pipeline**: Turborepo (`turbo.json`, chave `tasks`) define dependências entre `build`, `test`, `typecheck`, `lint`, `dev` e `docker`
- **CI**: `.github/workflows/ci.yml` com 5 jobs (`lint`, `coverage`, `test`, `build`, `audit`) em Node 22. O job `test` sobe a stack Supabase local, extrai `DATABASE_URL`/`SUPABASE_*` de `supabase status -o env`, aplica migrations + seed e roda as suítes unitária, e2e e Newman contra o banco migrado; o job `coverage` aplica o gate de cobertura da API
- **Dockerfiles**: multi-stage em `node:22-alpine`, usuário não-root `appuser` (uid 1001)

### Testes

| Camada | Suítes | Testes | Comando (raiz) |
|--------|--------|--------|----------------|
| Unitária — `apps/api` (Jest) | 46 | 568 | `npm run test -w @condo-app/api` |
| Unitária — `apps/web` (Jest) | 15 | 141 | `npm run test -w web` |
| Unitária — framework de automação (Jest) | 6 | 17 | `npm test -w @condo-app/automation-framework` |
| e2e — `apps/api` (Jest + Supertest) | 8 | 31 | `npm run test:e2e` |
| e2e — coleção Postman (Newman) | 1 coleção, 8 etapas | — | `npm run test:newman` |

*Verificado em 2026-12-07. `npm test` na raiz roda apenas as unitárias; as e2e exigem Supabase local (Postgres + GoTrue) + seed e não usam mock de banco. Índice completo e regras de execução em [`docs/README.md#testes`](../README.md#testes).*

> Os números podem derivar conforme a suíte cresce. Para recontar: `npm run test -w @condo-app/api`, `npm run test -w web` e, com a stack local pronta, `npm run test:e2e`.
