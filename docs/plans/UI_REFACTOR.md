## 1. Identidade Visual & Design System (Moderno Tech)

### Paleta de Cores (Tailwind CSS)

A ideia é sair do fundo 100% preto total sem contraste e adotar uma escala neutra refinada em *Dark Mode*, mantendo suporte natural para um tema claro no futuro se desejar.

* **Background Principal:** `#09090B` (`zinc-950`)
* **Background dos Cards/Sidebar:** `#18181B` (`zinc-900`)
* **Bordas / Divisores:** `#27272A` (`zinc-800`)
* **Texto Primário:** `#FAFAFA` (`zinc-50`)
* **Texto Secundário / Muted:** `#A1A1AA` (`zinc-400`)
* **Cor de Destaque (Accent):** `#2563EB` / `#3B82F6` (`blue-600` / `blue-500`)
* **Status:**
* Aberto/Pendente: `#F59E0B` (`amber-500`)
* Em Andamento/Aprovado: `#3B82F6` (`blue-500`)
* Concluído: `#10B981` (`emerald-500`)
* Recusado/Erro: `#EF4444` (`red-500`)



### Tipografia

Substituir a fonte *monospace* atual por uma fonte Sans-Serif moderna e bem legível do `next/font`.

* **Fonte Recomendada:** **Inter** ou **Geist**

```tsx
// app/layout.tsx
import { Inter } from 'next/font/google';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans' });

```

---

## 2. Nova Arquitetura de Layout no Next.js (App Router)

Aproveitaremos a estrutura de pastas do **App Router** (`app/`) para criar um layout com **Sidebar fixa** que envolve a área logada do sistema.

### Estrutura de Pastas Sugerida

```text
app/
├── (auth)/
│   ├── login/page.tsx
│   └── cadastro/page.tsx
├── (dashboard)/
│   ├── layout.tsx             <-- Layout com Sidebar + Header responsivo
│   ├── solicitacoes/
│   │   ├── page.tsx           <-- Lista de Solicitações (Início)
│   │   └── [id]/page.tsx      <-- Detalhes da Solicitação
│   ├── moradores/page.tsx     <-- Exclusivo Síndico
│   └── perfil/page.tsx        <-- Dados da Conta
├── components/
│   ├── ui/                    <-- Botões, Selects, Badges, Cards
│   ├── navigation/
│   │   └── sidebar.tsx        <-- Sidebar de Navegação Lateral
│   └── solicitacoes/
│       ├── sticky-filters.tsx <-- Filtros dinâmicos (Hide/Show on scroll)
│       └── request-card.tsx   <-- Card de solicitação

```

---

## 3. Redesenho e Conteúdo de Cada Tela

### A. Layout Base (`(dashboard)/layout.tsx`)

* **Sidebar Esquerda (Fixa):**
* Topo: Logo `CondoApp` com ícone moderno.
* Meio: Lista de links com ícones (Lucide Icons):
* `Solicitações` (Ícone de Clipboard/Ticket)
* `Moradores` (Ícone de Users — *renderizado apenas se o role for Síndico*)
* `Meu Perfil` (Ícone de User)


* Rodapé da Sidebar: Foto/Nome do usuário logado + botão de `Sair`.


* **Área Principal (Direita):**
* Ocupa todo o espaço restante do ecrã (`flex-1`), removendo o fundo preto gigante sem uso.



---

### B. Tela: Solicitações (`(dashboard)/solicitacoes/page.tsx`)

1. **Header Fixo / Sticky Dinâmico:**
* Título principal ("Solicitações") + Botão azul elevado **"+ Nova Solicitação"**.
* **Barra de Filtros (Dropdowns):**
* Dropdown 1: **Área / Categoria** (Todas, Hidráulica, Elétrica, Obras, etc.)
* Dropdown 2: **Status** (Todos, Aberto, Em Andamento, Concluído)
* Dropdown 3 (só Síndico): **Autor** (Todas as solicitações vs. Apenas Minhas)
* Input de busca rápida por texto com ícone de lupa.


* *Comportamento:* Esconde suavemente ao rolar para baixo e reaparece ao rolar levemente para cima.


2. **Lista / Grid de Solicitações:**
* Lista em formato de cards limpos com borda fina (`zinc-800`) e hover suave.
* Cada card exibe:
* Categoria com ícone (ex: 💧 Hidráulica).
* Título em negrito e resumo da descrição.
* Autor (Morador/Bloco) e Data de envio.
* *Badge* de Status colorido no canto superior direito.





---

### C. Tela: Detalhe da Solicitação (`(dashboard)/solicitacoes/[id]/page.tsx`)

1. **Cabeçalho de Navegação:**
* Botão `< Voltar para Solicitações` compacto no topo.


2. **Card Principal do Chamado:**
* Título destacado (`text-2xl font-bold`).
* Metadados em linha: Autor, Bloco, Categoria, Data de Abertura e Badge de Status.
* Bloco de descrição formatado em texto limpo (sem fonte mono).


3. **Barra de Ações (Apenas Síndico / Gestor):**
* Agrupada com hierarquia clara:
* **Botão Primário (Azul):** "Aprovar" / "Avançar Status"
* **Botão Secundário (Outline):** "Concluir Solicitação"
* **Botão Destrutivo (Texto/Outline Vermelho):** "Recusar"




4. **Seções Secundárias (Em Abas ou Blocos Separados):**
* **Linha do Tempo / Histórico:** Indicador visual de passos (*Aberto -> Em Análise -> Concluído*).
* **Galeria de Anexos:** Grade de miniaturas das imagens com opção de upload.



---

### D. Tela: Moradores (`(dashboard)/moradores/page.tsx`) — *Síndico*

* **Topo:** Filtros por abas/dropdowns: "Pendentes", "Aprovados", "Recusados".
* **Conteúdo:** Tabela moderna (`TableComponent`) contendo:
* Avatar / Nome do Morador
* Unidade/Apartamento
* E-mail e Data de cadastro
* Ações rápidas: Botões `Aprovar` / `Revogar Acesso`.



---

### E. Tela: Meu Perfil (`(dashboard)/perfil/page.tsx`)

* Layout em duas colunas/cards limpos:
1. **Avatar & Foto:** Upload simples de imagem circular com preview.
2. **Informações Pessoais:** Formulário com labels claras e inputs estilizados (`zinc-800` com foco em azul).
3. Botão "Salvar Alterações" destacado com bom contraste.



---

## 4. Próximos Passos Recomendados

Para começarmos a codificar:

1. **Instalar componentes UI recomendados:** Recomendo utilizar bibliotecas headless como **shadcn/ui** ou **Tailwind UI** + **Lucide-react** (para ícones), que aceleram muito o desenvolvimento e já vêm prontas no padrão *Moderno Tech*.
2. **Criar a Sidebar de Navegação:** Desenvolver a estrutura base no Next.js para você já ver a transição entre telas funcionando.
