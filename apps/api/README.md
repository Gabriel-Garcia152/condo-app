# API - Sistema de Gestão de Condomínios

## Sobre

API responsável por gerenciar:
- usuários e autenticação (JWT)
- condomínios
- solicitações de manutenção com máquina de status por papel
- orçamentos (modelo criado, sem endpoints/UI)
- transições de status com validação por papel (RESIDENT, SYNDIC, WORKER, ADMIN)

---

## Arquitetura

Monorepo com npm workspaces. Contratos compartilhados (enums, interfaces, inputs) vivem em `packages/shared-types` e são consumidos pela API via `@condo-app/shared-types`.

Estrutura modular no NestJS:

```
src/
  modules/
    auth/          # Autenticação (login, register, JWT, guards)
    users/         # CRUD de usuários
    condominium/   # CRUD de condomínios
    request/       # Solicitações com máquina de status e escopo por condomínio
    prisma/        # PrismaService (conexão com PostgreSQL)
    password/      # PasswordService (hash/compare centralizados)
```

---

## Banco de dados

Utiliza Prisma ORM v7 com PostgreSQL e adapter `@prisma/adapter-pg` (connection pool nativo).

### Modelos

- **User** — id, name, email, password, role, condominiumId
- **Condominium** — id, name, address
- **Request** — id, title, description, area, status, requesterId, condominiumId
- **StatusHistory** — registro de cada transição de status
- **Budget** — orçamento vinculado a uma solicitação
- **Attachment** — anexo vinculado a uma solicitação
- **Rating** — avaliação vinculada a uma solicitação

### Comandos principais:

```bash
npx prisma migrate dev
npx prisma generate
npx prisma studio
```

---

## Setup

### 1. Instalar dependências e build dos pacotes compartilhados

```bash
# Na raiz do monorepo:
npm install
npm run -w @condo-app/shared-types build
```

### 2. Variáveis de ambiente

Copie `.env.example` para `.env` e ajuste os valores:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/nest_app?schema=public"
JWT_SECRET="change_me_in_production"
JWT_EXPIRES_IN="1h"
```

---

### 3. Subir banco

```bash
docker compose up -d
```

---

### 4. Rodar migrations

```bash
npx prisma migrate dev
```

---

### 5. Rodar aplicação

```bash
npm run start:dev
```

---

## Migrations via npm scripts (da raiz)

```bash
npm run -w apps/api prisma:migrate
npm run -w apps/api prisma:studio
npm run -w apps/api prisma:generate
```

---

## Testes

O projeto utiliza **Jest** para testes unitários. Todos os módulos possuem cobertura de service + controller:

- `auth`
- `users`
- `condominium`
- `request`
- `prisma`

**Total:** 10 suites / 74 testes

### Como rodar

```bash
# Rodar todos os testes
npm run test

# Modo watch
npm run test:watch

# Cobertura
npm run test:cov
```

---

## Convenções

- Sem `entities/` — Prisma como fonte de verdade
- DTOs para validação, implementando interfaces de `@condo-app/shared-types`
- Services para regras de negócio
- Enums e interfaces compartilhadas em `packages/shared-types`
- Enums no padrão `const + type` (compatível com Prisma 7)
- `RolesGuard` para controle de acesso por papel nas rotas
- Escopo de dados por `condominiumId` para RESIDENT e SYNDIC

---

## Melhorias futuras

- [ ] Módulo de orçamentos (Budget) — endpoints e UI
- [ ] Upload de anexos
- [ ] Notificações em tempo real
- [ ] Cache e logs estruturados
- [ ] Testes de integração
