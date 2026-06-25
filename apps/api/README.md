# API - Sistema de Gestão de Condomínios

## Sobre

API responsável por gerenciar:

* usuários
* condomínios
* solicitações de manutenção
* orçamentos
* transições de status com validação por papel

---

## Arquitetura

Monorepo com npm workspaces. Contratos compartilhados (enums, interfaces, inputs) vivem em `packages/shared-types` e são consumidos pela API via `@condo-app/shared-types`.

Estrutura modular no NestJS:

```id="9d3k2l"
src/
  modules/
    auth/          # Autenticação (login, register, JWT)
    users/         # CRUD de usuários
    condominium/   # CRUD de condomínios
    request/       # Solicitações com transições de status e escopo por papel
    prisma/        # PrismaService (conexão com PostgreSQL)
    password/      # PasswordService (hash/compare centralizados)
```

---

## Banco de dados

Utiliza Prisma ORM v7 com PostgreSQL e adapter `@prisma/adapter-pg` (connection pool nativo).

### Comandos principais:

```bash id="8a1s2d"
npx prisma migrate dev
npx prisma generate
npx prisma studio
```

---

## Setup

### 1. Instalar dependências e build dos pacotes compartilhados

```bash id="4a5b6c"
# Na raiz do monorepo:
npm install
npm run -w @condo-app/shared-types build
```

### 2. Variáveis de ambiente

Copie `.env.example` para `.env` e ajuste os valores:

```env id="4f5g6h"
DATABASE_URL="postgresql://user:password@localhost:5432/nest_app?schema=public"
JWT_SECRET="change_me_in_production"
JWT_EXPIRES_IN="1h"
```

---

### 3. Subir banco

```bash id="7j8k9l"
# Na raiz do projeto:
docker compose up -d
```

---

### 4. Rodar migrations

```bash id="1q2w3e"
npx prisma migrate dev
```

---

### 5. Rodar aplicação

```bash id="4r5t6y"
npm run start:dev
```

---

## Debug

### Interface do banco

```bash id="7u8i9o"
npx prisma studio
```

---

## Fluxo de desenvolvimento

1. Alterar `schema.prisma`
2. Rodar migration
3. Gerar client (`npx prisma generate`)
4. Se necessário, atualizar enums/interfaces em `packages/shared-types`
5. Build do shared-types (`npm run -w @condo-app/shared-types build`)
6. Implementar service/controller

---

## Convenções

* Não utilizar `entities/` (Prisma como fonte de verdade)
* DTOs para validação, implementando interfaces de `@condo-app/shared-types`
* Services para regras de negócio
* Enums e interfaces compartilhadas em `packages/shared-types/`
* Enums no padrão `const + type` (compatível com Prisma 7)

---

## Testes

O projeto utiliza o **Jest** para testes unitários. Todos os módulos possuem cobertura de service + controller:

* `auth`
* `users`
* `condominium`
* `request`
* `prisma`

**Total:** 10 suites / 74 testes

### Como rodar os testes

```bash
# Rodar todos os testes
npm run test

# Rodar testes em modo watch
npm run test:watch

# Gerar relatório de cobertura de testes
npm run test:cov
```

---

## Melhorias futuras

* [ ] Módulo de orçamentos (Budget)
* [ ] Fila de processamento (jobs)
* [ ] Cache
* [ ] Logs estruturados
* [ ] Cobertura de testes para cenários de integração
