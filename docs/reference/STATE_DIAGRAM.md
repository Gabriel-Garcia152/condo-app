# Diagrama de Estados — Solicitações

> Modelo de estados implementado em `request.service.ts`. Cada transição gera um registro em `StatusHistory`.

---

## Diagrama de Estados (Mermaid)

```mermaid
stateDiagram-v2
    direction LR

    [*] --> OPEN: Morador cria solicitação

    OPEN --> PENDING: ADMIN / SYNDIC aprova
    OPEN --> CANCELED: ADMIN / SYNDIC cancela
    OPEN --> COMPLETED: SYNDIC resolve direto

    PENDING --> BUDGETING: ADMIN encaminha para orçamento
    PENDING --> CANCELED: ADMIN cancela
    PENDING --> COMPLETED: SYNDIC resolve direto

    BUDGETING --> APPROVED: ADMIN / SYNDIC aprova orçamento
    BUDGETING --> OPEN: ADMIN / SYNDIC reabre

    APPROVED --> IN_PROGRESS: ADMIN / WORKER inicia execução
    APPROVED --> CANCELED: ADMIN cancela
    APPROVED --> COMPLETED: SYNDIC resolve direto

    IN_PROGRESS --> VALIDATING: ADMIN / WORKER conclui serviço
    IN_PROGRESS --> COMPLETED: SYNDIC resolve direto

    VALIDATING --> COMPLETED: ADMIN / SYNDIC valida
    VALIDATING --> ADJUSTING: ADMIN / SYNDIC solicita ajuste

    ADJUSTING --> BUDGETING: ADMIN / SYNDIC retorna para orçamento
    ADJUSTING --> COMPLETED: SYNDIC resolve direto

    COMPLETED --> [*]
    CANCELED --> [*]
```

---

## Transições por Papel

### ADMIN — Controle total

```mermaid
stateDiagram-v2
    [*] --> OPEN

    OPEN --> PENDING
    OPEN --> CANCELED

    PENDING --> BUDGETING
    PENDING --> CANCELED

    BUDGETING --> APPROVED
    BUDGETING --> OPEN

    APPROVED --> IN_PROGRESS
    APPROVED --> CANCELED

    IN_PROGRESS --> VALIDATING

    VALIDATING --> COMPLETED
    VALIDATING --> ADJUSTING

    ADJUSTING --> BUDGETING

    COMPLETED --> [*]
    CANCELED --> [*]
```

### SYNDIC — Pode resolver em qualquer etapa

```mermaid
stateDiagram-v2
    [*] --> OPEN

    OPEN --> PENDING
    OPEN --> COMPLETED
    OPEN --> CANCELED

    PENDING --> COMPLETED

    BUDGETING --> APPROVED
    BUDGETING --> COMPLETED
    BUDGETING --> OPEN

    APPROVED --> COMPLETED

    IN_PROGRESS --> COMPLETED

    VALIDATING --> COMPLETED
    VALIDATING --> ADJUSTING

    ADJUSTING --> BUDGETING
    ADJUSTING --> COMPLETED

    COMPLETED --> [*]
    CANCELED --> [*]
```

### WORKER — Execução

```mermaid
stateDiagram-v2
    [*] --> APPROVED

    APPROVED --> IN_PROGRESS

    IN_PROGRESS --> VALIDATING

    VALIDATING --> [*]
```

> `VALIDATING` é **terminal para o prestador**: ele não transiciona mais. A saída de `VALIDATING` (para `COMPLETED` ou `ADJUSTING`) é exclusiva de `ADMIN`/`SYNDIC`. No diagrama acima o `[*]` representa a entrega de turno do prestador, não o fim da solicitação — o ciclo continua nos diagramas de `ADMIN` e `SYNDIC`.

### RESIDENT — Sem transições

```mermaid
stateDiagram-v2
    [*] --> OPEN

    OPEN --> [*]
```

> O `RESIDENT` abre solicitações (criação) e gerencia anexos, mas não altera status. A matriz vive em `ALLOWED_TRANSITIONS`, em `apps/api/src/modules/request/request.service.ts`.

---

## Controle de acesso por perfil

Política centralizada em `apps/api/src/common/access/request-access.policy.ts`.

| Perfil | Pode ver solicitações de | Restrições |
|---|---|---|
| `ADMIN` | Todos os condomínios | Filtra por condomínio quando informado na listagem |
| `SYNDIC` | Apenas o próprio condomínio | Exige membro **aprovado** |
| `RESIDENT` | Apenas o próprio condomínio | Exige membro **aprovado** |
| `WORKER` | Todos os condomínios | **Nunca** vê solicitações `OPEN` (nem na listagem, nem no detalhe/anexos) |

- A política é aplicada em `RequestService` (listagem, detalhe, edição, transição e remoção) e em `AttachmentService` (criação, listagem e remoção).
- Membros com cadastro `PENDING`/`REJECTED` autenticam e consultam o próprio `/users/me`, mas recebem `403 Forbidden` nos recursos que exigem aprovação.
- **O que o `JwtStrategy` faz e o que a política faz:** o `JwtStrategy` roda em *toda* requisição autenticada (inclusive `GET /users/me`) e resolve `membershipStatus` a cada request. O que **não** exige `APPROVED` é a camada de recursos — a checagem vive em `request-access.policy.ts` (`assertApprovedMembership`), e é ela que devolve o `403`.

---

## Legenda

| Estado | Significado |
|--------|-------------|
| `OPEN` | Solicitação aberta, aguardando análise do síndico |
| `PENDING` | Aprovada pelo síndico, aguardando encaminhamento |
| `BUDGETING` | Em fase de orçamento |
| `APPROVED` | Orçamento aprovado, aguardando execução |
| `IN_PROGRESS` | Serviço em execução pelo prestador |
| `VALIDATING` | Serviço concluído, aguardando validação do síndico |
| `ADJUSTING` | Ajuste solicitado, retorna para fase de orçamento |
| `COMPLETED` | Solicitação concluída (estado final) |
| `CANCELED` | Solicitação cancelada (estado final) |
