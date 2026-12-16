# Testes E2E do front (Playwright)

Testes ponta a ponta da interface web (`apps/web`) com **Playwright**, rodando
contra a API e o Supabase locais de verdade. Ficam no workspace
[`e2e/`](../e2e) (`@condo-app/e2e-web`).

## 1. Objetivo

Garantir, do ponto de vista do usuário no navegador, que os fluxos críticos do
Condo Garcia funcionam integrados (front → proxy `/api` do Next → API NestJS →
Supabase/Postgres): autenticação, rota protegida, criação e ciclo de vida de
solicitações, permissões por perfil, pedido de entrada em condomínio e perfil.

## 2. Escopo

**Dentro do escopo**

- Login, logout, senha incorreta, rota protegida, sessão expirada (401 → refresh
  falha → login), usuário logado em `/login`.
- Cadastro: validação de senha e cadastro com pedido de confirmação por e-mail.
- Solicitações: criação com persistência após recarregar, validação de campos
  obrigatórios, erro 500 da API (mock), filtros/busca, detalhe, edição pelo
  dono, aprovação/recusa pelo síndico, exclusão com confirmação.
- Permissões: menu por perfil (morador, síndico, admin), acesso direto a
  `/dashboard/admin`, ações de status ocultas para o morador.
- Pedido de entrada em condomínio (morador sem vínculo) e edição de perfil.

**Fora do escopo** (e por quê)

| Item | Motivo |
|---|---|
| Fluxo do prestador (orçamento, avaliação, bloqueios) | Fluxo longo com vários atores; coberto pelos E2E da API (`apps/api/test`). Candidato a próxima etapa. |
| Confirmação de e-mail e redefinição de senha | Dependem de ler a caixa de e-mail (Mailpit/Inbucket); o teste para na tela "Verifique seu e-mail". |
| Upload de anexos e avatar | Depende de storage (MinIO/local) e arquivos; coberto nos E2E da API. |
| Firefox/WebKit e mobile | Custo de execução; Chromium cobre o objetivo da disciplina. |
| Testes de carga | Parte de outro integrante (k6, ver `docs/operations/LOAD_TESTING.md`). |
| `RequestManager` | É o Singleton do framework de testes da API (`packages/automation-framework`), não existe no front. O equivalente na interface é o interceptor do axios (`apps/web/lib/axios.ts`), coberto pelo AUTH-06. |

## 3. Arquitetura dos testes

```mermaid
flowchart LR
  subgraph PW["Playwright (e2e/)"]
    S["setup<br/>auth.setup.ts"] -->|storageState<br/>e2e/.auth/*.json| T["chromium<br/>tests/*.spec.ts"]
    T --> C["cleanup<br/>global.teardown.ts"]
    T -. usa .-> PO["pages/<br/>Page Objects"]
    T -. usa .-> FX["fixtures/<br/>test.ts (testData), env.ts, users.ts"]
  end
  T -->|navegador| WEB["Next.js :3101<br/>(build de produção)"]
  FX -->|APIRequestContext<br/>dados de teste e limpeza| WEB
  WEB -->|rewrite /api/*| API["NestJS :3100"]
  API --> SB[("Supabase local<br/>Postgres + GoTrue")]
```

| Peça | O que faz |
|---|---|
| `playwright.config.ts` | Projetos `setup` → `chromium` → `cleanup`; `webServer` sobe API (3100) e web (3101) com variáveis no objeto `env` (funciona em Windows e Linux); `retries` só no CI; trace e vídeo retidos em falha, screenshot em falha; relatórios HTML e JUnit. |
| `tests/auth.setup.ts` | Faz login **pela interface** uma vez por perfil (morador, síndico, admin, pintor) e salva os cookies em `e2e/.auth/` (ignorado pelo git). |
| `fixtures/test.ts` | Estende o `test` com os Page Objects e o fixture `testData`: cria dados pela própria API do app (atrás do proxy `/api`), registra o que criou e apaga no teardown do teste, como admin. |
| `tests/global.teardown.ts` | Rede de segurança: apaga solicitações com o prefixo desta execução (`E2E-<runId>-`) que um teste que falhou não tenha limpado. |
| `pages/` | Page Objects enxutos: só localizadores (por papel, rótulo e texto) e ações de alto nível. |

**Decisões**

- **Seletores acessíveis** (`getByRole`, `getByLabel`, `getByText`,
  `getByPlaceholder` para a busca). Nenhum `data-testid` foi necessário e o
  código da aplicação **não foi alterado**.
- **Asserções web-first** (`await expect(...)`); `waitForTimeout`, `test.only` e
  `test.skip` são proibidos pelo ESLint (`eslint-plugin-playwright`).
- **Isolamento**: cada teste cria os próprios dados com prefixo único
  (`E2E-<runId>-…`, `e2e-<runId>-…@example.com`, o mesmo padrão dos E2E da API,
  então `npm run test:e2e:cleanup` também remove sobras). O teste de logout faz
  o próprio login, porque o logout revoga a sessão no GoTrue. O teste de perfil
  usa o usuário `pintor@`, que nenhum outro teste verifica.
- **Mock de rede só no REQ-03** (erro 500), com o mesmo corpo do
  `AllExceptionsFilter` da API. Todo o resto usa o back-end real.
- **Workspace próprio** em vez de `apps/web/e2e`: o Jest do web pega qualquer
  `*.spec.ts` e o lint do Next confunde o `use()` das fixtures com hook do React.
  Assim a configuração dos colegas fica intacta.

## 4. Pré-requisitos e execução

Pré-requisitos: Node.js 22, Docker (para o Supabase CLI) e as dependências
instaladas na raiz (`npm install`).

### Linux / macOS

```bash
npm install
npm run -w @condo-app/shared-types build

# Supabase local + banco com migrations e seed (igual aos E2E da API)
npx supabase start
npm run -w @condo-app/api prisma:generate
npm run -w @condo-app/api prisma:migrate
npm run -w @condo-app/api prisma:seed   # com DATABASE_URL, SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente (passo 9 do README)

# Navegador do Playwright (uma vez)
npx -w @condo-app/e2e-web playwright install chromium

# Variáveis dos testes
cp e2e/.env.example e2e/.env            # preencha E2E_PASSWORD (senha do seed)

npm run test:e2e:web                    # suíte completa (sobe API :3100 e web :3101)
npm run test:e2e:web:smoke              # só @smoke
npm run test:e2e:web:ui                 # UI mode
npm run test:e2e:web:report             # abre o último relatório HTML
```

### Windows (PowerShell)

Os mesmos comandos; muda só a cópia do arquivo:

```powershell
Copy-Item e2e\.env.example e2e\.env
npm run test:e2e:web
```

A configuração foi escrita para funcionar nos dois sistemas (variáveis no
`playwright.config.ts`, e não inline nos scripts; caminhos com `path.resolve`;
comandos com `&&`). **A execução registrada neste documento foi feita só em
Linux.**

### Argumentos extras

O script da raiz encadeia dois `npm run`, então argumentos do Playwright devem
ir direto ao workspace:

```bash
npm run -w @condo-app/e2e-web test:e2e -- --grep REQ-06
npm run -w @condo-app/e2e-web test:e2e -- --repeat-each=3 --retries=0
```

### Servidores já em execução

Fora do CI, se as portas 3100/3101 já estiverem ocupadas por API e web, o
Playwright as reaproveita (`reuseExistingServer`). A API precisa estar com o
throttle relaxado (veja `THROTTLE_*` no `playwright.config.ts`). Para testar
outra URL local, defina `E2E_BASE_URL`.

### No CI (GitHub Actions)

Job `e2e-web` em [`.github/workflows/ci.yml`](../.github/workflows/ci.yml),
que roda em todo push e PR para `main`/`develop` (o workflow não usa filtro de
caminhos, então o job também não usa):

1. `actions/checkout` + setup do projeto (Node 22, `npm ci`, shared-types).
2. Supabase CLI 2.117.0 → `supabase start` → migrations → seed (igual ao job `test`).
3. `playwright install --with-deps chromium` (versão do `@playwright/test`
   travada em `1.66.0` no `package-lock`).
4. `npm run test:e2e:web` com `CI=true`: `retries: 2`, 2 workers,
   `forbidOnly`, servidores sempre novos.
5. Artefatos com `if: always()`: `playwright-report` (HTML) e
   `playwright-results` (JUnit, traces, vídeos e screenshots das falhas), por 14 dias.

O job `build` passou a depender de `e2e-web`, como já dependia de `test`.

**Por que não a imagem `mcr.microsoft.com/playwright`?** O Supabase CLI sobe
Postgres e GoTrue com Docker, e um *container job* do GitHub Actions não tem
Docker do runner disponível de forma simples. Por isso o job roda em
`ubuntu-latest` e instala o Chromium com `--with-deps` na mesma versão do pacote,
que é o que a imagem oficial entregaria.

**Segredo necessário:** `E2E_PASSWORD` em *Settings → Secrets and variables →
Actions* do repositório (senha dos usuários do seed).

## 5. Variáveis de ambiente

Arquivo `e2e/.env` (ignorado pelo git); modelo em [`e2e/.env.example`](../e2e/.env.example).

| Variável | Obrigatória | Padrão | Uso |
|---|---|---|---|
| `E2E_PASSWORD` | sim | — | Senha dos usuários do seed (`apps/api/prisma/seed.ts`). No CI vem do secret. |
| `E2E_API_PORT` | não | `3100` | Porta da API subida pelo Playwright. |
| `E2E_WEB_PORT` | não | `3101` | Porta do front subido pelo Playwright. |
| `E2E_BASE_URL` | não | — | Se definida, não sobe servidores e testa essa URL. |
| `E2E_RUN_ID` | não | gerado | Identificador da execução (prefixo dos dados). |
| `E2E_EVIDENCE` | não | — | `1` tira screenshot de todos os testes (usado para gerar as evidências). |

A API usa as variáveis de `apps/api/.env` (local) ou do ambiente (CI:
`DATABASE_URL`, `SUPABASE_*`); o `playwright.config.ts` sobrescreve porta,
CORS, storage local e throttle.

## 6. Matriz de rastreabilidade

Requisitos de [`reference/REQUISITOS.md`](reference/REQUISITOS.md) e do
[fluxo de autenticação do README](../README.md#fluxo-de-autenticação).

| ID | Requisito / regra | Caso de teste | Arquivo | Tipo | Prior. | Tag | Resultado |
|---|---|---|---|---|---|---|---|
| AUTH-01 | Login | Login válido leva ao painel | `auth.spec.ts` | feliz | P1 | smoke | ✅ |
| AUTH-02 | Login | Senha incorreta mostra erro da API | `auth.spec.ts` | erro | P1 | smoke | ✅ |
| AUTH-03 | Rota protegida (middleware) | `/dashboard/requests` sem sessão → `/login?redirect=` | `auth.spec.ts` | permissão | P1 | smoke | ✅ |
| AUTH-04 | Rota protegida | Logado em `/login` → painel | `auth.spec.ts` | permissão | P2 | regression | ✅ |
| AUTH-05 | Logout | Sair → `/login` e painel bloqueado | `auth.spec.ts` | feliz | P1 | smoke | ✅ |
| AUTH-06 | Refresh em 401 (axios) | Sessão expirada → refresh 401 → `/login` | `auth.spec.ts` | erro | P2 | regression | ✅ |
| AUTH-07 | Cadastro | Senhas diferentes não enviam | `register.spec.ts` | validação | P2 | regression | ✅ |
| AUTH-08 | Cadastro com confirmação de e-mail | Cadastro válido → "Verifique seu e-mail" | `register.spec.ts` | feliz | P2 | regression | ✅ |
| MEM-01 | Morador entra em condomínio e aguarda aprovação | Pedido de entrada → "Entrada em análise" | `membership.spec.ts` | feliz/permissão | P1 | regression | ✅ |
| MEM-02 | Idem (persistência) | Pedido continua em análise após recarregar | `membership.spec.ts` | persistência | P2 | regression | ❌ BUG-02 (`test.fail`) |
| REQ-01 | Registrar solicitação | Criar e ver na lista após recarregar | `requests.spec.ts` | feliz | P1 | smoke | ✅ |
| REQ-02 | Registrar solicitação | Campos obrigatórios vazios não enviam | `requests.spec.ts` | validação | P2 | regression | ✅ |
| REQ-03 | Tratamento de erros da API | 500 (mock) mostra mensagem e mantém dados | `requests.spec.ts` | erro | P3 | regression | ✅ |
| REQ-04 | Acompanhar solicitações | Detalhe com título, descrição e status | `request-lifecycle.spec.ts` | feliz | P1 | regression | ✅ |
| REQ-05 | Edição pelo dono | Editar título e persistir | `request-lifecycle.spec.ts` | feliz | P2 | regression | ✅ |
| REQ-06 | Máquina de status (síndico) | Aprovar: Aberto → Pendente + histórico | `request-lifecycle.spec.ts` | feliz | P1 | smoke | ✅ |
| REQ-07 | Máquina de status (síndico) | Recusar: Aberto → Cancelada | `request-lifecycle.spec.ts` | feliz | P2 | regression | ✅ |
| REQ-08 | Transições por papel | Morador não vê ações de status/exclusão | `request-lifecycle.spec.ts` | permissão | P1 | regression | ✅ |
| REQ-09 | Exclusão com confirmação | Síndico exclui via diálogo | `request-lifecycle.spec.ts` | feliz | P2 | regression | ✅ |
| REQ-10 | Filtrar por área (e status) | Busca + filtros de área e status | `requests.spec.ts` | feliz | P2 | regression | ✅ |
| PERM-01 | Funcionalidades por papel | Menu de morador, síndico e admin (3 testes) | `permissions.spec.ts` | permissão | P1 | smoke | ✅ |
| PERM-02 | Área administrativa só para admin | Morador em `/dashboard/admin` → "Acesso restrito" | `permissions.spec.ts` | permissão | P2 | regression | ✅ |
| PROF-01 | Perfil (nome) | Editar nome, sucesso e persistência | `profile.spec.ts` | feliz | P2 | regression | ✅ |
| PROF-02 | Perfil (nome) | Abrir o perfil pela URL mostra o nome | `profile.spec.ts` | persistência | P2 | regression | ❌ BUG-01 (`test.fail`) |

Total: **26 testes** de cenário (PERM-01 conta 3) + 4 de setup + 1 de limpeza.

## 7. Resultados

Execução de referência em **2026-12-13**, Linux, Chromium (Playwright 1.66.0),
modo CI (`CI=true`, servidores novos, build de produção do web), banco local
com seed. Resumo completo em
[`evidencias/e2e/resumo-execucao.md`](evidencias/e2e/resumo-execucao.md).

| Métrica | Valor |
|---|---|
| Total executado | 31 (26 cenários + 4 setup + 1 limpeza) |
| Aprovados | 29 |
| Falhas esperadas (`test.fail`, bugs documentados) | 2 (MEM-02, PROF-02) |
| Falhas inesperadas | 0 |
| Ignorados | 0 |
| Instáveis | 0 |
| Tempo | 27,2 s (2 workers) |

O Playwright conta a falha esperada como "passed"; o JUnit registra
`tests=31 failures=0 skipped=0`.

**Estabilidade:** `--repeat-each=3 --retries=0` em modo CI: **83 aprovados**
(cada cenário 3×, setup 1×), 0 instáveis, 58 s. Na primeira execução em modo CI
o AUTH-06 ficou instável (passou só no retry): o teste apagava os cookies antes
de a tela terminar as chamadas iniciais. Corrigido esperando a tela carregar
(asserção web-first, sem espera fixa); depois disso passou 25/25 isolado e 3/3
na suíte, sem retry.

**Testes existentes:** inalterados (API 568, web 141, framework 18; lint e
typecheck do monorepo OK).

## 8. Bugs encontrados

### BUG-01: campo "Nome" vazio ao abrir o perfil pela URL

- **Teste:** PROF-02 (`profile.spec.ts`), marcado com `test.fail`.
- **Passos:** 1) logar com qualquer usuário; 2) abrir
  `http://localhost:3101/dashboard/profile` direto na barra de endereço (ou
  recarregar a página do perfil).
- **Esperado:** o campo "Nome" mostra o nome atual.
- **Obtido:** o campo fica vazio ("Seu nome") e "Salvar alterações" fica
  desabilitado. Pelo menu lateral funciona.
- **Causa provável:** `apps/web/src/app/dashboard/profile/page.tsx` inicializa
  `useState(user?.name ?? "")` no primeiro render, quando o usuário ainda não
  carregou; o estado não é atualizado depois.
- **Evidência:** [`evidencias/e2e/bug-01-nome-vazio-perfil.png`](evidencias/e2e/bug-01-nome-vazio-perfil.png)

### BUG-02: pedido de entrada em condomínio "some" ao recarregar

- **Teste:** MEM-02 (`membership.spec.ts`), marcado com `test.fail`.
- **Passos:** 1) logar com um morador sem condomínio; 2) buscar "Villa Verde",
  selecionar e clicar em "Solicitar entrada" (aparece "Entrada em análise");
  3) recarregar a página (ou esperar o polling de 30 s do painel).
- **Esperado:** continuar em "Entrada em análise".
- **Obtido:** volta o formulário "Bem-vindo ao Condo Garcia", como se o pedido
  não existisse, e o morador pode pedir de novo.
- **Causa (confirmada pela API):** `POST /condominium/:id/join` responde
  `{"status":"PENDING"}`, mas `GET /users/me` continua com
  `membershipStatus: null` e `memberships: []`; o painel só sabe do pedido
  enquanto o estado está em memória.
- **Evidência:** [`evidencias/e2e/bug-02-pedido-some-apos-recarregar.png`](evidencias/e2e/bug-02-pedido-some-apos-recarregar.png)

Ao corrigir um bug, remova o `test.fail(...)` do teste correspondente: se o
teste passar com o `test.fail`, o Playwright acusa erro (falha esperada que não
aconteceu).

**Observação não coberta por teste:** em `profile/page.tsx` o mapa
`ROLE_LABELS` usa a chave `ADMIN`, mas o papel é `PLATFORM_ADMIN`; o campo
"Perfil" do admin deve aparecer sem tradução. Visto só na leitura do código.

## 9. Limitações

- Depende do Supabase local com seed: os testes usam os usuários do seed
  (`morador@`, `sindico@`, `admin@`, `pintor@`).
- O GoTrue local limita logins por IP (`sign_in_sign_ups = 30` a cada 5 min em
  `supabase/config.toml`). Uma execução faz cerca de 10 logins e cadastros; repetir muitas
  vezes em sequência pode esbarrar nesse limite.
- `next start` avisa que não é o servidor do `output: standalone`; funciona
  para os testes. O build de produção é refeito a cada execução sem servidor
  reaproveitado (≈30–60 s).
- Executado e medido só em Linux; Windows não foi testado na prática.
- Só Chromium e viewport desktop.
- O usuário `pendente@` do seed não é usado: em bancos locais usados em testes
  manuais ele pode estar aprovado, e a API não permite voltar para PENDING. O
  MEM-01/02 cria o próprio usuário sem vínculo.

## 10. Como depurar

```bash
npm run test:e2e:web:ui                                        # UI mode (passo a passo, DOM, rede)
npm run -w @condo-app/e2e-web test:e2e -- --headed --grep REQ-06
npm run -w @condo-app/e2e-web test:e2e -- --debug --grep AUTH-05   # Playwright Inspector
npx -w @condo-app/e2e-web playwright show-trace test-results/<pasta-do-teste>/trace.zip
npm run test:e2e:web:report                                    # relatório HTML com trace/vídeo das falhas
```

No CI, baixe os artefatos `playwright-report` e `playwright-results` do job
`e2e-web` e abra o `trace.zip` com `playwright show-trace` (ou em
`trace.playwright.dev`).

## 11. Evidências

Em [`evidencias/e2e/`](evidencias/e2e/), geradas pela execução de referência com
`E2E_EVIDENCE=1` (estado final de cada teste):

| Arquivo | Teste |
|---|---|
| `01-login-painel-morador.png` | AUTH-01 |
| `02-login-senha-incorreta.png` | AUTH-02 |
| `03-solicitacao-criada-lista.png` | REQ-01 (recortada para mostrar só o card criado; o banco local tinha solicitações de testes manuais) |
| `04-sindico-aprova-solicitacao.png` | REQ-06 |
| `05-erro-500-api-formulario.png` | REQ-03 |
| `06-acesso-restrito-admin.png` | PERM-02 |
| `07-entrada-em-analise.png` | MEM-01 |
| `bug-01-nome-vazio-perfil.png` | PROF-02 / BUG-01 |
| `bug-02-pedido-some-apos-recarregar.png` | MEM-02 / BUG-02 |
| `resumo-execucao.md` | Saída da execução de referência e da repetição |

Relatórios HTML, traces e vídeos não são versionados: ficam como artefatos do CI.

**Evidência do pipeline:** _[PENDENTE: captura da execução do job `e2e-web` no
GitHub Actions após o push, com link do run e dos artefatos]_

## 12. Uso de IA

**Ferramenta:** Claude Code (modelo Claude Opus 5.5), no terminal, com acesso ao
repositório local.

**Prompt:** o prompt completo está em
[`evidencias/e2e/prompt-ia.md`](evidencias/e2e/prompt-ia.md). Ele pedia análise →
plano com aprovação → implementação incremental → pipeline → documentação, com
as regras de escopo, seletores, dados e segredos. Mensagens seguintes:
aprovação do plano e decisões sobre base da branch e CI.

**Como foi conduzido**

1. **Análise (sem alterar arquivos):** leitura de README, docs, ADRs, CI,
   seed, middleware, axios e telas; execução da suíte existente como linha de
   base. A IA apontou divergências do checklist do grupo (pipeline no GitHub
   Actions e não no GitLab; itens do framework só na branch
   `feature/automation-framework`).
2. **Plano:** matriz requisito → teste com prioridades, estratégia de dados e de
   CI, aprovada antes da implementação.
3. **Implementação:** um fluxo completo primeiro (REQ-01), depois os demais;
   cada etapa executada de verdade contra o app.

**O que foi gerado pela IA:** configuração do Playwright, Page Objects,
fixtures, testes, job de CI, esta documentação e a seleção das evidências.

**Correções feitas durante a execução (com base no resultado real):**

- Endpoint de solicitações é `/request` (singular), não `/requests`: achado
  pelo trace do primeiro teste que falhou.
- `pendente@` do seed estava aprovado no banco local: o teste passou a criar o
  próprio usuário sem vínculo, e isso revelou o BUG-02.
- AUTH-06 instável no modo CI: corrigida a corrida, não mascarada com retry.
- Argumentos `--repeat-each` não chegavam ao Playwright pelo script da raiz:
  documentado o comando no workspace.
- Screenshot da lista recortada para não expor dados de testes manuais.

**Revisão do aluno:** _[PREENCHER: o que você revisou, mudou ou decidiu de forma
diferente da sugestão da IA]_
