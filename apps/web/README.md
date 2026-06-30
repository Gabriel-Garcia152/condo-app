# Condo App - Frontend (Web)

Frontend do Sistema de Gestao de Condominios, desenvolvido com Next.js (App Router), React 19 e Tailwind CSS v4.

---

## Estrutura de Pastas

```
apps/web/
├── components/
│   ├── auth/          # LoginForm, RegisterForm
│   ├── ui/            # button, input, card, dialog, table (shadcn/ui)
│   ├── condominium/   # (vazio - planejado)
│   ├── forms/         # (vazio - planejado)
│   ├── layout/        # (vazio - planejado)
│   └── requests/      # (vazio - planejado)
├── features/          # (vazio - planejado)
├── hooks/             # (vazio - planejado)
├── lib/               # axios.ts (cliente HTTP com interceptor JWT), api-client.ts, utils.ts
├── providers/         # AuthProvider (contexto de autenticacao)
├── services/          # auth.ts (loginService, registerService, logoutService)
├── store/             # (vazio - planejado)
├── styles/            # (vazio - planejado)
├── types/             # (vazio - planejado)
├── src/app/
│   ├── (auth)/
│   │   ├── login/     # Pagina de login
│   │   └── register/  # Pagina de cadastro
│   ├── dashboard/     # Painel principal (protegido por middleware)
│   ├── condominiums/  # (vazio - planejado)
│   ├── profile/       # (vazio - planejado)
│   ├── requests/      # (vazio - planejado)
│   ├── layout.tsx     # Layout raiz (Providers, fontes, CSS)
│   ├── globals.css    # Estilos globais Tailwind
│   └── page.tsx       # Landing page
└── middleware.ts       # Protecao de rotas (redireciona para /login se nao autenticado)
```

---

## Requisitos

- Node.js >= 20
- API rodando em `http://localhost:3000` (ver `apps/api/README.md`)

---

## Setup

```bash
# 1. Instalar dependencias (raiz do monorepo)
npm install

# 2. Build dos tipos compartilhados
npm run -w packages/shared-types build

# 3. Subir banco e rodar migrations (ver apps/api)

# 4. Iniciar frontend
npm run dev -w web
```

O servidor estara disponivel em `http://localhost:3001`.

---

## Variaveis de ambiente

| Variavel | Descricao | Padrao |
|----------|-----------|--------|
| `NEXT_PUBLIC_API_URL` | URL base da API | `http://localhost:3000` |

Crie `apps/web/.env.local` para sobrescrever.

---

## Fluxo de autenticacao

1. Usuario preenche formulario em `/login` ou `/register`
2. `LoginForm` / `RegisterForm` chama `loginService` / `registerService` (axios)
3. API retorna `{ access_token, user }`
4. AuthProvider armazena token em `localStorage` e cookie `auth-token`
5. Interceptor do Axios injeta `Authorization: Bearer <token>` em todas as requisicoes
6. Em caso de 401, interceptor limpa sessao e redireciona para `/login`
7. Middleware do Next.js le o cookie e protege rotas (`/dashboard`)

---

## Scripts

```bash
npm run dev       # Servidor de desenvolvimento (porta 3001)
npm run build     # Build de producao
npm run start     # Servidor de producao (porta 3001)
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
| Icones | @phosphor-icons/react |
| Tipos | TypeScript, @condo-app/shared-types |
