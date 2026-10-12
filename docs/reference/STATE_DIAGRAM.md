# Diagrama de Estados — Solicitações

> Modelo de estados implementado em `request.service.ts` + `budget.service.ts` (WORKER_FLOW).
> Cada transição gera um registro em `StatusHistory`.

---

## Diagrama de Estados (Mermaid)

```mermaid
stateDiagram-v2
    direction LR

    [*] --> OPEN: Morador cria solicitação

    OPEN --> PENDING: ADMIN / SYNDIC aprova
    OPEN --> CANCELED: ADMIN / SYNDIC cancela

    PENDING --> BUDGETING: primeiro orçamento de um prestador (decisão 1)
    PENDING --> CANCELED: ADMIN cancela

    BUDGETING --> APPROVED: ADMIN / SYNDIC aprova um orçamento (decisão 4)
    BUDGETING --> CANCELED: ADMIN / SYNDIC cancela

    APPROVED --> IN_PROGRESS: ADMIN / WORKER inicia execução
    APPROVED --> CANCELED: ADMIN cancela

    IN_PROGRESS --> VALIDATING: ADMIN / WORKER conclui serviço
    IN_PROGRESS --> CANCELED: ADMIN cancela

    VALIDATING --> COMPLETED: ADMIN / SYNDIC valida
    VALIDATING --> ADJUSTING: ADMIN / SYNDIC solicita ajuste
    VALIDATING --> CANCELED: ADMIN / SYNDIC cancela

    ADJUSTING --> BUDGETING: ADMIN / SYNDIC retorna para orçamento (decisão 5)
    ADJUSTING --> IN_PROGRESS: ADMIN / WORKER reexecuta
    ADJUSTING --> CANCELED: ADMIN / SYNDIC cancela

    COMPLETED --> CANCELED: ADMIN / SYNDIC
    COMPLETED --> [*]
    CANCELED --> [*]
```

> **Decisões do WORKER_FLOW (2026-10-07):** removidos os "atalhos" do síndico
> (`OPEN/PENDING/BUDGETING/APPROVED/IN_PROGRESS/ADJUSTING → COMPLETED`) e o reabrir
> cotação (`BUDGETING → OPEN`). `BUDGETING → APPROVED` só existe via aprovação de um
> orçamento, e `PENDING → BUDGETING` é automático no envio do **primeiro** orçamento.
> `ADJUSTING → BUDGETING` rejeita as propostas vigentes e limpa `assignedWorkerId` (a
> decisão 4.5 não é mais alcançável por este caminho — quem decide é o orçamento).

---

## Transições por Papel

A matriz canônica é `ALLOWED_TRANSITIONS` em `apps/api/src/modules/request/request.service.ts`.
As rotas de orçamento (`PENDING → BUDGETING`, `BUDGETING → APPROVED`) vivem em
`apps/api/src/modules/budget/budget.service.ts`.

### ADMIN — Controle total

```mermaid
stateDiagram-v2
    [*] --> OPEN

    OPEN --> PENDING
    OPEN --> CANCELED

    PENDING --> BUDGETING
    PENDING --> CANCELED

    BUDGETING --> CANCELED

    APPROVED --> IN_PROGRESS
    APPROVED --> CANCELED

    IN_PROGRESS --> VALIDATING
    IN_PROGRESS --> CANCELED

    VALIDATING --> COMPLETED
    VALIDATING --> ADJUSTING
    VALIDATING --> CANCELED

    ADJUSTING --> BUDGETING
    ADJUSTING --> IN_PROGRESS
    ADJUSTING --> CANCELED

    COMPLETED --> CANCELED
    COMPLETED --> [*]
    CANCELED --> [*]
```

### SYNDIC — Pode resolver em qualquer etapa

```mermaid
stateDiagram-v2
    [*] --> OPEN

    OPEN --> PENDING
    OPEN --> CANCELED

    PENDING --> CANCELED

    BUDGETING --> CANCELED

    APPROVED --> CANCELED

    IN_PROGRESS --> CANCELED

    VALIDATING --> COMPLETED
    VALIDATING --> ADJUSTING
    VALIDATING --> CANCELED

    ADJUSTING --> BUDGETING
    ADJUSTING --> CANCELED

    COMPLETED --> CANCELED
    COMPLETED --> [*]
    CANCELED --> [*]
```

### WORKER — Cotação e execução

```mermaid
stateDiagram-v2
    [*] --> PENDING

    PENDING --> BUDGETING

    BUDGETING --> APPROVED

    APPROVED --> IN_PROGRESS

    IN_PROGRESS --> VALIDATING

    ADJUSTING --> IN_PROGRESS

    COMPLETED --> [*]
    CANCELED --> [*]
```

> O prestador **roteia** `PENDING/BUDGETING` pela área do vínculo (cotação) e executa
> `APPROVED → IN_PROGRESS → VALIDATING`. As transições de orçamento aparecem aqui na
> ótica de quem participa da cotação (envio de proposta dispara `PENDING→BUDGETING`;
> aprovação da própria proposta dispara `BUDGETING→APPROVED`), mas são disparadas pelos
> services de Budget, não por `ALLOWED_TRANSITIONS`. `VALIDATING` e `COMPLETED`/`CANCELED`
> são terminais para ele no diagrama acima — o ciclo contínua nos diagramas de ADMIN/SYNDIC.

### RESIDENT — Sem transições

```mermaid
stateDiagram-v2
    [*] --> OPEN

    OPEN --> [*]
```

> O `RESIDENT` abre solicitações (criação) e gerencia anexos, mas não altera status.

---

## Controle de acesso por perfil

Política centralizada em `apps/api/src/common/access/request-access.policy.ts`
(`assertCanAccessRequest`, `isWorkerBlocked`, `WORKER_QUOTING_STATUSES` e
`WORKER_ASSIGNED_STATUSES`).

| Perfil | Pode ver solicitações | Restrições |
|---|---|---|
| `PLATFORM_ADMIN` | Todas | Nenhuma |
| `SYNDIC` | Do próprio condomínio | Exige membro **aprovado** |
| `RESIDENT` | Do próprio condomínio | Exige membro **aprovado** |
| `WORKER` | Fila de cotação (`PENDING`/`BUDGETING`) com `area == trade`, e as próprias execuções/histórico (`assignedWorkerId` em `APPROVED…CANCELED`, Q3) | Bloqueado por restrição própria **ou** da empresa (decisão 8); nunca vê `OPEN`; não vê solicitações de área diferente nem de outro prestador |

- A política é aplicada em `RequestService`, `AttachmentService`, `BudgetService`,
  `RatingService` e `RestrictionService`.
- Membros com cadastro `PENDING`/`REJECTED` autenticam e consultam o próprio `/users/me`,
  mas recebem `403 Forbidden` nos recursos que exigem aprovação.
- **O que o `JwtStrategy` faz e o que a política faz:** o `JwtStrategy` roda em *toda*
  requisição autenticada (inclusive `GET /users/me`) e resolve `membershipStatus` a cada
  request. O que **não** exige `APPROVED` é a camada de recursos — a checagem vive em
  `request-access.policy.ts` (`assertApprovedMembership`), e é ela que devolve o `403`.

---

## Legenda

| Estado | Significado |
|--------|-------------|
| `OPEN` | Solicitação aberta, aguardando análise do síndico |
| `PENDING` | Aprovada pelo síndico, aguardando orçamento |
| `BUDGETING` | Em fase de orçamento (aberta pelo primeiro orçamento) |
| `APPROVED` | Orçamento aprovado, aguardando execução |
| `IN_PROGRESS` | Serviço em execução pelo prestador |
| `VALIDATING` | Serviço concluído, aguardando validação do síndico |
| `ADJUSTING` | Ajuste solicitado; retorna à cotação ou reexecução |
| `COMPLETED` | Solicitação concluída (estado final) |
| `CANCELED` | Solicitação cancelada (estado final) |