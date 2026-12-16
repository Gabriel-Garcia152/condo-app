# Plano — Fluxo de Prestadores (WORKER_FLOW)

**Status:** **implementado** (Fases A–D) — plano histórico
**Revisão:** 2026-10-07 — decisões de produto fechadas com o dono do produto; execução registrada em 2026-12-07
**Relacionado:** [`MULTI_CONDOMINIUM_PLAN.md`](MULTI_CONDOMINIUM_PLAN.md) (decisão 4.1, revisada aqui), [`LEGAL_TERMS_PRIVACY_PLAN.md`](LEGAL_TERMS_PRIVACY_PLAN.md) (exposição de contato do prestador), Fase 3 do [`MVP_CHECKLIST.md`](MVP_CHECKLIST.md) (Budget/Rating sem superfície)

> **Plano executado.** O fluxo de prestadores foi implementado: vínculo empresa↔prestador
> (`CompanyMembership`), orçamentos (`Budget`/`BudgetStatus`), avaliação (`Rating`) e bloqueios
> (`CondominiumRestriction`), com módulos, UI e cobertura de testes. A seção "Contexto" abaixo
> descreve o estado **anterior** à implementação (2026-10-07) e é mantida como registro histórico;
> para o estado vigente, consulte [`../reference/ARCHITECTURE.md`](../reference/ARCHITECTURE.md),
> [`../reference/DATABASE.md`](../reference/DATABASE.md) e [`../reference/STATE_DIAGRAM.md`](../reference/STATE_DIAGRAM.md).

---

## Contexto (estado anterior à implementação)

- Worker é cargo **global**: enxerga todas as solicitações de todos os condomínios com
  `status != OPEN` (`request.service.ts:174`), nunca atribuído a uma solicitação.
- A state machine já permite `APPROVED→IN_PROGRESS→VALIDATING` para `WORKER`
  (`request.service.ts:80-90`), mas o **frontend não expõe nenhum botão** para ele
  (`status-actions.tsx` só define `SYNDIC` e `PLATFORM_ADMIN`).
- Anexos bloquem `WORKER` em `POST /attachments` (`attachment.controller.ts:44`).
- `Budget` e `Rating` existem **só no schema** (`schema.prisma:133-148, 177-184`), sem módulo/UI.
- `companyId` é ponteiro solto em `User` (sem contrato empresa↔prestador); exigência de
  vínculo adiada na decisão 4.1. O plano **substitui o ponteiro por uma tabela de vínculo**
  `CompanyMembership`, no mesmo padrão de `CondominiumMembership` (metadados vivem na
  relação, não no usuário).
- `ServiceArea` atual: `HYDRAULIC | ELECTRICAL | CONSTRUCTION`.

---

## Decisões registradas (produto)

1. **BUDGETING entra com o orçamento** — ao enviar o primeiro orçamento, solicitação
   `PENDING` → `BUDGETING` automaticamente.
2. **Worker só vê a própria proposta** — não enxerga orçamentos de outros prestadores
   (filtro no servidor). Pode atualizar/retirar a própria enquanto `BUDGETING`.
3. **`Budget` ganha enum de estado** — `SUBMITTED | APPROVED | REJECTED` (substitui
   `isApproved Boolean`).
4. **Sem `APPROVED` sem orçamento.** Atalhos do síndico `OPEN/PENDING/BUDGETING → COMPLETED`
   e `BUDGETING → OPEN` são removidos (sugeriam contratação fora do app). `BUDGETING → APPROVED`
   só existe via aprovação de um orçamento.
5. **`ADJUSTING` = retrabalho do mesmo prestador** (`ADJUSTING → IN_PROGRESS` pelo atribuído).
   Se o vínculo cair/desistir, o síndico reabre a cotação (`ADJUSTING → BUDGETING`) — ver Q4.
6. **Avaliação** por morador **e** síndico; agrega como **média no vínculo** empresa↔prestador
   (`CompanyMembership.ratingAvg/ratingCount` — metadados do vínculo, não do usuário, como
   `CondominiumMembership` faz com `role`). Limite: **1 avaliação por solicitação** (ver Q2).
7. **Nova seção dedicada de orçamentos** no detalhe da solicitação (não estilo anexo):
   identifica prestador, solicitação e orçamento; síndico visualiza as propostas e aprova.
8. **Bloqueio por condomínio** aceita **prestador** ou **empresa**; bloquear empresa implica
   bloquear todos os workers dela (aplicado na consulta).
9. **Contato público do prestador** (telefone + área + média) visível a **síndico** e a
   **morador com solicitação aprovada**. Impacto LGPD registrado em
   [`LEGAL_TERMS_PRIVACY_PLAN.md`](LEGAL_TERMS_PRIVACY_PLAN.md).
10. **Notificações adiadas** — apenas marcar pontos de hook no código para o futuro.
11. **Prestador é especialista** — uma única área (`CompanyMembership.trade`, mesmos valores de
    `ServiceArea`) e um único vínculo de empresa (o schema permite N, mas a criação impõe 1).
12. Fluxo geral de cotação/execução/validação/avaliação **validado como desenhado**.

### Perguntas fechadas depois (2026-10-07)

- **Q1 (morador e orçamentos):** morador vê **apenas o orçamento aprovado** + dados do
  prestador, após `APPROVED`. Propostas concorrentes ficam só com síndico/admin.
- **Q2 (avaliação dupla):** **1 avaliação por solicitação** — `Rating.requestId` permanece
  `@unique`; quem avaliar primeiro. Morador e síndico podem avaliar, só o primeiro registra;
  o outro recebe aviso "já avaliado".
- **Q3 (histórico):** prestador mantém **leitura** das próprias `COMPLETED`/`CANCELED`
  (histórico + nota recebida).
- **Q4 (reabrir cotação):** `ADJUSTING → BUDGETING` **rejeita os budgets atuais** e limpa
  `assignedWorkerId` — competição limpa.

### Revisão da decisão 4.1 (MULTI_CONDOMINIUM_PLAN)

Com o contrato empresa↔prestador materializado nesta entrega, o adiamento da 4.1 encerra:
- o vínculo empresa↔prestador passa a ser **obrigatório** para `WORKER`: criar um prestador
  exige `CompanyMembership` (com `companyId` **validado (UUID)** + `trade`), e o `phone` no
  `User` — validação em DTO/serviço.
- A pergunta em aberto "escopo global do worker permanece?" é resolvida: o escopo vira
  **por área (`trade`) + pela atribuição (`assignedWorkerId`)**, não por empresa.

---

## Modelo de dados (Fase A)

| Objeto | Mudança |
|---|---|
| `ServiceArea` | Vira `HYDRAULIC \| ELECTRICAL \| MASONRY \| GARDENING \| PAINTING \| CLEANING \| CARPENTRY`. `CONSTRUCTION → MASONRY` (mapping na migration). |
| `Budget` | `isApproved Boolean` → `status BudgetStatus(SUBMITTED\|APPROVED\|REJECTED)`. (`requestId`/`workerId` já existem.) |
| `User` | Adiciona apenas `phone String?` (dado **pessoal**, independe do empregador). **Remove** `companyId`/`company` (ponteiro solto). Ganha `companyMemberships CompanyMembership[]`. |
| Novo `CompanyMembership` | Vínculo empresa↔prestador (padrão de `CondominiumMembership`): `userId`, `companyId`, `trade ServiceArea`, `ratingAvg Decimal?` (1–5, 1 casa), `ratingCount Int @default(0)`, `createdAt`/`updatedAt`. `@@unique([userId, companyId])`, índices em `companyId` e `trade`. |
| `Request` | Adiciona `assignedWorkerId String?` + relação + índice. |
| `Rating` | Adiciona `workerId`, `authorId`, `authorRole(RESIDENT\|SYNDIC)`. Mantém `@@unique([requestId])` (Q2). Índice em `workerId`. Agregação (média/contagem) no `CompanyMembership` do prestador. |
| Novo `CondominiumRestriction` | `condominiumId`, `companyId?`, `workerId?`, `addedById`, `reason?`, `createdAt`. Exclusividade: em cada registro, **um** dos ponteiros (empresa **ou** worker). Bloqueio de empresa → implícito p/ os workers (na consulta). |

**Migration única** com: novos valores/rename do `ServiceArea`; novo model `CompanyMembership`;
remoção de `User.companyId` (migram-se os ponteiros existentes para vínculos); novas colunas
(`User.phone`, `Request.assignedWorkerId`); `ALTER` de `Budget`/`Rating`; novo model
`CondominiumRestriction`. Seed: prestador demo vira vínculo `Alfa` com `trade`/`phone`; demais
workers por área; uma `CondominiumRestriction` de exemplo.

**Criação de prestador:** `POST /users` (admin) passa a gravar `User.phone` + criar
`CompanyMembership` (`companyId` + `trade`); seguem proibidos membership de condomínio (4.1).

---

## Máquina de estados

| De → Para | Quem | Regra |
|---|---|---|
| `OPEN → PENDING` | Síndico | Aprovação p/ abrir cotação (inalterado) |
| `PENDING → BUDGETING` | Automático | Primeiro `POST /request/:id/budgets` (decisão 1) |
| `BUDGETING → APPROVED` | Síndico/admin | **Só** via `approve` de um orçamento (decisão 4); transação seta `assignedWorkerId` |
| `APPROVED → IN_PROGRESS` | Worker | **Somente** se `assignedWorkerId == worker` |
| `IN_PROGRESS → VALIDATING` | Worker | Idem |
| `VALIDATING → COMPLETED` | Síndico | (inalterado) |
| `VALIDATING → ADJUSTING` | Síndico | (inalterado) — retrabalho do mesmo worker |
| `ADJUSTING → IN_PROGRESS` | Worker | Mesmo prestador re-executa (decisão 5) |
| `ADJUSTING → BUDGETING` | Síndico | Vinculo caiu/desistiu → **zera propostas** + limpa `assignedWorkerId` (decisão 5/Q4) |
| Qualquer → `CANCELED` | Síndico/admin | Mantido |
| **Removidos** | Síndico | `OPEN→COMPLETED`, `PENDING→COMPLETED`, `BUDGETING→COMPLETED`, `BUDGETING→OPEN` (decisão 4) |
| `PLATFORM_ADMIN` | Admin | Super-papel — mantém sobreposição alinhada às novas regras (pode transitar e aprovar sem ser owner) |

---

## Política de acesso

**Worker — enxerga uma solicitação se:**
1. não houver `CondominiumRestriction` (própria **ou** da empresa) para aquele condomínio, **e**
2. `request.area` == `trade` do vínculo (`CompanyMembership`) **e** `status ∈ {PENDING, BUDGETING}`
   (fila de cotação), **ou**
3. `request.assignedWorkerId == worker.id` **e** `status ∈ {APPROVED, IN_PROGRESS, VALIDATING, ADJUSTING, COMPLETED, CANCELED}` (execução + histórico/nota — Q3).

**Orçamentos visíveis:**
- Worker: **apenas os próprios** (filtro no `findByRequest`).
- Síndico/admin: todos.
- Morador: apenas o `APPROVED`, após a request estar `APPROVED` (Q1).

**Anexos (altera `attachment.controller.ts`):**
- Worker pode subir `BUDGET_DOC` quando pode cotar (regra 2) e `WORK_PROOF`/`INVOICE` quando
  é o `assignedWorkerId` (regra 3). Morador mantém só `ISSUE_EVIDENCE`.

**Contato:** `phone` (User) / `trade` + `ratingAvg` (CompanyMembership) do prestador expostos
nos DTOs de resposta para síndico e morador com solicitação aprovada (decisão 9); demais
perfis não recebem.

---

## Endpoints

| Método | Rota | Papel | Ação |
|---|---|---|---|
| `POST` | `/request/:id/budgets` | Worker elegível | Cria proposta; `PENDING→BUDGETING` automático. Corpo: `price, estimatedDays, startDate?, description` + `BUDGET_DOC` |
| `GET` | `/request/:id/budgets` | Morador/síndico/admin/worker | Lista conforme visibilidade acima |
| `PATCH` | `/budgets/:id` | Worker (dono) | Atualiza a própria enquanto `BUDGETING` |
| `DELETE` | `/budgets/:id` | Worker (dono) | Retira a própria enquanto `BUDGETING` |
| `POST` | `/request/:id/budgets/:budgetId/approve` | Síndico/admin | Transação: 1 → `APPROVED`, demais → `REJECTED`, `assignedWorkerId`, request → `APPROVED` |
| `POST` | `/request/:id/rating` | Morador ou síndico | Request `COMPLETED`; grava 1º rating (Q2); recalcula média/contagem no `CompanyMembership` do prestador |
| `GET/POST/DELETE` | `/condominium/:id/restrictions` | Síndico daquele condomínio / admin | Gerencia bloqueio (prestador ou empresa) |

---

## Frontend (Fase C)

1. **Fila do prestador** — lista reflete novo escopo: "Disponíveis (área)" + "Minhas em execução".
2. **Painel de Orçamentos** no detalhe da solicitação (seção dedicada, decisão 7):
   worker vê a própria (editar/retirar); síndico vê todas + botão **Aprovar** com confirmação
   de "rejeitar as demais"; morador vê só o aprovado.
3. **Tela de bloqueio** condomínio × prestador/empresa (síndico).
4. **Avaliação** pós-`COMPLETED` (morador e síndico; aviso quando já avaliado).
5. **Perfil do prestador** — `trade`, `phone`, média; rótulos das novas áreas nas listas/estatísticas.

---

## Testes e docs (Fase D)

- Atualizar: `request.service.spec` (transitions/política), `request-access.policy` spec,
  `attachment.service.spec` (permissão de upload do worker), `users`/`auth` (companyId
  obrigatório) e web specs afetadas.
- Novos specs: `Budget`, `Rating`, `CondominiumRestriction`, scoping do worker.
- Docs: `reference/DATABASE.md`, `reference/STATE_DIAGRAM.md` e
  **[LEGAL_TERMS_PRIVACY_PLAN.md](LEGAL_TERMS_PRIVACY_PLAN.md)** (contato público — LGPD).

---

## Adiado

- **Notificações** (decisão 10) — hooks marcados no código, nada de infra/push.
- **Múltiplas áreas por prestador**: prestador multi-área explicitamente **fora** (decisão 11).

---

## Ordem de execução sugerida

1. **Fase A** — migration + `shared-types` (enums/typing) + seed.
2. **Fase B** — state machine → política de acesso → módulos `Budget`, `Rating`,
   `CondominiumRestriction` → anexos/DTOs.
3. **Fase D (back-end)** — testes novos/atualizados verdes (`npm run test -w api`).
4. **Fase C** — frontend.