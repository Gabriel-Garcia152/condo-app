# Diagrama de Componentes

Visão de componentes do **Condo Garcia** (monorepo Turborepo com `apps/web`,
`apps/api` e `packages/shared-types`). O diagrama usa Mermaid (`flowchart`) como
aproximação da notação UML de componentes: cada nó `[["..."]]` é um componente
ou artefato implantável, e os subgráficos representam as camadas.

> Detalhes de módulos, rotas e responsabilidades estão em
> [`ARCHITECTURE.md`](ARCHITECTURE.md); o modelo de dados está em
> [`DATABASE.md`](DATABASE.md); os casos de uso em
> [`USE_CASE_DIAGRAM.md`](USE_CASE_DIAGRAM.md).

## Visão macro

```mermaid
flowchart TB
    subgraph Web["Web — Next.js App Router (apps/web)"]
        direction TB
        Proxy[["proxy.ts<br/>(middleware de rotas)"]]
        Pages[["Páginas e componentes React"]]
        AuthCtx[["AuthContext"]]
        WebServices[["Serviços HTTP<br/>(same-origin /api)"]]
    end

    subgraph Shared["Pacotes compartilhados"]
        direction TB
        SharedTypes[["@condo-app/shared-types<br/>(tipos, enums, interfaces)"]]
        Automation[["@condo-app/automation-framework<br/>(e2e, datasets e relatórios)"]]
    end

    subgraph Api["API — NestJS (apps/api)"]
        direction TB
        Controllers[["Controllers REST"]]
        Guards[["JwtAuthGuard · RolesGuard"]]
        AccessPolicy[["request-access.policy"]]
        DomainServices[["Services de domínio<br/>auth · users · condominium · request<br/>budget · rating · restriction<br/>company · attachment"]]
        Prisma[["PrismaService"]]
        Storage[["StorageServiceFacade"]]
        Filters[["AllExceptionsFilter"]]
    end

    subgraph Infra["Infraestrutura"]
        direction TB
        SupabaseAuth[["Supabase Auth (GoTrue)"]]
        Postgres[("PostgreSQL 17")]
        S3[("MinIO / S3")]
        LocalFS[("Storage local<br/>./uploads")]
        Email[("Serviço de e-mail")]
    end

    Proxy --> Pages
    Pages --> AuthCtx
    Pages --> WebServices
    AuthCtx --> WebServices
    WebServices -->|"/api/* → rewrite"| Controllers

    Pages -.-> SharedTypes
    DomainServices -.-> SharedTypes

    Automation -.->|"HTTP + SQL"| Controllers
    Automation -.->|"seed / fixtures"| Postgres
    Automation -.-> SupabaseAuth

    Controllers --> Guards
    Controllers --> DomainServices
    Guards --> AccessPolicy
    Guards -.->|"JWKS / JWT"| SupabaseAuth
    DomainServices --> AccessPolicy
    DomainServices --> Prisma
    DomainServices --> Storage
    DomainServices -->|"login/admin de usuários"| SupabaseAuth
    Controllers -.-> Filters

    Prisma --> Postgres
    Storage -->|"STORAGE_DRIVER=s3"| S3
    Storage -->|"STORAGE_DRIVER=local"| LocalFS

    SupabaseAuth -->|"auth.users + trigger"| Postgres
    SupabaseAuth --> Email
```

## Responsabilidades

| Componente | Responsabilidade |
|---|---|
| `apps/web` — `proxy.ts` | Redireciona rotas protegidas sem cookie e rotas de auth com sessão |
| `apps/web` — páginas/componentes | UI do dashboard, formulários, diálogos de admin e bloqueios |
| `apps/web` — `AuthContext` | Rehidrata o usuário via `GET /users/me` e expõe `updateUser` |
| `apps/web` — serviços HTTP | Chama a API por `/api/*` (rewrite same-origin), com cookies `httpOnly` |
| `packages/shared-types` | Enums, tipos e interfaces compartilhados entre web e API |
| `packages/automation-framework` | Framework de testes e2e, datasets e relatórios |
| Controllers REST | Declaram rotas, validam DTOs (`ValidationPipe`) e chamam os services |
| Guards | `JwtAuthGuard` valida o JWT do Supabase; `RolesGuard` aplica `@Roles` |
| `request-access.policy` | Fonte única de regras de acesso por papel, vínculo e bloqueio |
| Services de domínio | Regras de negócio, máquina de estados, transações e mapeamento |
| `PrismaService` | Acesso ao PostgreSQL via `@prisma/adapter-pg` + `pg.Pool` |
| `StorageServiceFacade` | Strategy para S3/MinIO e storage local (HMAC no driver local) |
| `AllExceptionsFilter` | Formato único de erros da API |
| Supabase Auth (GoTrue) | Identidade, sessões, e-mails e triggers `auth.users` → `public.User` |
| PostgreSQL 17 | Banco relacional (migrations + seed) |
| MinIO/S3 e storage local | Anexos (`requests/`) e avatares (`avatars/`) |

## Fluxo de uma requisição

```
Browser
  → Next.js (proxy.ts / pages)
    → serviço HTTP (same-origin /api/*)
      → rewrite do Next (API_URL) 
        → Controller (DTO + ValidationPipe)
          → JwtAuthGuard (JWT do Supabase)
            → RolesGuard (@Roles + request-access.policy)
              → Service (regra de negócio)
                → PrismaService → PostgreSQL
                → StorageServiceFacade → MinIO/S3 ou ./uploads
```

## Dependências externas

- **Supabase Auth (GoTrue)** — login, refresh, confirmação de e-mail,
  recuperação de senha e `admin.updateUserById`.
- **PostgreSQL** — schema `public` (Prisma) e schema `auth` (GoTrue), com
  trigger `on_auth_user_created`/`on_auth_user_updated`.
- **MinIO/S3** — bucket privado com URLs assinadas de curta duração; driver
  local usa URLs HMAC.
- **E-mail** — Inbucket em desenvolvimento (`:54324`) e provedor do Supabase em
  produção.
