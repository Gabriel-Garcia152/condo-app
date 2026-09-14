# API - Sistema de Gestão de Condomínios

## Sobre

API responsável por gerenciar:
- usuários e autenticação (Supabase Auth / GoTrue)
- condomínios
- solicitações de manutenção com máquina de status por papel
- upload de anexos (imagens de evidência, orçamento, etc.)
- avatar de usuário
- armazenamento de arquivos via MinIO (S3) ou local
- orçamentos (modelo criado, sem endpoints/UI)
- transições de status com validação por papel (RESIDENT, SYNDIC, WORKER, ADMIN)

---

## Arquitetura

Monorepo com npm workspaces. Contratos compartilhados (enums, interfaces, inputs) vivem em `packages/shared-types` e são consumidos pela API via `@condo-app/shared-types`.

Estrutura modular no NestJS:

```
src/
  modules/
    auth/          # Autenticação Supabase (login, register, refresh, guards)
    users/         # CRUD de usuários, avatar, perfil (/me)
    condominium/   # CRUD de condomínios
    request/       # Solicitações com máquina de status e escopo por condomínio
    attachment/    # Upload e gerenciamento de anexos vinculados a solicitações
    storage/       # Armazenamento de arquivos (Strategy: S3/Local)
    prisma/        # PrismaService (conexão com PostgreSQL)
```

### Storage Service (Strategy Pattern)

O `StorageService` é um módulo `@Global` que seleciona o driver de armazenamento via `STORAGE_DRIVER`:

- `S3StorageService` — upload/delete via AWS SDK para MinIO
- `LocalStorageService` — salva em `./uploads/`, servido via `express.static`
- `StorageServiceFacade` — fachada que delega para o driver correto

Ambos os drivers implementam `getPublicUrl()` para geração de URLs públicas.

---

## Banco de dados

Utiliza Prisma ORM v7 com PostgreSQL e adapter `@prisma/adapter-pg` (connection pool nativo).

### Modelos

- **User** — id, name, email, emailVerified, isActive, role, condominiumId, companyId?, avatarUrl? (senha vive em `auth.users` do Supabase)
- **Condominium** — id, name, address
- **Request** — id, title, description, area, status, requesterId, condominiumId
- **StatusHistory** — registro de cada transição de status
- **Budget** — orçamento vinculado a uma solicitação
- **Attachment** — id, url, type, originalName, mimeType, size, storageKey, requestId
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
DATABASE_URL="postgresql://postgres:postgres@localhost:54322/postgres?schema=public"

# Supabase Auth (obtidas com `npx supabase start` → status -o env)
SUPABASE_URL="http://127.0.0.1:54321"
SUPABASE_ANON_KEY="<ANON_KEY>"
SUPABASE_SERVICE_ROLE_KEY="<SERVICE_ROLE_KEY>"
SUPABASE_JWT_SECRET="<JWT_SECRET (fallback HS256)>"

# URL pública da aplicação web (usada nos links de confirmação/recuperação)
WEB_APP_URL="http://localhost:3001"

# Storage
STORAGE_DRIVER=s3
S3_ENDPOINT=http://localhost:9000
S3_REGION=us-east-1
S3_ACCESS_KEY=minioadmin
S3_SECRET_KEY=minioadmin
S3_BUCKET=condo-app
S3_PUBLIC_URL=http://localhost:9000/condo-app

# Local storage (quando STORAGE_DRIVER=local)
LOCAL_PUBLIC_URL=http://localhost:3000/uploads
UPLOAD_DIR=./uploads

# Limites de upload
MAX_FILE_SIZE=5242880
AVATAR_MAX_FILE_SIZE=2097152
```

---

### 3. Subir banco + MinIO

```bash
docker compose up -d
```

Isso sobe:
- PostgreSQL (porta 5432)
- MinIO API (porta 9000)
- MinIO Console (porta 9001)
- `minio-init` — cria o bucket `condo-app` automaticamente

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

## Endpoints principais

### Autenticação
- `POST /auth/register` — cadastro via Supabase `signUp` (envia e-mail de confirmação) (público)
- `POST /auth/verify-email` — valida token de confirmação de e-mail (público)
- `POST /auth/resend-confirmation` — reenvia o e-mail de confirmação (público)
- `POST /auth/login` — login (retorna access token + refresh token em cookies httpOnly) (público)
- `POST /auth/refresh` — renova o access token usando o refresh token (público)
- `POST /auth/logout` — encerra sessão e limpa os cookies (autenticado)
- `POST /auth/forgot-password` — envia link de recuperação de senha (público)
- `POST /auth/reset-password` — redefine a senha validando o OTP de recuperação (público)

### Usuários
- `GET /users/me` — dados do usuário autenticado
- `PATCH /users/me` — atualizar nome do usuário autenticado
- `PATCH /users/me/avatar` — upload de avatar (multipart)
- `GET /users` — listar usuários (ADMIN, SYNDIC)
- `POST /users` — criar usuário (ADMIN, SYNDIC)
- `PATCH /users/:id` — atualizar usuário (ADMIN)

### Solicitações
- `GET /requests` — listar solicitações (escopo por papel)
- `POST /requests` — criar solicitação
- `GET /requests/:id` — detalhes da solicitação
- `PATCH /requests/:id` — atualizar solicitação
- `DELETE /requests/:id` — excluir solicitação (ADMIN, SYNDIC)
- `PATCH /requests/:id/status` — transição de status

### Anexos
- `POST /attachments` — upload de anexo (multipart)
- `GET /attachments/by-request/:requestId` — listar anexos de uma solicitação
- `DELETE /attachments/:id` — excluir anexo

### Condomínios
- CRUD completo (ADMIN)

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
- `attachment`
- `storage`

**Total:** 22 suites / 236 testes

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
- `StorageService` com Strategy pattern (S3/Local) via injeção de dependência
- Módulo `@Global` para que qualquer módulo acesse o storage

---

## Melhorias futuras

- [ ] Módulo de orçamentos (Budget) — endpoints e UI
- [ ] Notificações em tempo real
- [ ] Testes de integração
- [ ] 2FA para operações sensíveis

Produção: todos os itens do audit concluídos. Ver `docs/operations/PRODUCTION_READINESS.md`.
