# Condo App - Frontend (Web)

Frontend do Sistema de Gestão de Condomínios, desenvolvido com Next.js (App Router), React 19 e Tailwind CSS v4.

---

## Estrutura de Pastas

```
apps/web/
├── components/
│   ├── auth/              # LoginForm, RegisterForm
│   ├── ui/                # button, input, card, dialog, table (shadcn/ui)
│   └── requests/          # request-card, request-detail, status-actions, request-form
├── lib/                   # axios.ts (cliente HTTP com interceptor JWT), utils
├── providers/             # AuthProvider (contexto de autenticação)
├── services/              # auth, requests, condominium
├── src/app/
│   ├── (auth)/
│   │   ├── login/         # Página de login
│   │   └── register/      # Página de cadastro
│   ├── dashboard/
│   │   ├── page.tsx       # Painel principal com navegação
│   │   └── requests/
│   │       ├── page.tsx       # Lista de solicitações com filtro por área
│   │       ├── [id]/page.tsx  # Detalhes da solicitação + timeline + ações
│   │       └── new/page.tsx   # Criar nova solicitação
│   ├── layout.tsx         # Layout raiz (Providers, fontes, CSS)
│   ├── globals.css        # Estilos globais Tailwind
│   └── page.tsx           # Landing page
└── middleware.ts           # Proteção de rotas (redireciona para /login)
```

---

## Funcionalidades

### Solicitações

- **Listagem** (`/dashboard/requests`) — cards clicáveis com status, área e solicitante; filtro por área (Hidráulica, Elétrica, Obra)
- **Detalhes** (`/dashboard/requests/[id]`) — informações completas, timeline de histórico com setas temporais, botões de transição de status por papel
- **Criação** (`/dashboard/requests/new`) — formulário com título, descrição, área e validação
- **Transições de status** — botões dinâmicos conforme o papel do usuário e status atual da solicitação
- **Exclusão** — disponível para ADMIN e SYNDIC com diálogo de confirmação

### Autenticação

- Login e registro com JWT
- Sessão persistida via `localStorage` + cookie `auth-token`
- Interceptor Axios injeta `Bearer token` em todas as requisições
- Redirecionamento automático para `/login` em caso de 401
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
| `/` | Landing page | Público |
| `/dashboard` | Painel de navegação | Autenticado |
| `/dashboard/requests` | Lista de solicitações | Autenticado |
| `/dashboard/requests/new` | Criar solicitação | Autenticado |
| `/dashboard/requests/[id]` | Detalhes da solicitação | Autenticado |

---

## Setup

```bash
# 1. Instalar dependências (raiz do monorepo)
npm install

# 2. Build dos tipos compartilhados
npm run -w packages/shared-types build

# 3. Subir banco e rodar migrations (ver apps/api)

# 4. Iniciar frontend
npm run dev -w web
```

O servidor estará disponível em `http://localhost:3001`.

---

## Variáveis de ambiente

| Variável | Descrição | Padrão |
|----------|-----------|--------|
| `NEXT_PUBLIC_API_URL` | URL base da API | `http://localhost:3000` |

Crie `apps/web/.env.local` para sobrescrever.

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
