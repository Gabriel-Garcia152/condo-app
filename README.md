# Sistema de Gestão de Condomínios

Plataforma para centralizar solicitações de manutenção em condomínios, conectando moradores, síndicos e prestadores de serviço.

---

## Estrutura do projeto

```text
condo-app/
├── apps/
│   ├── api/          # Backend (NestJS + Prisma + PostgreSQL)
│   └── web/          # Frontend (Next.js + React + Tailwind)
├── packages/
│   └── shared-types/ # Contratos compartilhados (enums, interfaces, inputs)
├── docs/             # Documentação técnica
├── docker-compose.yaml
└── package.json
```

---

## Pré-requisitos

- Node.js >= 20
- Docker (para o banco PostgreSQL)
- npm (workspaces)

---

## Como rodar o projeto

```bash
# 1. Instalar dependências (raiz do monorepo)
npm install

# 2. Build dos pacotes compartilhados
npm run -w packages/shared-types build

# 3. Subir banco de dados
docker compose up -d

# 4. Rodar migrations
npm run -w apps/api prisma:migrate

# 5. Iniciar API (http://localhost:3000)
npm run start:dev -w apps/api

# 6. Em outro terminal, iniciar o frontend (http://localhost:3001)
npm run dev -w apps/web
```

---

## Aplicações

### API (`apps/api`)

Backend NestJS com autenticação JWT, CRUD de usuários/condomínios/solicitações, máquina de status com validação por papel (RESIDENT, SYNDIC, WORKER, ADMIN) e documentação Swagger em `/api`.

Comandos úteis:

```bash
npm run test -w apps/api          # Testes unitários (74 testes)
npm run -w apps/api prisma:studio # Interface do banco
```

### Web (`apps/web`)

Frontend Next.js com formulários de login/cadastro, dashboard, lista de solicitações com filtro por área, página de detalhes com timeline de histórico, transições de status por papel, confirmação de exclusão e proteção de rotas via middleware.

---

## Fluxo de autenticação

1. Usuário acessa `/login` ou `/register`
2. Frontend envia requisição para `POST /auth/login` ou `POST /auth/register`
3. API valida dados, gera JWT (7 dias) e retorna `{ access_token, user }`
4. Frontend armazena token em `localStorage` + cookie (`auth-token`)
5. Middleware do Next.js verifica o cookie e protege rotas como `/dashboard`
6. Axios intercepta requisições e injeta `Bearer token` automaticamente
7. Em caso de 401, interceptor limpa sessão e redireciona para `/login`

---

## Máquina de status

### Transições permitidas por papel

| Papel | Transições |
|-------|------------|
| **ADMIN** | OPEN→PENDING/CANCELED, PENDING→BUDGETING/CANCELED, BUDGETING→APPROVED/OPEN, APPROVED→IN_PROGRESS/CANCELED, IN_PROGRESS→VALIDATING, VALIDATING→COMPLETED/ADJUSTING, ADJUSTING→BUDGETING |
| **SYNDIC** | OPEN→PENDING/COMPLETED/CANCELED, PENDING→COMPLETED, BUDGETING→APPROVED/COMPLETED/OPEN, APPROVED→COMPLETED, IN_PROGRESS→COMPLETED, VALIDATING→COMPLETED/ADJUSTING, ADJUSTING→COMPLETED/BUDGETING |
| **WORKER** | APPROVED→IN_PROGRESS, IN_PROGRESS→VALIDATING |
| **RESIDENT** | Abertura de solicitações (sem transições de status) |

---

## Tecnologias

| Camada | Tecnologias |
|--------|-------------|
| Backend | Node.js, NestJS, Prisma 7, PostgreSQL 15, JWT, bcrypt, class-validator |
| Frontend | Next.js 16, React 19, Tailwind CSS v4, shadcn/ui, Axios, Phosphor Icons |
| Compartilhado | TypeScript, npm workspaces |

---

## Roadmap

- [x] Autenticação (login/register)
- [x] CRUD de condomínios
- [x] CRUD de solicitações com máquina de status por papel
- [x] Filtro por área na listagem
- [x] Página de detalhes com timeline de histórico
- [x] Exclusão com confirmação
- [x] Mobile-first responsivo
- [ ] Módulo de orçamentos (Budget)
- [ ] Upload de anexos (imagens)
- [ ] Notificações em tempo real
- [ ] Aplicativo mobile
- [ ] Integrações externas (nota fiscal, pagamentos)
