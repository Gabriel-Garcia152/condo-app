> # ⛔ Documento histórico — congelado
>
> **Status:** concluído e arquivado. É o registro do refactor de UI (dark mode zinc/blue, fonte
> Inter/Geist via `next/font`, componentes `shadcn/ui`). **Não descreve o estado atual** e não deve
> ser usado como referência de implementação.
>
> Nota: este arquivo não tem cabeçalho de título `#` — a numeração de seções começa em `## 1.`
> logo abaixo, como estava no original.
>
> **Correções aplicadas em 2026-09-27** (apenas para o texto não ser enganoso):
> 1. O plano cita **`lib/api-client.ts`** para o cliente HTTP. Esse arquivo **não existe** — o
>    cliente é `apps/web/lib/axios.ts` (instâncias `api` e `refreshApi`, `baseURL: "/api"`).
> 2. O plano descreve a troca para **`PasswordService`**/rotas de usuário com senha legadas. Hoje
>    a senha vive só no Supabase Auth e a API não tem rota de troca de senha.
> 3. Referências a rotas no plural (`/requests/...`) devem ser lidas como `/request/...` (singular).
> 4. Nenhuma das features apontadas como futuras neste plano foi implementada até 2026-09-27. Para o
>    estado atual da UI, ver [`../../apps/web/README.md`](../../apps/web/README.md) e
>    [`../reference/ARCHITECTURE.md`](../reference/ARCHITECTURE.md).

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

# FEEDBACK


### **1. Estrutura Base & Layout (`(dashboard)/layout.tsx`)**

* **Desktop:**
* Manter a **Sidebar Lateral** fixa à esquerda.


* Ajustar a área principal de conteúdo com `max-w-7xl` para evitar que os elementos fiquem demasiado afunilados em monitores grandes.




* **Mobile:**
* O menu gaveta (drawer) que surge ao clicar no ícone do hambúrguer deve cobrir cerca de 80% do ecrã.


* Adicionar um **overlay transparente com desfoque** (`bg-black/60 backdrop-blur-sm`) na área restante.


* Permitir fechar o menu ao clicar fora do container ou no botão `X`.





---

### **2. Tela: Solicitações (`/solicitacoes`)**

* **Desktop:**
* Dispor os seletores em linha horizontal (`grid grid-cols-3` ou `flex flex-row gap-3`) logo abaixo do campo de pesquisa.


* Manter o comportamento **Sticky Dinâmico** (a barra recolhe ao rolar para baixo e reaparece suavemente ao rolar para cima).


* **Mobile:**
* Ocultar os 3 dropdowns empilhados para não gastar espaço vertical.


* Manter visível apenas o campo de busca e um botão compacto **"Filtros ⚙️"**.
* Ao clicar em "Filtros", abrir uma gaveta inferior (**Bottom Sheet**) contendo os seletores de Categoria, Status e Autor.





---

### **3. Tela: Moradores (`/moradores`)**

* **Desktop:**
* Expandir a largura útil da tabela.


* Garantir bom contraste nos botões de ação (como "Revogar Acesso").




* **Mobile:**
* Substituir a tabela por um layout responsivo:
* Ocultar colunas menos críticas (`Perfil`, `Solicitado em`) via classes do Tailwind (`hidden md:table-cell`).


* **Ou (Melhor opção UX):** Converter a visualização numa lista de **Cards Individuais** empilhados em ecrãs `< 768px`, contendo Nome, E-mail, Avatar e o botão de ação.







---

### **4. Tela: Meu Perfil (`/perfil`)**

* **Desktop & Mobile:**
* Corrigir o botão **"Salvar alterações"**: alterar a cor do tom escuro apagado para o azul vibrante/elétrico utilizado no botão "+ Nova Solicitação".


* Permitir que os cartões de "Foto" e "Informações" aproveitem melhor a largura útil do ecrã.





---

## 🛠️ Exemplo do Código Responsivo (Tailwind CSS)

### Componente de Tabela Responsiva de Moradores (`/moradores/page.tsx`)

```tsx
// Exemplo de como alternar entre Tabela (Desktop) e Cards (Mobile)
export default function MoradoresPage() {
  return (
    <div className="w-full max-w-7xl mx-auto p-4 md:p-8">
      <h1 className="text-2xl font-bold mb-6">Moradores</h1>

      {/* --- VISUALIZAÇÃO DESKTOP (Tabela) --- */}
      <div className="hidden md:block overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-800/50 text-zinc-400 border-b border-zinc-800">
            <tr>
              <th className="p-4">Morador</th>
              <th className="p-4">Perfil</th>
              <th className="p-4">Status</th>
              <th className="p-4">Solicitado em</th>
              <th className="p-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {/* Linhas da tabela */}
          </tbody>
        </table>
      </div>

      {/* --- VISUALIZAÇÃO MOBILE (Cards) --- */}
      <div className="md:hidden flex flex-col gap-3">
        {/* Card do Morador */}
        <div className="p-4 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center font-bold">
              T-
            </div>
            <div>
              <p className="font-semibold text-zinc-100">Teste - Síndico</p>
              <p className="text-xs text-zinc-400">81001inmidletheforce@gmail.com</p>
            </div>
          </div>
          
          <div className="flex items-center justify-between pt-2 border-t border-zinc-800/60 text-xs">
            <span className="bg-emerald-500/10 text-emerald-400 px-2 py-1 rounded-full font-medium">
              Aprovado
            </span>
            <button className="border border-zinc-700 px-3 py-1.5 rounded-lg text-zinc-300">
              Revogar acesso
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

```
