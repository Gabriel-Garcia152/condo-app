# Sistema de Gestão de Condomínios

Plataforma para centralizar solicitações de manutenção em condomínios, conectando moradores, síndicos e prestadores de serviço.

---

## Estrutura do projeto

```text
condo-app/
├── apps/
│   ├── api/          # Backend (NestJS + Prisma + PostgreSQL + MinIO)
│   └── web/          # Frontend (Next.js + React + Tailwind)
├── packages/
│   └── shared-types/ # Contratos compartilhados (enums, interfaces, inputs)
├── docs/             # Documentação técnica (veja docs/README.md)
├── docker-compose.yaml
└── package.json
```

---

## Pré-requisitos

- Node.js >= 20
- Docker (PostgreSQL + MinIO para storage de imagens)
- npm (workspaces)

---

## Como rodar o projeto

```bash
# 1. Instalar dependências (raiz do monorepo)
npm install

# 2. Build dos pacotes compartilhados
npm run -w packages/shared-types build

# 3. Copiar variáveis de ambiente e ajustar valores
cp apps/api/.env.example apps/api/.env
# ⚠️ JWT_SECRET é obrigatório — gere com:
# node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 4. Subir banco de dados + MinIO
docker compose up -d postgres minio minio-init

# 5. Rodar migrations
npm run -w apps/api prisma:migrate

# 6. Iniciar API (http://localhost:3000)
npm run start:dev -w apps/api

# 7. Em outro terminal, iniciar o frontend (http://localhost:3001)
npm run dev -w apps/web
```

### Produção (Docker Compose + Supabase)

```bash
# 1. Criar projeto no Supabase (supabase.com/dashboard)

# 2. Copiar e ajustar .env
cp apps/api/.env.example apps/api/.env
# Defina DATABASE_URL com a connection string do Supabase
# Defina JWT_SECRET, CORS_ORIGIN, S3_PUBLIC_URL

# 3. Subir com override de produção (Supabase DB + MinIO)
docker compose -f docker-compose.yaml -f docker-compose.prod.yaml up -d --build

# 4. Rodar migrations no Supabase
DATABASE_URL="<supabase-connection-string>" npx prisma migrate deploy
```

> **Produção:** Supabase (PostgreSQL) + MinIO (storage) + Docker Compose.
> **Desenvolvimento:** `docker compose up -d postgres minio minio-init` (local).
> Veja `docs/adr/0001-supabase-database-storage-strategy.md` para a decisão arquitetural.

---

## Aplicações

### API (`apps/api`)

Backend NestJS com autenticação JWT, CRUD de usuários/condomínios/solicitações, máquina de status com validação por papel (RESIDENT, SYNDIC, WORKER, ADMIN), upload de imagens (attachments + avatar), armazenamento em MinIO (S3) ou local, e documentação Swagger em `/api`.

Comandos úteis:

```bash
npm run test -w apps/api          # Testes unitários (92 testes)
npm run -w apps/api prisma:studio # Interface do banco
```

### Web (`apps/web`)

Frontend Next.js com formulários de login/cadastro, dashboard com avatar do usuário, lista de solicitações com filtro por área, criação de solicitação com upload de imagens (preview + validação), página de detalhes com timeline de histórico, galeria de anexos com preview de imagens, transições de status por papel, exclusão com confirmação, página de perfil do usuário (edição de nome + avatar) e proteção de rotas via middleware.

---

## Fluxo de autenticação

1. Usuário acessa `/login` ou `/register`
2. Frontend envia requisição para `POST /auth/login` ou `POST /auth/register`
3. API valida dados, gera JWT (expiração via `JWT_EXPIRES_IN`) e seta cookie HttpOnly `auth-token`
4. Frontend usa `withCredentials: true` — cookie é enviado automaticamente
5. Middleware do Next.js verifica o cookie e protege rotas como `/dashboard`
6. Axios intercepta requisições e injeta cookie automaticamente
7. Em caso de 401, interceptor limpa sessão e redireciona para `/login`
8. Logout via `POST /auth/logout` — limpa cookie no servidor

---

## Máquina de status

### Transições permitidas por papel

| Papel | Transições |
|-------|------------|
| **ADMIN** | OPEN→PENDING/CANCELED, PENDING→BUDGETING/CANCELED, BUDGETING→APPROVED/OPEN, APPROVED→IN_PROGRESS/CANCELED, IN_PROGRESS→VALIDATING, VALIDATING→COMPLETED/ADJUSTING, ADJUSTING→BUDGETING |
| **SYNDIC** | OPEN→PENDING/COMPLETED/CANCELED, PENDING→COMPLETED, BUDGETING→APPROVED/COMPLETED/OPEN, APPROVED→COMPLETED, IN_PROGRESS→COMPLETED, VALIDATING→COMPLETED/ADJUSTING, ADJUSTING→COMPLETED/BUDGETING |
| **WORKER** | APPROVED→IN_PROGRESS, IN_PROGRESS→VALIDATING |
| **RESIDENT** | Abertura de solicitações (sem transições de status) |

### Leitura de solicitações por perfil

A política de acesso é centralizada em `apps/api/src/common/access/request-access.policy.ts`:

- `ADMIN` — vê solicitações de todos os condomínios.
- `SYNDIC` / `RESIDENT` — vêem apenas solicitações do **próprio condomínio** e exigem cadastro de membro **aprovado**.
- `WORKER` — vê solicitações de todos os condomínios, **exceto** as de status `OPEN` (listagem, detalhe e anexos).
- Membros com cadastro pendente/recusado podem se autenticar (para o próprio `/users/me`), mas recebem `403 Forbidden` em recursos que exigem aprovação.

### Gestão de usuários por perfil

- `GET /users` e `GET /users/:id` — `SYNDIC` enxerga apenas usuários do **próprio condomínio** (inclusive via membership); `ADMIN` enxerga todos.
- `PATCH /users/:id/access` — `SYNDIC` só aprova/revoga membros do **próprio condomínio**, exige cadastro aprovado, e não pode alterar o próprio acesso nem o acesso de `ADMIN`s.

---

## Armazenamento de arquivos

O sistema utiliza o padrão Strategy para armazenamento de imagens:

- **MinIO (S3)** — driver `s3`, armazena no bucket `condo-app` via AWS SDK
- **Local** — driver `local`, salva em `./uploads/` e serve via `express.static`

O driver é selecionado pela variável `STORAGE_DRIVER` (valores: `s3` ou `local`).

Anexos de solicitações e avatares de usuário são salvos via `POST /attachments` e `PATCH /users/me/avatar`, respectivamente.

---

## Tecnologias

| Camada | Tecnologias |
|--------|-------------|
| Backend | Node.js, NestJS, Prisma 7, PostgreSQL 15, MinIO (S3), JWT, bcrypt, class-validator, AWS SDK |
| Frontend | Next.js 16, React 19, Tailwind CSS v4, shadcn/ui, Axios, Phosphor Icons |
| Compartilhado | TypeScript, npm workspaces |
| Infra | Docker Compose (PostgreSQL, MinIO, MinIO Init, API, Web), Helmet, Rate Limiting, Cookie HttpOnly, DB Indexes, Optimistic Locking |

---

## Roadmap

- [x] Autenticação (login/register)
- [x] CRUD de condomínios
- [x] CRUD de solicitações com máquina de status por papel
- [x] Filtro por área na listagem
- [x] Página de detalhes com timeline de histórico
- [x] Exclusão com confirmação
- [x] Mobile-first responsivo
- [x] Upload de anexos (imagens em solicitações)
- [x] Upload de avatar de usuário
- [x] Perfil do usuário (edição de nome + avatar)
- [x] Armazenamento em MinIO (S3) com driver local alternativo
- [x] Helmet (security headers)
- [x] Rate limiting global (APP_GUARD)
- [x] Swagger condicional (SWAGGER_ENABLED)
- [x] Dockerfiles multi-stage (API + Web)
- [x] Docker Compose completo (PostgreSQL + MinIO + API + Web)
- [x] Cookie HttpOnly para JWT
- [x] Auth para /uploads
- [x] Global exception filter
- [x] DB indexes
- [x] JWT_EXPIRES_IN via env
- [x] Password strength validation
- [x] Healthcheck endpoint (/health)
- [x] Graceful shutdown (enableShutdownHooks)
- [x] Optimistic locking para status
- [x] Structured audit log
- [x] Stale request cleanup (cron)
- [ ] Notificações em tempo real
- [ ] Aplicativo mobile
- [ ] Integrações externas (nota fiscal, pagamentos)

Veja `docs/operations/PRODUCTION_READINESS.md` para detalhes.
