# Condo App - Frontend (Web)

Este é o frontend do **Sistema de Gestão de Condomínios**, desenvolvido utilizando **Next.js** (App Router), **React 19**, **Tailwind CSS** e integrado ao monorepo com npm workspaces.

---

## 🏗️ Arquitetura e Estrutura de Pastas

O projeto adota uma arquitetura modular focada em separação de conceitos (Separation of Concerns) e escalabilidade. Abaixo está a descrição detalhada da estrutura de pastas em `apps/web`:

```
apps/web/
├── components/          # Componentes de apresentação reutilizáveis
│   ├── auth/            # Componentes visuais para fluxos de autenticação
│   ├── condominium/     # Componentes visuais para condomínios
│   ├── forms/           # Estruturas de formulários genéricas ou utilitários de input
│   ├── layout/          # Elementos de layout estrutural (sidebar, Navbar, header)
│   ├── requests/        # Componentes de solicitação de manutenção
│   └── ui/              # Componentes de UI de baixo nível (botões, inputs, cards, etc.)
├── features/            # Módulos contendo lógica de negócio e componentes inteligentes
│   ├── auth/            # Regras e hooks de autenticação
│   ├── condominium/     # Fluxo de dados e estados de condomínios
│   ├── requests/        # Fluxo de chamados, filtros e histórico de manutenção
│   └── users/           # Gestão de usuários do condomínio (moradores, síndicos)
├── hooks/               # Custom hooks globais do React (que não pertencem a features específicas)
├── lib/                 # Utilitários e instâncias de clientes (ex: cliente HTTP/api-client.ts)
├── providers/           # Providers de Contexto (ex: AuthProvider, ThemeProvider, ToastProvider)
├── services/            # Serviços de integração direta com o backend (ex: auth.ts para API de login)
├── store/               # Gerenciamento de estado global (ex: Zustand ou React Context)
├── styles/              # Arquivos e configurações CSS globais
├── types/               # Definições de tipos TypeScript exclusivas do frontend
├── src/                 # Fonte da aplicação
│   └── app/             # Diretório de roteamento (Next.js App Router)
│       ├── (auth)/      # Grupo de rotas de autenticação (login, register)
│       ├── condominiums/# Rota de gestão de condomínios
│       ├── dashboard/   # Rota principal do painel do usuário
│       ├── profile/     # Rota de perfil do usuário
│       ├── requests/    # Rota de solicitações de manutenção
│       ├── favicon.ico  # Ícone da aplicação
│       ├── globals.css  # Estilos globais carregados pelo layout principal
│       ├── layout.tsx   # Layout raiz da aplicação
│       └── page.tsx     # Página inicial (landing page)
└── middleware.ts        # Middleware para proteção de rotas e controle de acesso
```

---

## 🔌 Integração no Monorepo

O frontend consome diretamente o pacote de tipos compartilhados na raiz do repositório:
* **`@condo-app/shared-types`** (`packages/shared-types`): Contém todas as interfaces, enums (`UserRole`, `RequestStatus`, etc.) e tipos de entrada/saída (DTOs) que alinham a comunicação entre o frontend e a API.

---

## 🚀 Como Iniciar o Desenvolvimento

A partir da raiz do monorepo, execute os seguintes passos:

### 1. Instalar as dependências globais do workspace
```bash
npm install
```

### 2. Gerar o build do pacote de tipos compartilhados
Antes de rodar o frontend, garanta que os tipos compartilhados estejam construídos:
```bash
npm run -w packages/shared-types build
```

### 3. Rodar o servidor de desenvolvimento do Next.js
Execute o script focado na workspace `web`:
```bash
npm run dev -w web
```

O projeto estará disponível em [http://localhost:3001](http://localhost:3001).

---

## 🛠️ Tecnologias Principais

* **Framework:** Next.js 16 (App Router)
* **Biblioteca UI:** React 19
* **Estilização:** Tailwind CSS v4
* **Linguagem:** TypeScript

