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
├── docs/             # Documentação técnica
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

# 3. Subir banco de dados + MinIO
docker compose up -d

# 4. Rodar migrations
npm run -w apps/api prisma:migrate

# 5. Iniciar API (http://localhost:3000)
npm run start:dev -w apps/api

# 6. Em outro terminal, iniciar o frontend (http://localhost:3001)
npm run dev -w apps/web
```

> O `docker-compose.yaml` sobe PostgreSQL (porta 5432), MinIO (porta 9000 API / 9001 console) e um container `minio-init` que cria automaticamente o bucket `condo-app`.

---

## Aplicações

### API (`apps/api`)

Backend NestJS com autenticação JWT, CRUD de usuários/condomínios/solicitações, máquina de status com validação por papel (RESIDENT, SYNDIC, WORKER, ADMIN), upload de imagens (attachments + avatar), armazenamento em MinIO (S3) ou local, e documentação Swagger em `/api`.

Comandos úteis:

```bash
npm run test -w apps/api          # Testes unitários (89 testes)
npm run -w apps/api prisma:studio # Interface do banco
```

### Web (`apps/web`)

Frontend Next.js com formulários de login/cadastro, dashboard com avatar do usuário, lista de solicitações com filtro por área, criação de solicitação com upload de imagens (preview + validação), página de detalhes com timeline de histórico, galeria de anexos com preview de imagens, transições de status por papel, exclusão com confirmação, página de perfil do usuário (edição de nome + avatar) e proteção de rotas via middleware.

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
| Infra | Docker Compose (PostgreSQL, MinIO, MinIO Init) |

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
- [ ] Módulo de orçamentos (Budget)
- [ ] Notificações em tempo real
- [ ] Aplicativo mobile
- [ ] Integrações externas (nota fiscal, pagamentos)
