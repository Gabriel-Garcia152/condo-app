# Entidades e Relacionamentos — Banco de Dados

> Schema Prisma + PostgreSQL. Arquivo fonte: `apps/api/prisma/schema.prisma`.

> **Convenção de IDs:** todos os identificadores são declarados como `String` no Prisma e gravados
> em colunas PostgreSQL **`text`** — **não** são `uuid` nativos. O valor gerado é um UUID, mas
> produzido pela aplicação (`@default(uuid())`), não pelo tipo `uuid` do banco. Isso vale para PKs,
> FKs e campos `approvedById`/ids vindos do `auth.users`. Verificado em `information_schema`:
> `data_type = 'text'` para todas as colunas `*Id`/`id`.

---

## Diagrama ER (Mermaid)

```mermaid
erDiagram
    Condominium ||--o{ User : "possui"
    Condominium ||--o{ CondominiumMembership : "agrupa"
    User ||--o{ CondominiumMembership : "solicita acesso"
    Company ||--o{ User : "emprega"
    User ||--o{ Request : "abre (Requester)"
    User ||--o{ Budget : "avalia (Worker)"
    Request ||--o{ Budget : "possui"
    Request ||--o{ StatusHistory : "registra"
    Request ||--o{ Attachment : "possui"
    Request ||--o| Rating : "recebe"

    Condominium {
        text id PK
        varchar(50) name
        varchar(14) cnpj UK
        text address
    }

    Company {
        text id PK
        string name
        string cnpj UK
    }

    User {
        text id PK
        varchar(50) name
        varchar(255) email UK
        GlobalRole platformRole "nullable"
        boolean isActive "default true"
        boolean emailVerified "default false"
        text condominiumId FK "nullable"
        text companyId FK "nullable"
        text avatarUrl "nullable"
    }

    CondominiumMembership {
        text id PK
        text userId FK
        text condominiumId FK
        MembershipStatus status "default PENDING"
        CondominiumRole role "default RESIDENT"
        text approvedById "nullable"
        datetime approvedAt "nullable"
        datetime createdAt
        datetime updatedAt
    }

    Request {
        text id PK
        varchar(100) title
        text description
        ServiceArea area
        RequestStatus status
        datetime createdAt
        datetime updatedAt
        text requesterId FK
        text condominiumId FK
    }

    Budget {
        text id PK
        decimal(10,2) price
        int estimatedDays
        datetime startDate "nullable"
        text description
        boolean isApproved
        datetime createdAt
        text requestId FK
        text workerId FK
    }

    StatusHistory {
        text id PK
        RequestStatus oldStatus "nullable"
        RequestStatus newStatus
        datetime changedAt
        text comment "nullable"
        text requestId FK
    }

    Attachment {
        text id PK
        text url
        AttachmentType type
        varchar(255) originalName
        varchar(50) mimeType
        int size
        text storageKey
        datetime uploadedAt
        text requestId FK
    }

    Rating {
        text id PK
        int score
        text comment "nullable"
        datetime createdAt
        text requestId UK
    }
```

> **Identidade:** a senha **não** vive em `public."User"`. A fonte de identidade é `auth.users` (Supabase Auth/GoTrue) e a tabela é sincronizada por triggers SQL versionados como migração Prisma — ver [`../adr/0003-supabase-auth-migration.md`](../adr/0003-supabase-auth-migration.md).

---

## Enums

### GlobalRole

Papel **global** do usuário, em `User.platformRole`. Nulo = sem papel global.
Um usuário com `platformRole` não pertence a um condomínio: o papel efetivo
dele é sempre o global, e o condomínio ativo não muda o que enxerga.

| Valor | Descrição |
|-------|-----------|
| `PLATFORM_ADMIN` | Administrador da plataforma |
| `WORKER` | Prestador de serviço (atende vários condomínios, tem `companyId`) |

### CondominiumRole

Papel do usuário **dentro de um condomínio**, em `CondominiumMembership.role`.
Vale por vínculo: a mesma pessoa pode ser `SYNDIC` em um prédio e `RESIDENT` em outro.

| Valor | Descrição |
|-------|-----------|
| `RESIDENT` | Morador |
| `SYNDIC` | Síndico (profissional ou morador) |

> O papel efetivo devolvido pela API é `platformRole ?? role da membership ativa ?? RESIDENT` —
> ver `resolveUserContext` em `apps/api/src/common/access/resolve-user-context.ts`.

### MembershipStatus

| Valor | Descrição |
|-------|-----------|
| `PENDING` | Aguardando aprovação do síndico |
| `APPROVED` | Aprovado — libera o acesso a recursos do condomínio |
| `REJECTED` | Recusado |

> O status de acesso vive em `CondominiumMembership`, **não** em `User`. Membros `PENDING`/`REJECTED` autenticam normalmente (para consultar o próprio `/users/me`) mas recebem `403` em recursos que exigem aprovação — ver [`WORKFLOW.md`](WORKFLOW.md).

### ServiceArea

| Valor | Descrição |
|-------|-----------|
| `HYDRAULIC` | Hidráulica |
| `ELECTRICAL` | Elétrica |
| `CONSTRUCTION` | Construção Civil |

### RequestStatus

| Valor | Descrição | Final? |
|-------|-----------|--------|
| `OPEN` | Aberta — aguardando análise do síndico | Não |
| `PENDING` | Pendente — aprovada, aguardando encaminhamento | Não |
| `BUDGETING` | Orçando — em fase de orçamento | Não |
| `APPROVED` | Aprovada — orçamento aprovado, aguardando execução | Não |
| `IN_PROGRESS` | Em Execução — serviço em andamento | Não |
| `VALIDATING` | Validando — serviço concluído, aguardando síndico | Não |
| `ADJUSTING` | Ajuste — retrabalho solicitado | Não |
| `COMPLETED` | Concluída | **Sim** |
| `CANCELED` | Cancelada | **Sim** |

### AttachmentType

| Valor | Descrição |
|-------|-----------|
| `ISSUE_EVIDENCE` | Evidência do problema |
| `BUDGET_DOC` | Documento de orçamento |
| `WORK_PROOF` | Comprovação de serviço |
| `INVOICE` | Nota fiscal |

---

## Modelos

### Condominium

Unidade habitacional gerenciada pela plataforma.

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (text, UUID)` | PK, auto | Identificador único |
| `name` | `String` | `VarChar(50)` | Nome do condomínio |
| `cnpj` | `String` | `VarChar(14)`, unique | CNPJ |
| `address` | `String` | `Text` | Endereço completo |

**Relacionamentos:**
- `1:N` → `User` (condomínio ativo dos moradores e síndicos)
- `1:N` → `CondominiumMembership` (solicitações de acesso e aprovações)
- `1:N` `Request` (solicitações do condomínio)

---

### Company

Empresa prestadora de serviço.

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (text, UUID)` | PK, auto | Identificador único |
| `name` | `String` | — | Razão social |
| `cnpj` | `String` | unique | CNPJ |

**Relacionamentos:**
- `1:N` → `User` (prestadores vinculados via `companyId`)

---

### User

Usuário do sistema. Pode ser morador, síndico, prestador ou administrador. A senha é gerenciada pelo Supabase Auth (`auth.users`) e nunca persistida aqui.

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (text, UUID)` | PK, auto | Identificador único (= `auth.users.id`) |
| `name` | `String` | `VarChar(50)` | Nome completo |
| `email` | `String` | `VarChar(255)`, unique | E-mail (usado como login) |
| `platformRole` | `GlobalRole` | nullable | Papel global. Nulo quando a pessoa só tem papel por condomínio |
| `isActive` | `Boolean` | default `true` | Desativado rejeita o login no `JwtStrategy` |
| `emailVerified` | `Boolean` | default `false` | Reflexo de `auth.users.email_confirmed_at`, sincronizado por trigger |
| `condominiumId` | `String (text, UUID)` | FK → Condominium, **nullable** | Condomínio ativo |
| `companyId` | `String (text, UUID)` | FK → Company, nullable | Empresa vinculada (apenas WORKER) |
| `avatarUrl` | `String` | `Text`, nullable | URL do avatar (MinIO/local) |

**Relacionamentos:**
- `N:1` → `Condominium` (condomínio ativo, **opcional** — um usuário recién cadastrado ainda não tem)
- `N:1` → `Company` (opcional, apenas WORKER)
- `1:N` → `CondominiumMembership` (histórico de solicitações de acesso a condomínios)
- `1:N` → `Request` (solicitações abertas pelo usuário, via `requesterId`)
- `1:N` → `Budget` (orçamentos avaliados pelo prestador, via `workerId`)

---

### CondominiumMembership

Vínculo entre usuário e condomínio com estado de aprovação. É a base do controle de acesso multi-condomínio: enquanto o status não for `APPROVED`, o usuário não acessa os recursos daquele condomínio.

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (text, UUID)` | PK, auto | Identificador único |
| `userId` | `String (text, UUID)` | FK → User, NOT NULL | Usuário do vínculo |
| `condominiumId` | `String (text, UUID)` | FK → Condominium, NOT NULL | Condomínio solicitado |
| `status` | `MembershipStatus` | default `PENDING` | Estado da aprovação |
| `role` | `CondominiumRole` | default `RESIDENT` | Papel **dentro deste condomínio** |
| `approvedById` | `String (text, UUID)` | nullable | Quem aprovou/recusou |
| `approvedAt` | `DateTime` | nullable | Data da decisão |
| `createdAt` | `DateTime` | default `now()` | Data de criação |
| `updatedAt` | `DateTime` | auto | Última atualização |

**Constraints:** `@@unique([userId, condominiumId])` — um vínculo por par usuário/condomínio.

**ON DELETE:** `userId` e `condominiumId` são `CASCADE` — remover usuário ou condomínio remove
o vínculo. `Request.condominiumId` é `RESTRICT`, porque o histórico de solicitações não pode
sumir junto com o condomínio.

**Relacionamentos:**
- `N:1` → `User` (quem solicita o acesso)
- `N:1` → `Condominium` (condomínio solicitado)

**Ciclo de vida:**
- Trigger `public.handle_new_user()` cria o vínculo como `PENDING` no mesmo `signup` (a partir de `raw_user_meta_data->>'condominiumId'`), quando o condomínio é informado
- `POST /condominium/:id/join` cria (ou reenvia) o vínculo como `PENDING` para usuários cujo papel efetivo é `RESIDENT` ou `SYNDIC`; quem já tem outro condomínio pode pedir entrada em mais um, e quem já está `APPROVED` naquele condomínio recebe `APPROVED` de volta sem alterar nada. O vínculo nasce sempre como `RESIDENT` — a promoção a `SYNDIC` é do condomínio receptor, na aprovação
- `PATCH /users/:id/access` transiciona para `APPROVED` ou `REJECTED`. `User.condominiumId` só muda
  quando está vazio, e nessa caso passa a ser o **condomínio recém-aprovado** — é o que a pessoa
  estava esperando, e é o único aprovado quando ela não tinha condomínio nenhum antes. Aprovar um
  vínculo secundário nunca mexe no ponteiro de quem já tem escopo. Ao rejeitar ou remover o
  condomínio ativo, o ponteiro migra para outro vínculo aprovado (excluindo o que está saindo) ou
  fica `null`
- `POST /users/:id/memberships` (admin global) cria ou ajusta o vínculo já `APPROVED`, com o admin como aprovador. É `upsert` no par `(userId, condominiumId)`: um pedido pendente vira aprovação em vez de colidir com a chave única. Alvo com `platformRole` é recusado com 400
- `DELETE /users/:id/memberships/:condominiumId` (admin global) remove o vínculo; se o removido era o condomínio ativo, o ponteiro migra para outro aprovado, ou `null`. O condomínio a excluir entra no filtro da busca do fallback — sem isso a query devolveria o próprio vínculo que ainda está `APPROVED` no banco

**Invariante:** nenhum usuário com `User.platformRole` (`PLATFORM_ADMIN` ou `WORKER`) tem
membership de condomínio, e `User.condominiumId` fica `null` para esses usuários. Ela é imposta em
`POST /users` (DTO), `join()` (gate de role), `addMembership` (400) e `PATCH /users/:id` (recusa
promover a cargo global enquanto houver vínculo, e recusa `platformRole` + `condominiumId` no
mesmo body). `getStats` também exclui quem tem `platformRole` das contagens por role, para uma
membership legada não virar morador fictício nas estatísticas.

> **Papel por condomínio:** implementado. O papel vive no vínculo (`CondominiumMembership.role`) e o
> global em `User.platformRole`; ver [`../plans/MULTI_CONDOMINIUM_PLAN.md`](../plans/MULTI_CONDOMINIUM_PLAN.md).
>
> **Limitação conhecida:** a exigência de `companyId` para `WORKER` no cadastro está adiada na
> seção 4.1 do plano (falta a tabela de vínculo empresa↔prestador, e hoje `companyId` é um ponteiro
> solto em `User`, sem contrato que permita conferir a empresa). Não é pendência sobre condomínio:
> prestador não tem vínculo de condomínio, e por isso enxerga todos eles.

---

### Request

Solicitação de manutenção aberta por um morador.

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (text, UUID)` | PK, auto | Identificador único |
| `title` | `String` | `VarChar(100)` | Título resumido |
| `description` | `String` | `Text` | Descrição detalhada |
| `area` | `ServiceArea` | NOT NULL | Área de atuação |
| `status` | `RequestStatus` | default `OPEN` | Status atual |
| `createdAt` | `DateTime` | default `now()` | Data de criação |
| `updatedAt` | `DateTime` | auto | Última atualização |
| `requesterId` | `String (text, UUID)` | FK → User, NOT NULL | Quem abriu a solicitação |
| `condominiumId` | `String (text, UUID)` | FK → Condominium, NOT NULL | Condomínio da solicitação |

**Relacionamentos:**
- `N:1` → `User` (quem abriu, via `requesterId`)
- `N:1` → `Condominium` (condomínio)
- `1:N` → `Budget` (orçamentos vinculados)
- `1:N` → `StatusHistory` (histórico de mudanças de status)
- `1:N` → `Attachment` (imagens e documentos)
- `1:1` → `Rating` (avaliação, opcional)

---

### Budget

Orçamento proposto por um prestador para uma solicitação.

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (text, UUID)` | PK, auto | Identificador único |
| `price` | `Decimal(10,2)` | NOT NULL | Valor proposto |
| `estimatedDays` | `Int` | NOT NULL | Prazo estimado (dias) |
| `startDate` | `DateTime` | nullable | Data de início (preenchida ao iniciar) |
| `description` | `String` | `Text` | Descrição do serviço |
| `isApproved` | `Boolean` | default `false` | Se foi aprovado pelo síndico |
| `createdAt` | `DateTime` | default `now()` | Data de criação |
| `requestId` | `String (text, UUID)` | FK → Request, NOT NULL | Solicitação vinculada |
| `workerId` | `String (text, UUID)` | FK → User, NOT NULL | Prestador que avaliou |

**Relacionamentos:**
- `N:1` → `Request` (solicitação)
- `N:1` → `User` (prestador, via `workerId`)

---

### StatusHistory

Registro de cada transição de status de uma solicitação.

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (text, UUID)` | PK, auto | Identificador único |
| `oldStatus` | `RequestStatus` | nullable | Status anterior (`null` na criação) |
| `newStatus` | `RequestStatus` | NOT NULL | Novo status |
| `changedAt` | `DateTime` | default `now()` | Data da transição |
| `comment` | `String` | `Text`, nullable | Observação opcional |
| `requestId` | `String (text, UUID)` | FK → Request, NOT NULL | Solicitação vinculada |

**Relacionamentos:**
- `N:1` → `Request` (solicitação)

---

### Attachment

Anexo (imagem/documento) vinculado a uma solicitação.

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (text, UUID)` | PK, auto | Identificador único |
| `url` | `String` | `Text` | URL pública do arquivo |
| `type` | `AttachmentType` | default `ISSUE_EVIDENCE` | Tipo do anexo |
| `originalName` | `String` | `VarChar(255)` | Nome original do arquivo |
| `mimeType` | `String` | `VarChar(50)` | Tipo MIME |
| `size` | `Int` | NOT NULL | Tamanho em bytes |
| `storageKey` | `String` | `Text` | Chave no storage (MinIO/local) |
| `uploadedAt` | `DateTime` | default `now()` | Data do upload |
| `requestId` | `String (text, UUID)` | FK → Request, NOT NULL | Solicitação vinculada |

**Relacionamentos:**
- `N:1` → `Request` (solicitação)

**Cascade:** exclusão em cascade — ao deletar um `Request`, todos os `Attachment` vinculados são removidos (service layer, `$transaction`).

---

### Rating

Avaliação de uma solicitação concluída (1 por solicitação).

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (text, UUID)` | PK, auto | Identificador único |
| `score` | `Int` | NOT NULL | Nota de 1 a 5 |
| `comment` | `String` | `Text`, nullable | Comentário opcional |
| `createdAt` | `DateTime` | default `now()` | Data da avaliação |
| `requestId` | `String (text, UUID)` | FK → Request, unique | Solicitação (1:1) |

**Relacionamentos:**
- `1:1` → `Request` (solicitação avaliada)

---

## Resumo dos Relacionamentos

```mermaid
flowchart LR
    Condominium -->|1:N| User
    Condominium -->|1:N| CondominiumMembership
    User -->|1:N| CondominiumMembership
    Condominium -->|1:N| Request
    Company -->|1:N| User
    User -->|"1:N (Requester)"| Request
    User -->|"1:N (Worker)"| Budget
    Request -->|1:N| Budget
    Request -->|1:N| StatusHistory
    Request -->|1:N| Attachment
    Request -->|"1:1 (opcional)"| Rating
```

| Relação | Tipo | Cascade | Obrigatório |
|---------|------|---------|-------------|
| Condominium → User | 1:N | — | Não (User.condominiumId é nullable) |
| Condominium → CondominiumMembership | 1:N | — | Sim (CondominiumMembership.condominiumId NOT NULL) |
| User → CondominiumMembership | 1:N | — | Sim (CondominiumMembership.userId NOT NULL) |
| Condominium → Request | 1:N | — | Sim (Request tem condominiumId NOT NULL) |
| Company → User | 1:N | — | Não (User tem companyId nullable) |
| User → Request | 1:N | — | Sim (Request tem requesterId NOT NULL) |
| User → Budget | 1:N | — | Sim (Budget tem workerId NOT NULL) |
| Request → Budget | 1:N | Cascade (service) | Não |
| Request → StatusHistory | 1:N | Cascade (service) | Não |
| Request → Attachment | 1:N | Cascade (service) | Não |
| Request → Rating | 1:1 | Cascade (service) | Não |

---

## Índices

16 diretivas `@@index` declaradas no schema (todas com migration própria):

| Modelo | Índices | Objetivo |
|--------|---------|----------|
| `User` | `condominiumId`, `companyId` | Escopo de dados por condomínio e vínculo de empresa |
| `CondominiumMembership` | `condominiumId`, `status` | Listagem de membros e busca de pendências |
| `Request` | `condominiumId`, `requesterId`, `status`, `createdAt` | Listagem por condomínio/autor, filtro por status e ordenação por data |
| `Budget` | `requestId`, `workerId` | Orçamentos por solicitação e por prestador |
| `StatusHistory` | `requestId` | Timeline de transições |
| `Attachment` | `requestId` | Anexos por solicitação |

> Criados pela migration [`20260727132704_add_indexes`](../../apps/api/prisma/migrations/20260727132704_add_indexes).

---

## Migrations

8 migrações em `apps/api/prisma/migrations/`:

| Migration | Conteúdo |
|-----------|----------|
| `20260426213527_init` | Schema inicial (User com `passwordHash`, Condominium, Company, Request, Budget, StatusHistory, Attachment, Rating) |
| `20260506212610_fix_schema` | Correções de schema |
| `20260725005517_add_storage_fields` | `storageKey` em `Attachment` |
| `20260725010000_remove_avatar_enum` | Remoção do enum de avatar |
| `20260727132704_add_indexes` | Índices de performance |
| `20260805230009_add_condominium_membership` | Modelo `CondominiumMembership` + enum `MembershipStatus` |
| `20260912011652_add_user_is_active` | `User.isActive` |
| `20260913153816_add_supabase_auth_fields` | **Cutover Supabase Auth:** `DROP COLUMN passwordHash`, `+ emailVerified`, triggers `on_auth_user_created` / `on_auth_user_updated` |

A `datasource` do Prisma 7 não declara `url` no `schema.prisma` — a connection string vem de `apps/api/prisma.config.ts` (`process.env["DATABASE_URL"]`).
