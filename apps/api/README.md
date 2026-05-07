# API - Sistema de Gestão de Condomínios

## Sobre

API responsável por gerenciar:

* usuários
* solicitações
* orçamentos
* condomínios

---

## Arquitetura

Baseada em NestJS com estrutura modular:

```id="9d3k2l"
src/
  modules/
    users/
    requests/
    budgets/
    condominiums/
```

---

## Banco de dados

Utiliza Prisma ORM com PostgreSQL.

### Comandos principais:

```bash id="8a1s2d"
npx prisma migrate dev
npx prisma generate
npx prisma studio
```

---

## Setup

### 1. Variáveis de ambiente

```env id="4f5g6h"
DATABASE_URL="postgresql://user:password@localhost:5432/nest_app?schema=public"
```

---

### 2. Subir banco

```bash id="7j8k9l"
# Na raiz do projeto:
docker compose up -d
```

---

### 3. Rodar migrations

```bash id="1q2w3e"
npx prisma migrate dev
```

---

### 4. Rodar aplicação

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
3. Gerar client
4. Implementar service/controller

---

## Convenções

* Não utilizar `entities/` (Prisma como fonte de verdade)
* DTOs para validação
* Services para regras de negócio

---

## Testes

O projeto utiliza o **Jest** para testes unitários. Atualmente, os seguintes módulos já possuem cobertura de testes (services e controllers):

* `auth`
* `users`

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

* fila de processamento (jobs)
* cache
* logs estruturados
* aumentar cobertura de testes para os demais módulos (condominiums, requests, budgets)
