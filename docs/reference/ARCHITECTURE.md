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

## Backend (`apps/api`)

### Stack

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js |
| Framework | NestJS 11 |
| ORM | Prisma 7 |
| Banco | PostgreSQL 15 |
| Storage | MinIO (S3) ou local (Strategy pattern) |
| Autenticação | JWT (passport-jwt) |
| Validação | class-validator + class-transformer |
| Documentação | Swagger (@nestjs/swagger) |
| Upload | Multer (via @nestjs/platform-express) |

### Organização Modular

O backend segue o padrão de **módulos NestJS**:

```
src/
  modules/
    prisma/        # Módulo global — expõe PrismaService
    password/      # Módulo global — bcrypt hash/compare
    storage/       # Módulo global — StorageServiceFacade (S3/Local)
    auth/          # Autenticação JWT + autorização por roles
    users/         # CRUD de usuários + avatar + perfil (/me)
    condominium/   # CRUD de condomínios
    request/       # CRUD de solicitações + máquina de estados
    attachment/    # Upload e gerenciamento de anexos
```

Cada módulo encapsula: **controller**, **service**, **DTOs** e, quando necessário, **guards** e **decorators**.

### Módulos Globais

Três módulos são declarados `@Global()` para injeção em qualquer módulo sem reimportação:

- **PrismaModule** — expõe `PrismaService` (acesso ao banco)
- **PasswordModule** — expõe `PasswordService` (hash/compare com bcrypt)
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
  └── LocalStorageService (STORAGE_DRIVER=local) → ./uploads/ + express.static
```

- **Interface**: `StorageService` — `upload()`, `delete()`, `getPublicUrl()`
- **Upload**: anexos de solicitações (`POST /attachments`) e avatares (`PATCH /users/me/avatar`)
- **Delete**: exclusão em cascade e limpeza de arquivos antigos (avatars)
- **URL pública**: cada driver gera URLs via `getPublicUrl()` — MinIO usa `S3_PUBLIC_URL`, local usa `LOCAL_PUBLIC_URL`

### Máquina de Estados (Solicitações)

O coração do domínio está no módulo `request/`. Cada solicitação percorre um fluxo de status validado por uma **matriz de transições permitidas** por role:

```mermaid
stateDiagram-v2
    [*] --> OPEN
    OPEN --> PENDING: ADMIN/SYNDIC aprova
    OPEN --> CANCELED: ADMIN/SYNDIC cancela
    OPEN --> COMPLETED: SYNDIC resolve direto
    PENDING --> BUDGETING: ADMIN encaminha
    PENDING --> CANCELED: ADMIN cancela
    PENDING --> COMPLETED: SYNDIC resolve direto
    BUDGETING --> APPROVED: ADMIN/SYNDIC aprova orçamento
    BUDGETING --> OPEN: ADMIN/SYNDIC reabre
    APPROVED --> IN_PROGRESS: ADMIN/WORKER inicia
    APPROVED --> CANCELED: ADMIN cancela
    APPROVED --> COMPLETED: SYNDIC resolve direto
    IN_PROGRESS --> VALIDATING: ADMIN/WORKER conclui
    IN_PROGRESS --> COMPLETED: SYNDIC resolve direto
    VALIDATING --> COMPLETED: ADMIN/SYNDIC valida
    VALIDATING --> ADJUSTING: ADMIN/SYNDIC solicita ajuste
    ADJUSTING --> BUDGETING: retorna para orçamento
    ADJUSTING --> COMPLETED: SYNDIC resolve direto
    COMPLETED --> [*]
    CANCELED --> [*]
```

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
  page.tsx                        # Landing page (pública)
  (auth)/
    login/page.tsx                # Login
    register/page.tsx             # Registro
  dashboard/
    page.tsx                      # Painel principal (protegida)
    profile/page.tsx              # Perfil do usuário (protegida)
    requests/
      page.tsx                    # Lista de solicitações com filtro
      [id]/page.tsx               # Detalhes + timeline + anexos + ações
      new/page.tsx                # Criar nova solicitação (com upload)
```

### Componentes

```
components/
  auth/
    LoginForm.tsx                 # Formulário de login
    RegisterForm.tsx              # Formulário de cadastro
    AvatarUpload.tsx              # Upload de avatar com preview circular
  requests/
    request-form.tsx              # Criação com upload de imagens
    request-detail.tsx            # Detalhes + status actions + delete
    request-attachments.tsx       # Grid de anexos com preview de imagens
    status-actions.tsx            # Botões de transição por papel
    request-card.tsx              # Card de listagem
  ui/
    button.tsx, input.tsx, card.tsx, dialog.tsx, table.tsx  # shadcn/ui
```

### Serviços

```
services/
  auth.ts          # loginService, registerService, getMeService, logoutService
  users.ts         # getMe, updateMe
  requests.ts      # listRequests, createRequest, getRequest, updateRequest, deleteRequest
  attachments.ts   # uploadAttachment, getAttachmentsByRequest, deleteAttachment, uploadAvatar
  condominium.ts   # CRUD de condomínios
```

### Proteção de Rotas

- **Middleware** (`middleware.ts`): verifica cookie `auth-token` para rotas protegidas (`/dashboard`). Redireciona não autenticados para `/login` e autenticados para `/dashboard` quando acessam `/login` ou `/register`.
- **AuthProvider** (`providers/auth-context.tsx`): gerencia estado de autenticação no cliente (`user`, `token`, `isAuthenticated`, `isLoading`, `login()`, `logout()`, `updateUser()`). Restaura sessão do `localStorage` ao montar.

### Comunicação com API

Duas estratégias coexistem:

1. **Axios** (`lib/axios.ts`): instância principal com interceptors que injetam Bearer token e redirecionam ao receber 401.
2. **API Client** (`lib/api-client.ts`): wrapper genérico baseado em `fetch` com tratamento de erros.

Todos os serviços atuais usam o Axios. O `api-client` está disponível para uso alternativo.

---

## Pacote Compartilhado (`packages/shared-types`)

Contém definições de tipos que transitam entre frontend e backend:

- **Enums** (`UserRole`, `RequestStatus`, `ServiceArea`, `AttachmentType`) — declarados como `const` + type export
- **Interfaces** (`IUser`, `ICondominium`, `IRequest`, `IAttachment`, `IAuthResponse`, etc.)
- **Inputs** (`ICreateUserInput`, `ICreateRequestInput`, `ICreateAttachmentInput`, `ILoginInput`, etc.)

O frontend consome via `transpilePackages` no `next.config.ts`; o backend implementa essas interfaces nos DTOs.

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

- **Banco**: PostgreSQL 15 via Docker Compose (`docker-compose.yaml`)
- **Storage**: MinIO (portas 9000/9001) via Docker Compose com bucket `condo-app` criado automaticamente pelo container `minio-init`
- **Task Pipeline**: Turborepo define dependências entre builds, testes e typecheck
- **Testes**: Jest (backend: 12 suites / 89 testes)
