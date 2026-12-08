# Plano — Troca de condomínio + role por condomínio

Status: **implementado** (verificado em 2026-09-30; o status desta seção era
"parcialmente implementado" até 2026-09-27 e descrevia um estado que já não existe)

Escopo inclui a divisão do enum `UserRole` em `GlobalRole` + `CondominiumRole` e a renomeação de
`User.role` para `User.platformRole` (decisão de 2026-09-27, detalhada na seção 8).

> **O que está em produção:**
> - Divisão do enum aplicada: `User.platformRole GlobalRole?` +
>   `CondominiumMembership.role CondominiumRole`; 11 migrações aplicadas e o tipo `UserRole`
>   removido do banco.
> - `GET /users/me/condominiums`, `PATCH /users/me/active-condominium`, `GET /users` com escopo de
>   vínculo, `GET /users/prospects` e `PATCH /users/:id/access` (com status `PENDING`/`APPROVED`/
>   `REJECTED`), `POST`/`DELETE /users/:id/memberships`, switcher de condomínio no dashboard e
>   `join()` aceitando entrada multi-condomínio.
> - Invariante da seção 4.1 (nenhum cargo global tem vínculo de condomínio) imposta no DTO, em
>   `join()`, em `addMembership` e no `PATCH /users/:id`, com o banco de desenvolvimento limpo.
>
> **O que continua pendente (2026-09-30):**
> - ~~`companyId` **exigido** para `WORKER` no `POST /users`~~ — resolvido em 2026-10-08 pelo
>   [`WORKER_FLOW`](WORKER_FLOW.md): `WORKER` exige vínculo `CompanyMembership` + `trade`.
> - `JoinCondominiumDialog` bloqueia entrada `APPROVED` mas não `PENDING` no mesmo condomínio
>   (`apps/web/lib/condominium-link.ts`), divergindo da seção 6.1.
> - Perfil não mostra o condomínio ativo e a aprovação de acesso não tem seletor de role: itens
>   opcionais da seção 6, não implementados por decisão de escopo.
> - `services/users.ts` chama o método de `listMyCondominiums`, não `getMyCondominiums` como o
>   plano batiza; só o nome divergiu.
>
> As referências a caminhos/linhas neste documento (`jwt.strategy.ts:48-92`,
> `condominium.service.ts:80`, `users.service.ts:230`, `request-access.policy.ts:62`) são da data
> da redação e podem ter deslocado. Para o estado atual, ver
> [`../reference/ARCHITECTURE.md`](../reference/ARCHITECTURE.md).

## Contexto

> **Estado em 2026-09-27, antes da implementação** (o sistema é multi-condomínio desde então;
> o texto abaixo é o Leviatã da seção 1, não a descrição de hoje):

Hoje o sistema é *single-active-condominium*: a permissão de cada request é resolvida
a partir do par único `(User.role, User.condominiumId)`:

- `jwt.strategy.ts:48-92` → `validate()` monta `req.user` com `role` global + 1
  `condominiumId` + 1 `membershipStatus`.
- `RolesGuard` usa `req.user.role`; as políticas (`request-access.policy.ts:62`)
  comparam `request.condominiumId !== user.condominiumId`.
- `AuthService.buildAuthUser` e `UsersService.toResponse` derivam `role`/`membershipStatus`
  do condomínio ativo.
- `join()` (`condominium.service.ts:80`) bloqueia quem já tem condomínio ativo
  ("Você já pertence a um condomínio").
- `updateAccess` APPROVED sobrescreve o condomínio ativo (`users.service.ts:230`);
  não existe troca.
- A tabela `CondominiumMembership` já é N:N (`@@unique([userId, condominiumId])`) e
  suporta múltiplas linhas por usuário — falta o conceito de *role na membership* e a
  *troca do condomínio ativo*.

Decisões do usuário:

- Objetivo: **trocar de condomínio (um ativo por vez)**.
- **Role por condomínio** (ex.: síndico do A, morador do B).
- `User.condominiumId` é **mantido** como fonte de verificação do condomínio ativo (ver seção 1.3).
- O `role` global é **renomeado** para `User.platformRole` e o enum `UserRole` é **dividido** em
  `GlobalRole` + `CondominiumRole` (ver seções 1.2 e 8).
- `platformRole` tem **precedência sobre** a role da membership (seção 2).
- Um morador aprovado em vários condomínios enxerga **apenas o condomínio ativo** (as políticas
  não mudam de escopo).
- Excluir um condomínio faz **CASCADE** nas memberships. `Request.condominiumId` permanece
  `RESTRICT` (protege o histórico de solicitações).
- Nenhum cargo global tem vínculo de condomínio: `PLATFORM_ADMIN` nem `WORKER` aceitam
  membership. O que está adiado é a exigência de `companyId` para `WORKER` (seção 4.1).

## 1. Schema + migração

### 1.1 Contexto: por que a migração é maior que "uma coluna"

O `role` não pode simplesmente ser copiado de `User` para `CondominiumMembership`, porque
`ADMIN` e `WORKER` **não são escopáveis a condomínio**:

| Valor | Escopo | Tem membership? |
| --- | --- | --- |
| `RESIDENT` | condomínio | sim |
| `SYNDIC` | condomínio | sim |
| `ADMIN` | **global** — ignora toda checagem de condomínio | não |
| `WORKER` | **global** — enxerga requests de qualquer condomínio (via `companyId`) | não |

Um `ADMIN` numa membership continua sendo um `ADMIN` de condomínio, que é a semântica errada. Daí
a divisão do enum. Custo: a migração deixa de ser `ADD COLUMN` e passa a ser um
`renomear + migrar dados + dropar enum`.

### 1.2 Novo schema

```prisma
enum GlobalRole {
  PLATFORM_ADMIN
  WORKER
}

enum CondominiumRole {
  RESIDENT
  SYNDIC
}

model User {
  platformRole  GlobalRole?   // só PLATFORM_ADMIN / WORKER; null = usuário comum
  condominiumId String?       // ponteiro do condomínio ATIVO (mantido — ver 1.3)
}

model CondominiumMembership {
  role CondominiumRole @default(RESIDENT)
  // onDelete: Cascade em userId e condominiumId (decisão do usuário)
}
```

O enum `UserRole` é **dropondo**: nenhum outro modelo tem coluna de role (`Budget.workerId`,
`Attachment` e `Request` não têm), então após `DROP COLUMN "User"."role"` o tipo fica órfão.

### 1.3 Por que `User.condominiumId` permanece

A alternativa era mover o ponteiro para `CondominiumMembership.isActive`. Descartada:

- O invariante "no máximo 1 membership ativa por usuário" exigiria um **índice único parcial**
  (`CREATE UNIQUE INDEX ... WHERE "isActive"`), que o Prisma **não expressa** em `@@index`
  (não aceita `WHERE`) — o índice teria de ser SQL cru e o diff do `migrate dev` passaria a
  querer derrubá-lo.
- Manter o ponteiro torna a resolução de auth um lookup por PK + composite unique, sem join
  adicional, e mantém a FK grátis.
- Efeito colateral positivo: `users.service.ts` (`findOne`) compara hoje
  `user.condominiumId === actor.condominiumId`, o que retorna `true` quando **ambos são `null`**.
  A correção desse bug entra na fase 3 (seção 4).

### 1.4 Sequência da migração

Ordem obrigatória — as etapas 3 e 4 leem `User.role`, que só é droponho na etapa 6.

```sql
-- 1) tipos novos
CREATE TYPE "GlobalRole" AS ENUM ('PLATFORM_ADMIN', 'WORKER');
CREATE TYPE "CondominiumRole" AS ENUM ('RESIDENT', 'SYNDIC');

-- 2) colunas novas, nullable, para permitir migrar os dados
ALTER TABLE "User" ADD COLUMN "platformRole" "GlobalRole";
ALTER TABLE "CondominiumMembership" ADD COLUMN "role" "CondominiumRole";

-- 3) role global (lê User.role ANTES do drop)
UPDATE "User" SET "platformRole" = 'PLATFORM_ADMIN'::"GlobalRole" WHERE role = 'ADMIN';
UPDATE "User" SET "platformRole" = 'WORKER'::"GlobalRole"          WHERE role = 'WORKER';

-- 4) role por condomínio: herda SYNDIC, nunca herda ADMIN/WORKER
UPDATE "CondominiumMembership" m
SET role = CASE WHEN u.role = 'SYNDIC' THEN 'SYNDIC'::"CondominiumRole"
                ELSE 'RESIDENT'::"CondominiumRole" END
FROM "User" u
WHERE u.id = m."userId";

-- 5) endurece a coluna da membership
ALTER TABLE "CondominiumMembership"
  ALTER COLUMN "role" SET NOT NULL,
  ALTER COLUMN "role" SET DEFAULT 'RESIDENT';

-- 6) derruba a coluna antiga e o enum órfão
ALTER TABLE "User" DROP COLUMN "role";
DROP TYPE "UserRole";

-- 7) CASCADE nas FKs da membership (hoje ambas são RESTRICT)
ALTER TABLE "CondominiumMembership"
  DROP CONSTRAINT "CondominiumMembership_userId_fkey",
  ADD CONSTRAINT "CondominiumMembership_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  DROP CONSTRAINT "CondominiumMembership_condominiumId_fkey",
  ADD CONSTRAINT "CondominiumMembership_condominiumId_fkey"
    FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
```

**O passo 4 é o que substitui o backfill ingênuo.** O plano anterior propunha
`SET role = u.role`, o que gravaria `ADMIN` em memberships `PENDING` — os dados atuais têm
`gabriel@email.com` (`ADMIN`) com 2 memberships pendentes, e o backfill abriria um painel de
aprovação exibindo administradores. Com a divisão do enum o caso é **impossível por construção**:
`CondominiumRole` não tem valor `ADMIN`.

**Atenção ao passo 4 no caso `admin@condo.app`.** Esse usuário é `ADMIN` **com membership
`APPROVED` e ponteiro ativo** na Villa Verde (criada por atalho de demo — ver seção 4.1). O passo
4 escreve `RESIDENT` na membership dele, e o passo 3 escreve `PLATFORM_ADMIN` no `User`. Como
`platformRole` tem precedência (seção 2), ele continua sendo `PLATFORM_ADMIN` — mas a linha de
membership sobra como morador na Villa Verde. A seção 4.1 resolve: o seed deixa de criar esse
vínculo, e `getStats` passa a filtrar quem tem `platformRole`.

### 1.5 Trigger `handle_new_user()` — agora obrigatório

O gatilho atual grava `role` com literal `'RESIDENT'` na tabela `User`, coluna que deixa de
existir. A função precisa ser reescrita:

- remover `role` da lista de colunas do `INSERT` (o `User` passa a nascer com
  `platformRole = NULL`, e `RESIDENT` não é um `GlobalRole`);
- o `INSERT` da membership pode continuar sem `role` explícito, pois o `DEFAULT 'RESIDENT'` da
  etapa 5 cobre — mas passar a listar `role` deixa a intenção explícita e independe do default;
- observar que a função declara `v_condominium_id uuid` e faz `::uuid`, enquanto as colunas são
  `text`. Funciona hoje (o `auth.users.id` é `uuid` nativo), mas é assimétrico em relação ao resto
  do schema; corrigir para `text` é opcional e deve ser feito junto, se for feito.

### 1.6 Demais itens de schema

- **Nenhum índice novo é necessário.** O unique `(userId, condominiumId)` já cobre o prefixo
  usado pelo switcher.
- `approvedById` continua sem FK para `User` (hardening opcional, fora do escopo).
- `Request` não muda: `condominiumId` segue obrigatório, 1 request pertence a 1 condomínio.
- Seed: usuário multi-condomínio (ex.: síndico da Villa Verde + morador do Horizonte) para
  exercitar o switcher, e gravar `platformRole` + `role` na membership.

## 2. Regra central: `role` efetivo + contextos

Com a divisão do enum, o `role` no contexto deixa de ser um valor único com precedência implícita
e passa a ser a **união de dois eixos disjuntos**:

```ts
// @condo-app/shared-types
export type EffectiveRole = GlobalRole | CondominiumRole
```

- Novo helper (ex.: `utils/resolve-user-context.ts`) que carrega user + memberships e
  devolve `{ role, platformRole, condominiumId, membershipStatus, memberships }`.
- **Precedência: `platformRole` vence a membership.**
  `role = platformRole ?? membershipAtiva?.role`.
  Não inverter. O dado `admin@condo.app` prova por que: é `ADMIN` com ponteiro ativo na
  Villa Verde e membership `APPROVED`. Com a precedência invertida, `membershipAtiva` seria
  encontrada e o passo 4 da migração teria gravado `RESIDENT` nela — a conta administradora
  principal perderia `GET /users/prospects` (`@Roles(ADMIN)`), o bypass de condomínio em
  `assertCanAccessRequest` e o item "Gerenciar Usuários" na navegação. `PLATFORM_ADMIN` é
  global por definição, então não pode ser rebaixado a um condomínio.
- Os eixos são mutuamente exclusivos na prática (ver seção 4): quem tem `platformRole` não tem
  membership, e quem tem membership não tem `platformRole`. O `??` cobre apenas o caso
  intermediário de um usuário recém-promovido a administrador, que ainda tem vínculo antigo —
  nesse caso a promoção já é o comportamento desejado.
- `jwt.strategy.ts` e `auth.service.ts:buildAuthUser` passam a usar o helper;
  `req.user` ganha `memberships` (lista de APPROVED) para o switcher.
- Sem mudança de token: o JWT é stateless e cada request re-lê o banco, então a troca
  tem efeito imediato sem novo login.
- **Caso do ponteiro pendurado**: se `User.condominiumId` apontar para uma membership que não
  existe mais (apagada manualmente, já que a FK é para `Condominium` e não para a membership), o
  helper resolve `role = platformRole`, que pode ser `undefined` para um usuário comum. O helper
  deve nesse caso tratar como "sem condomínio ativo": zerar `condominiumId` e `membershipStatus`
  no contexto, e nunca devolver `role` indefinido.

## 3. Endpoints novos (users module)

- `GET /users/me/condominiums` → memberships
  `{ condominiumId, condominiumName, role, status }` (para o switcher).
- `GET /users` (admin global ou síndico) → para o admin global, cada usuário vem com
  `membershipsWithStatus`, a lista completa de vínculos. `memberships` continua sendo só os
  aprovados, porque é o que o seletor de condomínio consome; o admin precisa enxergar
  pendente e recusado para não achar que o usuário não tem vínculo nenhum. **O síndico não
  recebe esse campo** e tem `memberships` cortada no próprio condomínio: a rota é compartilhada
  com ele, e sem o corte a tela de moradores da portaria revelaria em que outros condomínios
  aqueles moradores estão vinculados — além do status de pedidos que só o admin deveria ver.
- `POST /users/:id/memberships` `{ condominiumId, role? }` (admin) → `upsert` do
  vínculo como **APPROVED**, com o admin como aprovador. Ser admin global é o que
  autoriza; o condomínio não precisa aprovar. Alvo com `platformRole` é recusado com
  400 (seção 4.1): o vínculo de condomínio é para `RESIDENT`/`SYNDIC`.
- `DELETE /users/:id/memberships/:condominiumId` (admin) → `204`. Se o vínculo
  removido era o condomínio ativo, o ponteiro migra para outro aprovado.
- `PATCH /users/me/active-condominium` `{ condominiumId }` → valida membership
  **APPROVED** existente; seta `User.condominiumId`; retorna o `IUser` efetivo.
  **Não** sincronizar `user_metadata.condominiumId` no Supabase: o gatilho
  `handle_new_user()` só dispara em `AFTER INSERT ON auth.users` e o outro é
  `AFTER UPDATE OF email_confirmed_at`, então nenhum gatilho lê `condominiumId` de metadata após
  o cadastro. A chamada seria inócua e acrescentaria um modo de falha.

## 4. Mudanças nos fluxos existentes (backend)

- **join()**: remover o bloqueio "já pertence a um condomínio" → bloquear somente se já
  existe membership **APPROVED** naquele condomínio; gate de role passa a ser
  `platformRole === null` (isto é, `RESIDENT`/`SYNDIC`); nova membership nasce `role = RESIDENT`.
  Hoje o gate é `!== RESIDENT`, o que por dois motivos precisa mudar:
  1. Ele impede um `SYNDIC` aprovado no condomínio A de pedir entrada no B.
  2. Ele é a mesma condição que rejeita `PLATFORM_ADMIN`/`WORKER`, que é a decisão de produto
     registrada na seção 4.1.
- **`POST /users` — combinações válidas** (não especificadas antes; o `CreateUserDto` tem hoje
  um `role` único e não havia conflito a resolver):
  - `platformRole = PLATFORM_ADMIN` **proíbe** `condominiumId` (decisão 4.1).
  - `platformRole = WORKER` **proíbe** `condominiumId` (decisão 4.1) e **deveria** exigir
    `companyId`, mas essa exigência está **adiada** para quando existir a tabela de vínculo
    empresa↔prestador (seção 4.1).
  - `platformRole` ausente **exige** `condominiumId` e cria a membership com `role` do body
    (default `RESIDENT`).
  - As três regras de `condominiumId` validam no DTO, num validador customizado
    (`ValidateCondominiumScope`, `common/validators/condominium-scope.validator.ts`) em vez de
    `@ValidateIf` empilhado: `@ValidateIf` encadeado **e** as condições em vez de **ou**, então
    `PLATFORM_ADMIN` com `condominiumId` passaria. O service não repete a checagem.
- **findAll: o filtro por condomínio também precisa migrar** — não só o filtro por role.
  Hoje `where.condominiumId = actor.condominiumId` filtra pela tabela `User` (o **ponteiro
  ativo**), não por vínculo. Com múltiplos condomínios isso erra: um morador aprovado na
  Villa Verde e ativo no Horizonte **desaparece** da lista que o síndico da Villa Verde deveria
  ver. O filtro passa a ser
  `memberships.some(m => m.condominiumId = actor.condominiumId && m.status = APPROVED)`.
  Decisão de escopo já tomada: o síndico vê **apenas o condomínio ativo**.
- **getStats: excluir quem tem `platformRole`** das contagens por role, senão a Villa Verde
  ganha um morador fictício (o passo 4 da migração grava `RESIDENT` na membership de quem é
  `ADMIN`). O filtro vale para `byRole`/`byCondominiumRole`; a roster de `findMembers` continua
  listando quem tem membership aprovada.
- **updateAccess** (`users.service.ts`): aceitar `role?` no body (default `RESIDENT`) e
  gravar na membership ao aprovar; ao aprovar, definir o ativo **só se o usuário não
  tiver condomínio ativo**; ao **rejeitar o condomínio ativo**, migrar o ativo para
  outra membership APPROVED (ou null).
- **findMembers** (`condominium.service.ts`): retornar `m.role` (role da membership) no
  lugar de `m.user.role`.
- **PATCH /users/:id** (edição de role do admin): o body deixa de ter um `role` único.
  `platformRole` edita `User.platformRole` (só `PLATFORM_ADMIN`/`WORKER`); `role` edita a
  **membership ativa** do usuário. Usuários sem membership seguem usando só `platformRole`.
- Políticas (`request-access.policy.ts`), request/attachment: **sem mudança** — já
  operam sobre o `role`/`condominiumId` efetivos. Esta afirmação é **condicional** ao helper da
  seção 2: as 12 leituras de `user.role` nesses arquivos leem o contexto, não a coluna, e só
  continuam válidas porque `req.user.role` passa a ser o efetivo.
- **Call sites que leem a coluna `User.role` diretamente** (não passam pelo contexto — não
  estavam listados na versão anterior deste plano):
  - `users.service.findAll`: o filtro `where.role = X` na tabela `User` precisa filtrar por
    `memberships.some(...)` quando `X` for `RESIDENT`/`SYNDIC`, e por `platformRole` quando for
    `PLATFORM_ADMIN`/`WORKER`.
  - `users.service.findProspects`: `m.user.role` → `m.role`.
  - `users.service.updateAccess`: o blocker `target.role === ADMIN` passa a checar
    `target.platformRole === PLATFORM_ADMIN` **ou** a role da membership naquele condomínio.
  - `condominium.service.getStats`: `byRole[u.role]` passa a agrupar por `role` da membership, e
    o tipo `byRole` (hoje `Partial<Record<UserRole, number>>`) se divide.
  - `users.service.create`: gravar `platformRole` no `User` e `role` na membership aprovada.
- **Bug adjacente a corrigir na mesma fase**: `users.service.findOne` compara
  `user.condominiumId === actor.condominiumId`, o que é `true` quando **ambos são `null`** — um
  `SYNDIC` sem condomínio ativo passa a ler qualquer usuário sem condomínio ativo. A comparação
  deve considerar apenas `memberships.some(...)`, nunca igualdade de ponteiros nulos.

### 4.1 Quem pode ter membership (decisão de produto, 2026-09-27; revisada em 2026-09-30)

A pergunta era se `PLATFORM_ADMIN`/`WORKER` poderiam entrar em condomínio via `join()`. Depois da
divisão do enum isso vira bloqueio permanente, porque o role efetivo de quem tem `platformRole` é
sempre `PLATFORM_ADMIN`/`WORKER` (seção 2) — nunca `RESIDENT`/`SYNDIC`.

**Premissa que decide o peso da decisão:** para quem tem `platformRole`, a membership é **inerte**.
`isMemberApproved` (`request-access.policy.ts`) faz early-return para qualquer role fora de
`RESIDENT`/`SYNDIC`, e `assertCanAccessRequest` retorna antes de qualquer checagem de condomínio.
Logo a membership de um platform role nunca concede acesso, nunca bloqueia, e o `condominiumId`
ativo não muda o que essa pessoa enxerga. É uma decisão de **higiene de dados**, não de permissão.

**Decidido (revisado em 2026-09-30):**

- **Nenhum cargo global tem membership de condomínio.** Vale para `PLATFORM_ADMIN` **e**
  `WORKER`. Consequências a aplicar:
  - o seed deixa de passar `condominium: villaVerde` para `admin@condo.app` — hoje essa
    membership vem de atalho de demo (o seed coloca `condominiumId` no `user_metadata`, o
    trigger cria a `PENDING` e o seed promove para `APPROVED`), não de `join()`. Nenhuma
    capacidade de produto se perde, já que a membership é inerte.
  - `getStats` filtra quem tem `platformRole` das contagens por role.
  - a roster de `findMembers` continua listando quem tem membership aprovada, para o caso de um
    administrador ser legitimamente morador do prédio — mas essa combinação deixa de ser
    produziível pelo fluxo normal.
  - a prohibition é imposta em três portas, porque `join()` é só uma delas e a mais fácil de
    contornar: `join()`/`create()` já existed blocked; `addMembership` (admin pode criar
    vínculo para qualquer usuário) recusa com 400; e `PATCH /users/:id` recusa **promover**
    alguém a cargo global enquanto ele tiver qualquer membership, e recusa `platformRole` +
    `condominiumId` no mesmo body.
- **Por que não auto-destruir o vínculo na promoção:** o admin que promove costuma estar
  corrigindo um cadastro, não organizando a vida do usuário. Apagar vínculo por efeito colateral
  de um PATCH de role esconde a decisão; recusar e pedir `DELETE /users/:id/memberships/:condoId`
  primeiro deixa a ação explícita e auditável.
- **`WORKER`: o resto fica adiado.** Não entra nesta entrega:
  - `assertApprovedMembership` faz early-return para `WORKER`, então uma membership `PENDING` de
    prestador **não** o bloqueia — o vínculo pode existir sem servir de tela de aprovação.
  - hoje `findAll` (`request.service.ts:162`) dá ao `WORKER` visibilidade de todos os
    condomínios (só filtra `status != OPEN`). Se o prestador passar a ter vínculo **de empresa**,
    é preciso decidir se esse escopo global permanece ou passa a respeitar a empresa — é a
    decisão seguinte quando o adiamento for retomado.
  - a exigência de `companyId` para `WORKER` no `CreateUserDto` está pendente de uma tabela de
    vínculo empresa↔prestador. O `companyId` hoje é um ponteiro solto em `User`, sem contrato
    que diga que o prestador pertence àquela empresa; exigir o campo agora só validaria um valor
    que ninguém pode conferir.
- **Motivo da separação**: o prestador é funcionário de uma empresa que atende vários condomínios
  (tem `companyId`, não tem condomínio), enquanto o administrador de plataforma não pertence a
  condomínio nenhum. Tratar os dois do mesmo modo esconderia essa distinção.

### 4.2 `SYNDIC` também entra em outros condomínios (decisão de produto, 2026-09-28)

A 4.1 revelou a consequência de não aplicar a metade do gate que a seção 4 já pedia: com
`if (user.role !== RESIDENT)`, o `join()` rejeitava o `SYNDIC` com 403. E **o cadastro público
não oferece saída**: o form fixa `role: "RESIDENT"`, então não existe "criar conta já como
síndico" — o caminho para o segundo condomínio simplesmente não existia.

O problema é o mesmo do prestador, invertido: o síndico profissional atende vários condomínios
(é o `_` do modelo, virando `RESIDENT` onde mora), e prendê-lo ao primeiro onde foi promovido o
deixava sem porta de entrada. O sintoma mais grave não era o 403 — era o auto-rebaixamento: como o
`join()` era um `upsert` que gravava `status = PENDING` sem consultar antes, o síndico aprovado
chamando `join()` no próprio condomínio derrubava o próprio acesso para `PENDING`.

**Decidido (opção A):**

- O gate de `join()` passa a aceitar `RESIDENT` **e** `SYNDIC` — que é literalmente o
  `platformRole === null` que a seção 4 já especificava. `PLATFORM_ADMIN`/`WORKER` seguem
  bloqueados, como a 4.1.
- `join()` **consulta o vínculo antes de gravar** e, se já estiver `APPROVED`, devolve o status
  sem tocar em nada. Isso fecha o auto-rebaixamento e torna o endpoint idempotente.
- O vínculo novo nasce **`RESIDENT`**. `join()` não promove: a promoção a `SYNDIC` é do
  condomínio receptor, no `updateAccess` da aprovação. Um síndico que entra no condomínio B
  começa como morador lá até o B decidí-lo.
- Frontend: o menu de condomínio da sidebar aparece para `RESIDENT` e `SYNDIC` (§6.2). A tela
  de espera (`PENDING`/`REJECTED`) continua sendo do caso "sem nenhum vínculo", o que o síndico
  não alcança mais.
- **Aprovação não rouba escopo.** A seção 4 já pedia isso e a primeira implementação não fazia:
  o `updateAccess` gravava `condominiumId` incondicionalmente, então aprovar o vínculo B
  trocava o condomínio ativo de quem já estava em A sem ninguém pedir. Agora o ponteiro só
  preenche se estava vazio (com o vínculo recém-aprovado, ou o mais antigo aprovado).
- **Rejeição não deixa órfão.** Rejeitar o condomínio ativo migrava o ponteiro para `null`
  mesmo com outros vínculos aprovados. Agora cai para o próximo aprovado; `null` só quando não
  resta nenhum.

**Não decidido aqui:** se o vínculo `PENDING` de um `SYNDIC` deve aparecer na lista de
prospects de um condomínio como alguém a avaliar. Hoje aparece, como qualquer morador.

## 5. Shared-types

- `GlobalRole` e `CondominiumRole` no lugar de `UserRole`, exportados por
  `enums/index.ts` e pelo barrel `index.ts`.
- Novo alias `EffectiveRole = GlobalRole | CondominiumRole`, usado por todo contrato que expõe
  "a role que vale agora" (`IUser.role`, `IAuthUser.role`, metadados do `RolesGuard`).
- Nova `IUserMembershipSummary { condominiumId; condominiumName; role: CondominiumRole; status }`.
- `IUser` ganha opcional `memberships?: IUserMembershipSummary[]` e `platformRole?: GlobalRole`;
  `role` passa a ser o efetivo.
- `IMember.role` e `IProspect.role` passam a `CondominiumRole` (vêm da membership).
- `IStats.byRole` (`Partial<Record<UserRole, number>>`) se divide em `byCondominiumRole` e
  `byPlatformRole`, para não misturar contagens de escopos diferentes.
- `ICreateUserInput` / `IUpdateUserInput` / `IFilterUserInput`: `role` deixa de existir como campo
  único. `platformRole?: GlobalRole` no create/update; `role?: CondominiumRole` no update (membership
  ativa) e no filtro, convivendo com `platformRole` no filtro.
- `IUpdateUserAccessInput` ganha `role?: CondominiumRole`.

## 6. Frontend

- `services/users.ts`: `getMyCondominiums()`, `switchActiveCondominium(id)`.
- `auth-context.tsx`: expor `switchCondominium()` que chama a API e atualiza `user`
  (efetivo).
- `dashboard-shell.tsx`: **menu de condomínio** no rodapé da sidebar (único ponto de troca,
  ver §6.2); exibe o nome do atual + lista para trocar. Nav e permissões reagem porque
  `user.role`/`user.condominiumId` mudam via getMe.
  Os `roles: [...]` de cada item de navegação passam a misturar os dois enums
  (hoje: `[SYNDIC, ADMIN]`, `[SYNDIC]`, `[ADMIN]`) e o `roles.includes(user.role)` precisa
  aceitar a união.
- Admin **Usuários**: o Select de cargo passa a editar a role da membership ativa
  (comportamento da seção 4; usuários multi-condomínio refletem a membership ativa), e um
  controle separado passa a editar `platformRole` para usuários sem membership.
- **Entradas** (aprovação): manter APPROVED com role `RESIDENT` por padrão (picker de
  role na aprovação é opcional / nice-to-have).
- **Pedir entrada em um segundo condomínio** (ver seção 6.1): o formulário de solicitação não
  pode ficar preso à tela de bloqueio.
- Profile: mostrar condomínio ativo + role (opcional).
- `status-actions.tsx` e as páginas de dashboard/estatísticas/moradores/request[l]
  consomem `UserRole` e precisam passar a `EffectiveRole` / aos enums correspondentes.

### 6.1 Pedir entrada em um condomínio: onde o formulário vive

**Lacuna encontrada na implementação (2026-09-27).** `join()` deixou de bloquear resident que
já tem `condominiumId` (seção 4.2), mas o formulário continuava atrás de uma condição que
só é verdadeira para quem **não** tem condomínio aprovado:

- `/dashboard` renderiza `PendingApproval` só quando `isBlocked` — sem condomínio ativo, ou
  vínculo `PENDING`/`REJECTED` (`dashboard/page.tsx`).
- Logo, um morador já aprovado em um condomínio não tinha **nenhum** caminho de tela para pedir
  entrada em um segundo: o backend aceitava, a UI não deixava chegar.
- Agravante: o ramo `REJECTED` de `PendingApproval` prometia no texto "solicite entrada em
  outro condomínio" e não renderizava busca nem botão. Bug pré-existente à divisão do enum.

**Decidido:** o pedido de entrada é uma ação disponível sempre que o usuário efetivo for
`RESIDENT`, e não um estado de bloqueio.

- Extrair o formulário de `PendingApproval` para `components/condominium/join-condominium-dialog.tsx`
  (busca + seleção + botão), reutilizado em dois lugares:
  1. `/dashboard`, mantendo o comportamento de tela de bloqueio para quem não tem vínculo
     aprovado (o `PENDING` continua mostrando "entrada em análise", agora também para o
     condomínio pendente, não só para o primeiro).
  2. O ramo `REJECTED`, que passa a oferecer o mesmo botão em vez de só texto.
- O terceiro lugar existiu como botão isolado no header e foi removido na §6.2: a entrada
  virou item do menu de condomínio da sidebar.
- O botão desabilita-se quando o condomínio selecionado já é um vínculo do usuário
  (aprovado ou pendente), e mostra o motivo em vez de deixar o `join()` falhar com 400.
- Não há troca automática de condomínio ao aprovar: aprovação é do síndico receptor, e o
  usuário troca pelo menu da sidebar quando quiser (seção 3).

**Revisão 2026-11-03.** O cadastro público deixou de pedir `condominiumId`: `POST /auth/register`
recebe só `{ name, email, password }` e o trigger cria apenas o `User`. A escolha do condomínio
e a solicitação de entrada passam a acontecer sempre depois do login, pela tela de bloqueio do
painel (`PendingApproval`), reutilizando o mesmo `join()` desta seção. A criação administrativa
(`POST /users`) continua exigindo condomínio.

### 6.2 Navegação: um único ponto de troca de condomínio

**Diagnóstico de UI (2026-09-28).** A primeira entrega da §6.1 colocou o par *trocar condomínio
+ adicionar condomínio* em três lugares ao mesmo tempo: header desktop, header mobile e
rodapé da sidebar. No mobile o header ficava espremido, com a marca disputando espaço com o
seletor. Além disso o card "Condomínio" do painel levava para `/dashboard/profile`, que já
estava na navegação lateral.

**Decidido:**

- `components/navigation/condominium-select-menu.tsx` substitui o `CondominiumSwitcher` (que
  usava `Select`) e o `AddCondominiumAction` (botão isolado). É um `DropdownMenu` com
  `RadioGroup` na lista — escolha única, com o indicador de seleção do Radix — seguido de
  `DropdownMenuSeparator` e do item "Adicionar condomínio", que abre o `JoinCondominiumDialog`.
- **Um lugar só**: o rodapé da sidebar, que é a mesma `SidebarContent` no desktop e no drawer
  mobile. O header não tem mais nenhum controle de condomínio.
- O header desktop mostra apenas um **indicador de contexto** (ícone + nome do condomínio
  ativo, sem clique), lido de `user.memberships` — sem fetch extra. No mobile fica só o
  hambúrguer e a marca.
- O menu aparece mesmo com **um** vínculo: nesse caso o item "Adicionar condomínio" é a única
  porta de entrada do pedido, e esconder o menu tiraria o morador do caminho. `PLATFORM_ADMIN`
  e `WORKER` não têm vínculo, então o menu não é renderizado para eles.
- O `JoinCondominiumDialog` ganhou `open`/`onOpenChange` opcionais porque o gatilho agora é
  um item de menu: o Radix fecha o dropdown no `select`, e um `DialogTrigger` dentro dele
  abriria os dois juntos.
- O card "Condomínio" saiu do painel; sobraram "Solicitações" e "Nova Solicitação", que já
  cabem em `sm:grid-cols-2`.

### 6.3 Administração de usuários: nível global ≠ cargo local (2026-09-28)

**Diagnóstico de UI.** A `UsersTab` tinha colunas "Condomínio" e "Cargo", e o cargo era um
`Select` por linha. Depois da divisão do enum isso ficou falso em três lugares: o `Select`
não podia representar dois eixos ao mesmo tempo, o condomínio era mostrado por id
(`0b90f232…`) em vez do nome, e o `role` exibido era o efetivo — que mistura o global com o
local sem deixar o admin ver onde está a fronteira.

**Decidido:**

- A tabela separa **Nível Global** de **Condomínios Vinculados**. O badge global tem três
  variantes — `Admin Global`, `Prestador de Serviços`, `Usuário Comum` — e `Usuário Comum`
  (quem só tem vínculos) é neutro de propósito: é a maioria e não tem nada de excepcional.
- Vínculos viram badges `Nome (Síndico|Morador)`, com nome real vindo de
  `membershipsWithStatus`. Acima de dois, o resto vai para um popover "+X mais" com a lista
  completa, senão a linha vira uma parede de badges.
- Badges de condomínio **não** mostram o status: a coluna ao lado já diz se a pessoa está
  ativa, pendente ou inativa, e repetir o mesmo dado em dois lugares só cria contradição
  possível.
- Busca por nome/e-mail e os filtros de escopo global e de condomínio são de **client**: a
  lista já chega completa, e o balde "apenas usuários" (`platformRole IS NULL`) é o tipo de
  coisa que se escreve em uma linha de filtro, não em query param.
- Filtro de condomínio sempre por vínculo, nunca por `User.condominiumId`: o ponteiro é o
  condomínio *ativo* de cada pessoa, então usá-lo esconderia de quem administra justamente os
  usuários multi-condomínio.
- Edição virou modal (`user-permissions-dialog.tsx`): um `Select` de cargo por linha não cabe
  quando o cargo global e o local por condomínio precisam mudar juntos. O formulário monta
  com `key={user.id}` em vez de efeito que reseta estado, para a tabela poder trocar o objeto
  `user` a cada save sem apagar o rascunho.
- As ações ficam num `DropdownMenu` de três pontinhos. "Desativar Usuário" faz
  `PATCH { isActive: false }` e não apaga nada; inativo volta com "Reativar Usuário". A própria
  linha do admin não se desativa.

**Contrato do `PATCH /users/:id`.** `UpdateUserDto` deixou de herdar `CreateUserDto`: as
regras `@ValidateIf` do create exigem `condominiumId` quando não há cargo global porque na
criação o destino é obrigatório. Herdadas no PATCH, elas rejeitavam com "condominiumId must be
a UUID" justamente as duas operações que a tela faz o tempo todo — `{ isActive: false }` e
`{ platformRole: null }`. No update todo campo é opcional e a exclusividade é conferida no
service. E, como trocar o nível global mexe no escopo por definição, o service:

- **recusa** promover para `PLATFORM_ADMIN`/`WORKER` enquanto houver qualquer membership, com
  mensagem mandando remover os vínculos antes (seção 4.1) — a versão anterior desta linha dizia
  que a promoção "soltava o condomínio ativo", o que apagava escopo por efeito colateral;
- ao rebaixar para `null`, devolve a pessoa para um vínculo aprovado (ou deixa sem escopo, se
  não houver nenhum);
- recusa `platformRole` junto de `condominiumId` no mesmo body;
- recusa `WORKER` sem empresa, com mensagem dizendo o que falta (regra que só cobre o `PATCH`;
  o `POST` deixa de exigir `companyId` enquanto não existir a tabela empresa↔prestador).

**Armadilha do fallback de escopo.** `firstApprovedCondominiumId` recebe o condomínio a
excluir. O vínculo rejeitado ou removido continua `APPROVED` no banco enquanto a query roda, e
sem o `not` o fallback devolveria o próprio condomínio que estava sendo abandonado — o ponteiro
"migraria" para ele e o usuário ficaria preso no escopo que o admin acabou de tirar. O caminho
inverso também tem regra: **aprovar** não usa fallback nenhum, porque quem não tem condomínio
ativo não tem outro vínculo aprovado para onde cair — o vínculo recém-aprovado é o escopo.

## 7. Testes e verificação

- Atualizar specs (13 arquivos `.spec.ts` do backend tocam `role`):
  - `users.service.spec` — updateAccess com `role`; rejeição do ativo migra para outro
    aprovado; switch de condomínio; filtro de `findAll` com `RESIDENT` vs `PLATFORM_ADMIN`.
  - `users.service.spec` — `addMembership`/`removeMembership` (o `addMembership` recusa alvo com
    `platformRole`); o fallback de escopo exclui o vínculo em questão; `update` desativa sem mexer
    no escopo, recusa promover a cargo global com vínculo pendente/aprovado, recusa
    `platformRole` + `condominiumId` no mesmo body, rebaixa voltando para um vínculo aprovado e
    recusa prestador sem empresa.
  - `users.service.spec` — `findOne` corta `memberships` no condomínio do ator quando ele é
    `SYNDIC`; `PLATFORM_ADMIN` continua recebendo todos os vínculos.
  - `dto/update-user.dto.spec` — o PATCH aceita `{ isActive: false }` e
    `{ platformRole: null }`, e o create recusa `condominiumId` com `PLATFORM_ADMIN` **e** com
    `WORKER`, além de exigir `condominiumId` quando não há cargo global.
  - `web: lib/admin-users.spec` — escopo global, status (inativo vence tudo, pendente sem
    aprovado, ativo com pendente + aprovado), filtro por vínculo e não por ponteiro ativo,
    rótulos e iniciais.
  - `condominium.service.spec` — join multi-condomínio; `findMembers` lendo `m.role`.
  - `auth` — buildAuthUser/jwt com role efetiva e memberships.
  - `request.service` — `ALLOWED_TRANSITIONS` re-tipada para `Record<EffectiveRole, ...>`,
    preservando as 4 chaves.
  - Seed.
- Rodar: typecheck (shared-types → api → web), lint, `npm test` (api + web),
  `npm run build` (web), smoke no dev (:3000/:3001) com conta multi-condomínio.
- Verificar no banco pós-migration que:
  - nenhum `User` com `platformRole` (`PLATFORM_ADMIN` **ou** `WORKER`) ficou com membership;
  - nenhum `User` com `platformRole` ficou com `condominiumId` preenchido (o seed precisa
    parar de vincular admin a condomínio, seção 4.1);
  - nenhuma membership ficou com `role` `NULL`;
  - o `UserRole` orfão foi realmente removido (`DROP TYPE` da etapa 6 da seção 1.4).

  Verificado em 2026-09-30 contra o banco de desenvolvimento: o único registro em violação era a
  membership `APPROVED/RESIDENT` de `admin@condo.app` na Villa Verde, vinda do atalho de demo do
  seed, e foi removida. Os quatro checks passaram e a Villa Verde voltou a ter 3 moradores + 1
  síndico.

## 8. Divisão do enum: inventário de impactos

Levantado em 2026-09-27 sobre o estado do código. A divisão do enum é o que **multiplica** o
escopo deste plano, então o inventário fica explícito.

### 8.1 Não muda (lê o `role` efetivo do contexto, não a coluna)

~12 pontos que seguem funcionando desde que `req.user.role` seja o efetivo:
`request-access.policy.ts`, `attachment.service.ts`, `request.service.ts` (incluindo
`ALLOWED_TRANSITIONS`, que só muda de tipo-chave), `condominium.service.ts` (gates de role),
`roles.guard.ts` (só os metadados de `SetMetadata` passam a citar os enums certos).

### 8.2 Muda (lê ou escreve a coluna `User.role`)

| Local | Mudança |
| --- | --- |
| `users.service.update` | `data.role` → `data.platformRole` |
| `users.service.create` | grava `platformRole` + `role` da membership |
| `users.service.toResponse` | expõe `role` efetivo + `platformRole` |
| `users.service.findProspects` | `m.user.role` → `m.role` |
| `users.service.updateAccess` | blocker de admin passa a checar `platformRole`/role da membership |
| `users.service.findAll` | filtro de role vira relação com memberships |
| `condominium.service.findMembers` | `m.user.role` → `m.role` |
| `condominium.service.getStats` | agrupa por role da membership; `byRole` se divide |
| `auth.service.buildAuthUser` | resolve o efetivo via helper |
| `jwt.strategy.validate` | idem |
| `prisma/seed.ts` | `data: { role, companyId }` → `platformRole` + role da membership |
| trigger `handle_new_user()` | remove `role` do `INSERT` em `User` (obrigatório) |

### 8.3 Shared-types

`enums/user-role.ts` (substituído), `enums/index.ts`, `index.ts`, `interfaces/auth.interface.ts`
(2 contratos), `interfaces/user.interface.ts`, `interfaces/member.interface.ts`,
`interfaces/prospect.interface.ts`, `interfaces/stats.interface.ts`, `inputs/create-user.input.ts`,
`inputs/update-user.input.ts`, `inputs/filter-user.input.ts`.

### 8.4 DTOs da API

`filter-user.dto.ts`, `create-user.dto.ts`, `update-user.dto.ts`, `user-response.dto.ts`,
`user-prospect-response.dto.ts`, `member-response.dto.ts`, `dashboard-stats.dto.ts`,
`update-user-access.dto.ts`.

### 8.5 Frontend (8 arquivos com `UserRole`)

`dashboard-shell.tsx` (itens de nav + `roles.includes`), `admin-dashboard.tsx` (2 pontos: comparação
e `<Select>`), `status-actions.tsx`, `app/dashboard/page.tsx`,
`app/dashboard/admin/page.tsx`, `app/dashboard/estatisticas/page.tsx`,
`app/dashboard/moradores/page.tsx`, `app/dashboard/requests/[id]/page.tsx`.

### 8.6 Escala

Contagem real, por `rg` sobre o estado de 2026-09-27 — **37 arquivos**, e não 19. A versão
anterior deste documento subestimava em quase 2× porque não contava specs nem separava
shared-types de DTOs:

| Grupo | Arquivos |
| --- | --- |
| `shared-types` | 11 |
| DTOs da API | 6 |
| Frontend | 8 |
| Specs do backend | 13 |
| Services backend (coluna `User.role`) | 5, dos quais 4 já constam acima |

O delta real da divisão do enum sobre o plano sem divisão é a **re-tipagem dos contratos** e a
**reescrita das 4 leituras de coluna** (seção 8.2), não o número bruto de arquivos. É por isso
que a divisão deve entrar **antes** das fases de service/frontend: fazê-la depois obriga a
refatorar o mesmo conjunto de arquivos duas vezes.

## Decisão adotada como padrão (ajustável)

- No admin, a edição de cargo altera a role da **membership ativa** do usuário.
  `platformRole` é um controle separado, para usuários sem membership. Se for preferível
  editar por condomínio explicitamente na aba Usuários (coluna/menu por condomínio), é um
  ajuste pontual.
- `User.condominiumId` permanece como ponteiro do condomínio ativo (seção 1.3).

## Ordem de execução sugerida

> Etapas 1 (parcial — migrations de `CondominiumMembership` já existem, falta a coluna `role`) e a
> parte de aprovação da etapa 5 já foram feitas. Restam os itens listados no aviso do topo.

1. **Shared-types primeiro**: `GlobalRole`, `CondominiumRole`, `EffectiveRole`, contratos e DTOs
   compartilhados. Fazendo antes, o compilador passa a apontar todos os call sites da seção 8.2
   de uma vez, em vez de descobrir-los um a um.
2. **Schema + migração**: seção 1.4 (7 passos, ordem obrigatória) + trigger da seção 1.5 +
   seed (incluindo parar de vincular `admin@condo.app` a condomínio, seção 4.1).
3. **Backend**: helper, `jwt`/`auth`, endpoints, `join`/`updateAccess`/`findMembers`/`findAll`/
   `findProspects`/`getStats`/`create`/`update`, regras de validação de `POST /users`
   (seção 4), correção do bug de `findOne` e tratamento do ponteiro pendurado (seção 2).
4. **Testes do backend** + lint/typecheck.
5. **Frontend**: services, contexto, switcher, `roles` da nav, abas admin.
6. **Web typecheck/build/tests** + smoke.