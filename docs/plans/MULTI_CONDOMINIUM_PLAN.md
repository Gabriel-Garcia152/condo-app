# Plano — Troca de condomínio + role por condomínio

Status: **parcialmente implementado** (verificado em 2026-09-27)

Escopo inclui a divisão do enum `UserRole` em `GlobalRole` + `CondominiumRole` e a renomeação de
`User.role` para `User.platformRole` (decisão de 2026-09-27, detalhada na seção 8).

> **O que já está em produção:**
> - Fluxo de **aprovação de acesso**: `GET /users/prospects` e `PATCH /users/:id/access`, com painel
>   em `apps/web/components/admin/admin-dashboard.tsx`; `CondominiumMembership` existe no schema e
>   `updateAccess` aprova/rejeita com status (`MembershipStatus`).
>
> **O que NÃO foi implementado (continua pendente):**
> - `CondominiumMembership.role` — a tabela **não tem coluna `role`**. O `role` continua em
>   `User.role` (global). Portanto **não há "role por condomínio"**; este plano, nessa parte, é
>   integralmente futuro.
> - **Divisão do enum `UserRole`** (decidido em 2026-09-27, ver seção 1.2 e seção 8) — hoje um
>   único enum `UserRole` (`RESIDENT`/`SYNDIC`/`ADMIN`/`WORKER`) mistura **escopo por condomínio**
>   com **escopo global**, e a coluna se chama `User.role`. O plano passa a exigir
>   `User.platformRole GlobalRole?` + `CondominiumMembership.role CondominiumRole`. Nada disso
>   foi aplicado: o banco ainda tem `User.role UserRole NOT NULL DEFAULT 'RESIDENT'`.
> - `PATCH /users/me/active-condominium` e `GET /users/me/memberships` — **não existem** nenhum dos
>   dois endpoints. Não há `memberships` no `req.user`.
> - `services/users.ts` **não tem** `getMyCondominiums()`/`switchActiveCondominium()`.
> - `auth-context.tsx` **não expõe** `switchCondominium()`.
> - `dashboard-shell.tsx` **não tem** switcher de condomínio.
> - `join()` ainda bloqueia quem já tem condomínio ativo ("Você já pertence a um condomínio") —
>   a seção Contexto abaixo descreve o estado real.
>
> As referências a caminhos/linhas neste documento (`jwt.strategy.ts:48-92`,
> `condominium.service.ts:80`, `users.service.ts:230`, `request-access.policy.ts:62`) são da data
> da redação e podem ter deslocado. O restante do plano é utilizável como especificação do que
> falta. Para o estado atual, ver [`../reference/ARCHITECTURE.md`](../reference/ARCHITECTURE.md).

## Contexto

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
- Um morador aprovado em vários condomínios enxerga **apenas o condomínio ativo** (as políticas
  não mudam de escopo).
- Excluir um condomínio faz **CASCADE** nas memberships. `Request.condominiumId` permanece
  `RESTRICT` (protege o histórico de solicitações).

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
aprovação exibindo administrators. Com a divisão do enum o caso é **impossível por construção**:
`CondominiumRole` não tem valor `ADMIN`.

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
  devolve `{ role, platformRole, condominiumId, membershipStatus, memberships }`, com
  `role = membershipAtiva?.role ?? platformRole`.
- **O fallback só é alcançável quando não há membership ativa.** `RESIDENT`/`SYNDIC` passam a vir
  exclusivamente da membership ativa; `PLATFORM_ADMIN`/`WORKER` nunca têm membership e por isso
  resolvem por `User.platformRole`. O cálculo deixa de ser uma heurística de precedência e passa a
  ser uma função total sobre dois eixos disjuntos.
- `jwt.strategy.ts` e `auth.service.ts:buildAuthUser` passam a usar o helper;
  `req.user` ganha `memberships` (lista de APPROVED) para o switcher.
- Sem mudança de token: o JWT é stateless e cada request re-lê o banco, então a troca
  tem efeito imediato sem novo login.

## 3. Endpoints novos (users module)

- `GET /users/me/condominiums` → memberships
  `{ condominiumId, condominiumName, role, status }` (para o switcher).
- `PATCH /users/me/active-condominium` `{ condominiumId }` → valida membership
  **APPROVED** existente; seta `User.condominiumId`; retorna o `IUser` efetivo.
  **Não** sincronizar `user_metadata.condominiumId` no Supabase: o gatilho
  `handle_new_user()` só dispara em `AFTER INSERT ON auth.users` e o outro é
  `AFTER UPDATE OF email_confirmed_at`, então nenhum gatilho lê `condominiumId` de metadata após
  o cadastro. A chamada seria inócua e acrescentaria um modo de falha.

## 4. Mudanças nos fluxos existentes (backend)

- **join()**: remover o bloqueio "já pertence a um condomínio" → bloquear somente se já
  existe membership **APPROVED** naquele condomínio; manter gate de role
  (`RESIDENT`/`SYNDIC` — hoje o gate é `!== RESIDENT`, o que impede um `SYNDIC` aprovado no
  condomínio A de pedir entrada no B); nova membership nasce `role = RESIDENT`.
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
- `dashboard-shell.tsx`: **switcher de condomínio** na sidebar (dropdown/Select) quando
  `user.memberships.length > 1`; exibe o nome do atual + lista para trocar. Nav e
  permissões reagem porque `user.role`/`user.condominiumId` mudam via getMe.
  Os `roles: [...]` de cada item de navegação passam a misturar os dois enums
  (hoje: `[SYNDIC, ADMIN]`, `[SYNDIC]`, `[ADMIN]`) e o `roles.includes(user.role)` precisa
  aceitar a união.
- Admin **Usuários**: o Select de cargo passa a editar a role da membership ativa
  (comportamento da seção 4; usuários multi-condomínio refletem a membership ativa), e um
  controle separado passa a editar `platformRole` para usuários sem membership.
- **Entradas** (aprovação): manter APPROVED com role `RESIDENT` por padrão (picker de
  role na aprovação é opcional / nice-to-have).
- Profile: mostrar condomínio ativo + role (opcional).
- `status-actions.tsx` e as páginas de dashboard/estatísticas/moradores/request[l]
  consomem `UserRole` e precisam passar a `EffectiveRole` / aos enums correspondentes.

## 7. Testes e verificação

- Atualizar specs (13 arquivos `.spec.ts` do backend tocam `role`):
  - `users.service.spec` — updateAccess com `role`; rejeição do ativo migra para outro
    aprovado; switch de condomínio; filtro de `findAll` com `RESIDENT` vs `PLATFORM_ADMIN`.
  - `condominium.service.spec` — join multi-condomínio; `findMembers` lendo `m.role`.
  - `auth` — buildAuthUser/jwt com role efetiva e memberships.
  - `request.service` — `ALLOWED_TRANSITIONS` re-tipada para `Record<EffectiveRole, ...>`,
    preservando as 4 chaves.
  - Seed.
- Rodar: typecheck (shared-types → api → web), lint, `npm test` (api + web),
  `npm run build` (web), smoke no dev (:3000/:3001) com conta multi-condomínio.
- Verificar no banco pós-migration que nenhum `User` ficou com `role = 'ADMIN'` sem
  `platformRole`, e que nenhuma membership ficou com `role` null.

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

19 arquivos de código + 1 migration + 1 trigger, contra 19 do plano sem a divisão do enum — o
delta real é a re-tipagem dos contratos e a reescrita das 4 leituras de coluna, não o número
bruto de arquivos. É por isso que a divisão deve entrar **antes** das fases de service/frontend:
fazê-la depois obriga a refatorar o mesmo conjunto de arquivos duas vezes.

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
   seed.
3. **Backend**: helper, `jwt`/`auth`, endpoints, `join`/`updateAccess`/`findMembers`/`findAll`/
   `findProspects`/`getStats`/`create`/`update`, correção do bug de `findOne`.
4. **Testes do backend** + lint/typecheck.
5. **Frontend**: services, contexto, switcher, `roles` da nav, abas admin.
6. **Web typecheck/build/tests** + smoke.