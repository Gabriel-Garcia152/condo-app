# Entidades e Relacionamentos — Banco de Dados

> Schema Prisma + PostgreSQL. Arquivo fonte: `apps/api/prisma/schema.prisma`.

---

## Diagrama ER (Mermaid)

```mermaid
erDiagram
    Condominium ||--o{ User : "possui"
    Condominium ||--o{ Request : "possui"
    Company ||--o{ User : "emprega"
    User ||--o{ Request : "abre (Requester)"
    User ||--o{ Budget : "avalia (Worker)"
    Request ||--o{ Budget : "possui"
    Request ||--o{ StatusHistory : "registra"
    Request ||--o{ Attachment : "possui"
    Request ||--o| Rating : "recebe"

    Condominium {
        uuid id PK
        varchar(50) name
        varchar(14) cnpj UK
        text address
    }

    Company {
        uuid id PK
        string name
        string cnpj UK
    }

    User {
        uuid id PK
        varchar(50) name
        varchar(255) email UK
        string passwordHash
        UserRole role
        uuid condominiumId FK
        uuid companyId FK "nullable"
        text avatarUrl "nullable"
    }

    Request {
        uuid id PK
        varchar(100) title
        text description
        ServiceArea area
        RequestStatus status
        datetime createdAt
        datetime updatedAt
        uuid requesterId FK
        uuid condominiumId FK
    }

    Budget {
        uuid id PK
        decimal(10,2) price
        int estimatedDays
        datetime startDate "nullable"
        text description
        boolean isApproved
        datetime createdAt
        uuid requestId FK
        uuid workerId FK
    }

    StatusHistory {
        uuid id PK
        RequestStatus oldStatus "nullable"
        RequestStatus newStatus
        datetime changedAt
        text comment "nullable"
        uuid requestId FK
    }

    Attachment {
        uuid id PK
        text url
        AttachmentType type
        varchar(255) originalName
        varchar(50) mimeType
        int size
        text storageKey
        datetime uploadedAt
        uuid requestId FK
    }

    Rating {
        uuid id PK
        int score
        text comment "nullable"
        datetime createdAt
        uuid requestId UK
    }
```

---

## Enums

### UserRole

| Valor | Descrição |
|-------|-----------|
| `ADMIN` | Administrador do sistema |
| `SYNDIC` | Síndico (profissional ou morador) |
| `RESIDENT` | Morador |
| `WORKER` | Prestador de serviço |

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
| `id` | `String (UUID)` | PK, auto | Identificador único |
| `name` | `String` | `VarChar(50)` | Nome do condomínio |
| `cnpj` | `String` | `VarChar(14)`, unique | CNPJ |
| `address` | `String` | `Text` | Endereço completo |

**Relacionamentos:**
- `1:N` → `User` (moradores e síndicos vinculados)
- `1:N` `Request` (solicitações do condomínio)

---

### Company

Empresa prestadora de serviço.

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (UUID)` | PK, auto | Identificador único |
| `name` | `String` | — | Razão social |
| `cnpj` | `String` | unique | CNPJ |

**Relacionamentos:**
- `1:N` → `User` (prestadores vinculados via `companyId`)

---

### User

Usuário do sistema. Pode ser morador, síndico, prestador ou administrador.

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (UUID)` | PK, auto | Identificador único |
| `name` | `String` | `VarChar(50)` | Nome completo |
| `email` | `String` | `VarChar(255)`, unique | E-mail (usado como login) |
| `passwordHash` | `String` | — | Hash bcrypt da senha |
| `role` | `UserRole` | default `RESIDENT` | Papel do usuário |
| `condominiumId` | `String (UUID)` | FK → Condominium, NOT NULL | Condomínio vinculado |
| `companyId` | `String (UUID)` | FK → Company, nullable | Empresa vinculada (apenas WORKER) |
| `avatarUrl` | `String` | `Text`, nullable | URL do avatar (MinIO/local) |

**Relacionamentos:**
- `N:1` → `Condominium` (obrigatório)
- `N:1` → `Company` (opcional, apenas WORKER)
- `1:N` → `Request` (solicitações abertas pelo usuário, via `requesterId`)
- `1:N` → `Budget` (orçamentos avaliados pelo prestador, via `workerId`)

---

### Request

Solicitação de manutenção aberta por um morador.

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (UUID)` | PK, auto | Identificador único |
| `title` | `String` | `VarChar(100)` | Título resumido |
| `description` | `String` | `Text` | Descrição detalhada |
| `area` | `ServiceArea` | NOT NULL | Área de atuação |
| `status` | `RequestStatus` | default `OPEN` | Status atual |
| `createdAt` | `DateTime` | default `now()` | Data de criação |
| `updatedAt` | `DateTime` | auto | Última atualização |
| `requesterId` | `String (UUID)` | FK → User, NOT NULL | Quem abriu a solicitação |
| `condominiumId` | `String (UUID)` | FK → Condominium, NOT NULL | Condomínio da solicitação |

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
| `id` | `String (UUID)` | PK, auto | Identificador único |
| `price` | `Decimal(10,2)` | NOT NULL | Valor proposto |
| `estimatedDays` | `Int` | NOT NULL | Prazo estimado (dias) |
| `startDate` | `DateTime` | nullable | Data de início (preenchida ao iniciar) |
| `description` | `String` | `Text` | Descrição do serviço |
| `isApproved` | `Boolean` | default `false` | Se foi aprovado pelo síndico |
| `createdAt` | `DateTime` | default `now()` | Data de criação |
| `requestId` | `String (UUID)` | FK → Request, NOT NULL | Solicitação vinculada |
| `workerId` | `String (UUID)` | FK → User, NOT NULL | Prestador que avaliou |

**Relacionamentos:**
- `N:1` → `Request` (solicitação)
- `N:1` → `User` (prestador, via `workerId`)

---

### StatusHistory

Registro de cada transição de status de uma solicitação.

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (UUID)` | PK, auto | Identificador único |
| `oldStatus` | `RequestStatus` | nullable | Status anterior (`null` na criação) |
| `newStatus` | `RequestStatus` | NOT NULL | Novo status |
| `changedAt` | `DateTime` | default `now()` | Data da transição |
| `comment` | `String` | `Text`, nullable | Observação opcional |
| `requestId` | `String (UUID)` | FK → Request, NOT NULL | Solicitação vinculada |

**Relacionamentos:**
- `N:1` → `Request` (solicitação)

---

### Attachment

Anexo (imagem/documento) vinculado a uma solicitação.

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (UUID)` | PK, auto | Identificador único |
| `url` | `String` | `Text` | URL pública do arquivo |
| `type` | `AttachmentType` | default `ISSUE_EVIDENCE` | Tipo do anexo |
| `originalName` | `String` | `VarChar(255)` | Nome original do arquivo |
| `mimeType` | `String` | `VarChar(50)` | Tipo MIME |
| `size` | `Int` | NOT NULL | Tamanho em bytes |
| `storageKey` | `String` | `Text` | Chave no storage (MinIO/local) |
| `uploadedAt` | `DateTime` | default `now()` | Data do upload |
| `requestId` | `String (UUID)` | FK → Request, NOT NULL | Solicitação vinculada |

**Relacionamentos:**
- `N:1` → `Request` (solicitação)

**Cascade:** exclusão em cascade — ao deletar um `Request`, todos os `Attachment` vinculados são removidos (service layer, `$transaction`).

---

### Rating

Avaliação de uma solicitação concluída (1 por solicitação).

| Campo | Tipo | Constraints | Descrição |
|-------|------|-------------|-----------|
| `id` | `String (UUID)` | PK, auto | Identificador único |
| `score` | `Int` | NOT NULL | Nota de 1 a 5 |
| `comment` | `String` | `Text`, nullable | Comentário opcional |
| `createdAt` | `DateTime` | default `now()` | Data da avaliação |
| `requestId` | `String (UUID)` | FK → Request, unique | Solicitação (1:1) |

**Relacionamentos:**
- `1:1` → `Request` (solicitação avaliada)

---

## Resumo dos Relacionamentos

```mermaid
flowchart LR
    Condominium -->|1:N| User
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
| Condominium → User | 1:N | — | Sim (User tem condominiumId NOT NULL) |
| Condominium → Request | 1:N | — | Sim (Request tem condominiumId NOT NULL) |
| Company → User | 1:N | — | Não (User tem companyId nullable) |
| User → Request | 1:N | — | Sim (Request tem requesterId NOT NULL) |
| User → Budget | 1:N | — | Sim (Budget tem workerId NOT NULL) |
| Request → Budget | 1:N | Cascade (service) | Não |
| Request → StatusHistory | 1:N | Cascade (service) | Não |
| Request → Attachment | 1:N | Cascade (service) | Não |
| Request → Rating | 1:1 | Cascade (service) | Não |
