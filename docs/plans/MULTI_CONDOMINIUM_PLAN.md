# Plano — Troca de condomínio + role por condomínio

Status: planejado (não iniciado)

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

## 1. Schema + migração

- Adicionar `role UserRole @default(RESIDENT)` em `CondominiumMembership`
  (`schema.prisma`).
- Nova migração SQL: `ALTER TABLE` + backfill
  `UPDATE "CondominiumMembership" m SET role = u.role FROM "User" u WHERE u.id = m."userId";`
  (preserva a semântica atual).
- Atualizar o trigger `handle_new_user()`
  (`migrations/20260913153816_add_supabase_auth_fields/migration.sql`) para inserir a
  membership com `role = 'RESIDENT'`.
- Seed: usuário multi-condomínio (ex.: síndico da Villa Verde + morador do Horizonte)
  e aplicar `role` nas memberships aprovadas (`prisma/seed.ts`).

## 2. Regra central: `role` efetivo + contextos

- Novo helper (ex.: `utils/resolve-user-context.ts`) que carrega user + memberships e
  devolve `{ role: membershipAtiva?.role ?? User.role, condominiumId, membershipStatus,
  memberships }`.
- `User.role` continua sendo o **fallback** global (usado por ADMIN/WORKER sem
  membership); RESIDENT/SYNDIC passam a ter role vinda da membership ativa.
- `jwt.strategy.ts` e `auth.service.ts:buildAuthUser` passam a usar o helper;
  `req.user` ganha `memberships` (lista de APPROVED) para o switcher.
- Sem mudança de token: o JWT é stateless e cada request re-lê o banco, então a troca
  tem efeito imediato sem novo login.

## 3. Endpoints novos (users module)

- `GET /users/me/condominiums` → memberships
  `{ condominiumId, condominiumName, role, status }` (para o switcher).
- `PATCH /users/me/active-condominium` `{ condominiumId }` → valida membership
  **APPROVED** existente; seta `User.condominiumId`; sincroniza
  `user_metadata.condominiumId` no Supabase; retorna o `IUser` efetivo.

## 4. Mudanças nos fluxos existentes (backend)

- **join()**: remover o bloqueio "já pertence a um condomínio" → bloquear somente se já
  existe membership **APPROVED** naquele condomínio; manter gate de role
  (RESIDENT/SYNDIC); nova membership nasce `role = RESIDENT`.
- **updateAccess** (`users.service.ts`): aceitar `role?` no body (default RESIDENT) e
  gravar na membership ao aprovar; ao aprovar, definir o ativo **só se o usuário não
  tiver condomínio ativo**; ao **rejeitar o condomínio ativo**, migrar o ativo para
  outra membership APPROVED (ou null).
- **findMembers** (`condominium.service.ts`): retornar `m.role` (role da membership) no
  lugar de `m.user.role`.
- **PATCH /users/:id** (edição de role do admin): aplicar role na **membership ativa**
  do usuário (ou em `condominiumId` do body) + `User.role` como fallback; usuários sem
  membership (ADMIN/WORKER) seguem usando só `User.role`.
- Políticas (`request-access.policy.ts`), request/attachment: **sem mudança** — já
  operam sobre o `role`/`condominiumId` efetivos.

## 5. Shared-types

- Nova `IUserMembershipSummary { condominiumId; condominiumName; role; status }`.
- `IUser` ganha opcional `memberships?: IUserMembershipSummary[]` (`role` passa a ser o
  efetivo).
- `IUpdateUserAccessInput` ganha `role?: UserRole`.

## 6. Frontend

- `services/users.ts`: `getMyCondominiums()`, `switchActiveCondominium(id)`.
- `auth-context.tsx`: expor `switchCondominium()` que chama a API e atualiza `user`
  (efetivo).
- `dashboard-shell.tsx`: **switcher de condomínio** na sidebar (dropdown/Select) quando
  `user.memberships.length > 1`; exibe o nome do atual + lista para trocar. Nav e
  permissões reagem porque `user.role`/`user.condominiumId` mudam via getMe.
- Admin **Usuários**: o Select de cargo passa a editar a role da membership ativa
  (comportamento da seção 4; usuários multi-condomínio refletem a membership ativa).
- **Entradas** (aprovação): manter APPROVED com role `RESIDENT` por padrão (picker de
  role na aprovação é opcional / nice-to-have).
- Profile: mostrar condomínio ativo + role (opcional).

## 7. Testes e verificação

- Atualizar specs:
  - `users.service.spec` — updateAccess com `role`; rejeição do ativo migra para outro
    aprovado; switch de condomínio.
  - `condominium.service.spec` — join multi-condomínio.
  - `auth` — buildAuthUser/jwt com role efetiva e memberships.
  - Seed.
- Rodar: typecheck (shared-types → api → web), lint, `npm test` (api + web),
  `npm run build` (web), smoke no dev (:3000/:3001) com conta multi-condomínio.

## Decisão adotada como padrão (ajustável)

- No admin, a edição de cargo altera a role da **membership ativa** do usuário
  (+ fallback `User.role`). Se for preferível editar por condomínio explicitamente na
  aba Usuários (coluna/menu por condomínio), é um ajuste pontual.

## Orderm de execução sugerida

1. Migração + schema + trigger + seed
2. Shared-types
3. Backend (helper, jwt/auth, endpoints, join/updateAccess/findMembers/update)
4. Testes do backend + lint/typecheck
5. Frontend (services, contexto, switcher, abas admin)
6. Web typecheck/build/tests + smoke