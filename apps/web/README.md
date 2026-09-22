# Condo Garcia - Frontend (Web)

Frontend do Sistema de Gestão de Condomínios, desenvolvido com Next.js (App Router), React 19 e Tailwind CSS v4.

---

## Estrutura de Pastas

```
apps/web/
├── components/
│   ├── auth/              # LoginForm, RegisterForm, AvatarUpload
│   ├── ui/                # button, input, card, dialog, table (shadcn/ui)
│   └── requests/          # request-card, request-detail, request-form,
│                          # request-attachments, status-actions
├── lib/                   # axios.ts (cliente HTTP com interceptor JWT), utils
├── providers/             # AuthProvider (contexto de autenticação + updateUser)
├── services/              # auth, requests, condominium, users, attachments
├── src/app/
│   ├── (auth)/
│   │   ├── login/          # Página de login
│   │   ├── register/       # Página de cadastro
│   │   ├── forgot-password/# Recuperação de senha (envia link)
│   │   └── reset-password/ # Redefinição de senha (token + e-mail)
│   ├── auth/callback/      # Troca token/code de confirmação e recuperação
│   ├── dashboard/
│   │   ├── page.tsx       # Painel principal com navegação + avatar no header
│   │   ├── profile/
│   │   │   └── page.tsx   # Perfil do usuário (nome + avatar)
│   │   └── requests/
│   │       ├── page.tsx       # Lista de solicitações com filtro por área
│   │       ├── [id]/page.tsx  # Detalhes + timeline + anexos + ações
│   │       └── new/page.tsx   # Criar nova solicitação (com upload de imagens)
│   ├── layout.tsx         # Layout raiz (Providers, fontes, CSS)
│   ├── globals.css        # Estilos globais Tailwind
│   └── page.tsx           # Landing page
└── middleware.ts           # Proteção de rotas (redireciona para /login)
```

---

## Funcionalidades

### Solicitações

- **Listagem** (`/dashboard/requests`) — cards clicáveis com status, área e solicitante; filtro por área (Hidráulica, Elétrica, Obra)
- **Detalhes** (`/dashboard/requests/[id]`) — informações completas, timeline de histórico com setas temporais, botões de transição de status por papel, galeria de anexos com preview de imagens
- **Criação** (`/dashboard/requests/new`) — formulário com título, descrição, área e validação; upload de imagens com preview (máx. 5, 5MB cada)
- **Transições de status** — botões dinâmicos conforme o papel do usuário e status atual da solicitação
- **Exclusão** — disponível para ADMIN e SYNDIC com diálogo de confirmação

### Anexos

- Upload de imagens vinculadas a uma solicitação (tipo: Evidência, Documento de Orçamento, Comprovação, Nota Fiscal)
- Grid responsivo com preview de imagens inline (thumbnail clicável abre em nova aba)
- Validação client-side (5MB) e server-side
- Exclusão de anexos individuais

### Perfil do Usuário

- **Avatar** — upload com preview circular, hover overlay com ícone de câmera, validação (2MB)
- **Nome** — campo editável com salvamento via `PATCH /users/me`
- **Dados** — e-mail e perfil exibidos como somente leitura
- Avatar visível no header do dashboard (clicável → perfil)

### Autenticação (Supabase Auth via API)

- Login/registro consomem a API NestJS, que usa o Supabase (GoTrue) como identity provider
- **Confirm email habilitado** — registro mostra estado "verifique seu e-mail" com botão para reenviar; confirmação via `/auth/callback`
- Recuperação de senha: "Esqueceu a senha?" → `/forgot-password` → link por e-mail → `/reset-password` (token + e-mail no query)
- Sessão em cookies httpOnly (`auth-token` + `auth-refresh-token`); sem tokens no frontend para chamadas à API
- Interceptor Axios: refresh com retry (fila com promise lock) ao receber 401; redireciona para `/login` se o refresh falhar
- Middleware Next.js protege rotas `/dashboard/*`

### Design

- Mobile-first responsivo (breakpoints `sm`, `lg`)
- Filtros em scroll horizontal no mobile
- Botões de ação adaptados (ícone apenas em telas pequenas)
- Tema escuro (zinc)

---

## Rotas

| Rota | Descrição | Acesso |
|------|-----------|--------|
| `/login` | Login | Público |
| `/register` | Cadastro | Público |
| `/forgot-password` | Recuperação de senha | Público |
| `/reset-password` | Redefinição de senha | Público |
| `/auth/callback` | Confirmação de e-mail / troca de token | Público |
| `/` | Landing page | Público |
| `/dashboard` | Painel de navegação | Autenticado |
| `/dashboard/requests` | Lista de solicitações | Autenticado |
| `/dashboard/requests/new` | Criar solicitação | Autenticado |
| `/dashboard/requests/[id]` | Detalhes da solicitação | Autenticado |
| `/dashboard/profile` | Perfil do usuário | Autenticado |

---

## Setup

```bash
# 1. Instalar dependências (raiz do monorepo)
npm install

# 2. Build dos tipos compartilhados
npm run -w packages/shared-types build

# 3. Subir Supabase + banco + MinIO, rodar migrations (ver apps/api)
supabase start          # GoTrue + Postgres locais (54321/54322; email em http://localhost:54324)
docker compose up -d minio api web

# 4. Iniciar frontend
npm run dev -w web
```

O servidor estará disponível em `http://localhost:3001`. O fluxo de auth depende da API e,
portanto, de `supabase start` + `npm run -w @condo-app/api start:dev` (veja `apps/api/README.md`).

> Emails de confirmação/recuperação em dev são capturados pelo Inbucket local
> (`http://localhost:54324`); sem isso o registro fica com "verifique seu e-mail" sem e-mail recebido.

---

## Variáveis de ambiente

| Variável | Descrição | Padrão |
|----------|-----------|--------|
| `API_URL` | URL base da API — usada nos rewrites `/api/*` (avaliada em build time) | `http://localhost:3000` |

Crie `apps/web/.env.local` para sobrescrever (ex.: `API_URL=http://localhost:3000`).

---

## Scripts

```bash
npm run dev       # Servidor de desenvolvimento (porta 3001)
npm run build     # Build de produção
npm run start     # Servidor de produção (porta 3001)
npm run lint      # ESLint
```

---

## Tecnologias

| Categoria | Tecnologia |
|-----------|------------|
| Framework | Next.js 16 (App Router) |
| UI | React 19, Tailwind CSS v4 |
| Componentes | shadcn/ui (Radix UI, CVA) |
| HTTP | Axios |
| Ícones | @phosphor-icons/react |
| Tipos | TypeScript, @condo-app/shared-types |
