# Resumo da execução: testes E2E do front (Playwright)

Saída real copiada do terminal. Ambiente: Linux, Node 22, Playwright 1.66.0 (Chromium),
Supabase local com migrations e seed, data 2026-12-13.

## Execução de referência (modo CI)

Comando: `CI=true E2E_EVIDENCE=1 npm run -w @condo-app/e2e-web test:e2e`

```text
Running 31 tests using 2 workers
✓   2 [setup] › tests/auth.setup.ts:14:3 › autentica resident (757ms)
✓   1 [setup] › tests/auth.setup.ts:14:3 › autentica syndic (796ms)
✓   3 [setup] › tests/auth.setup.ts:14:3 › autentica admin (718ms)
✓   4 [setup] › tests/auth.setup.ts:14:3 › autentica painter (727ms)
✓   5 [chromium] › tests/auth.spec.ts:18:3 › Login e sessão › AUTH-02 senha incorreta mostra a mensagem de erro da API @smoke @regression (783ms)
✓   6 [chromium] › tests/auth.spec.ts:6:3 › Login e sessão › AUTH-01 login válido leva ao painel @smoke @regression (794ms)
✓   7 [chromium] › tests/auth.spec.ts:30:3 › Login e sessão › AUTH-03 rota protegida sem sessão redireciona para o login @smoke @regression (406ms)
✓   9 [chromium] › tests/auth.spec.ts:67:3 › Sessão existente › AUTH-04 usuário logado que abre /login vai para o painel @regression (421ms)
✓   8 [chromium] › tests/auth.spec.ts:43:3 › Login e sessão › AUTH-05 logout encerra a sessão e bloqueia o painel @smoke @regression (1.0s)
✓  10 [chromium] › tests/auth.spec.ts:78:3 › Sessão existente › AUTH-06 sessão expirada: 401 sem refresh possível volta ao login @regression (934ms)
✓  11 [chromium] › tests/membership.spec.ts:56:3 › Pedido de entrada em condomínio › MEM-01 morador sem condomínio pede entrada e fica em análise @regression (1.9s)
✓  13 [chromium] › tests/permissions.spec.ts:39:5 › PERM-01 menu do perfil resident › PERM-01 resident vê apenas os itens do seu papel @smoke @regression (300ms)
✓  14 [chromium] › tests/permissions.spec.ts:39:5 › PERM-01 menu do perfil syndic › PERM-01 syndic vê apenas os itens do seu papel @smoke @regression (395ms)
✓  15 [chromium] › tests/permissions.spec.ts:39:5 › PERM-01 menu do perfil admin › PERM-01 admin vê apenas os itens do seu papel @smoke @regression (341ms)
✓  16 [chromium] › tests/permissions.spec.ts:62:3 › Acesso direto por URL › PERM-02 morador que abre /dashboard/admin vê acesso restrito @regression (287ms)
✓  17 [chromium] › tests/profile.spec.ts:20:3 › Perfil do usuário › PROF-01 editar o nome mostra sucesso e persiste após recarregar @regression (634ms)
✘  12 [chromium] › tests/membership.spec.ts:71:3 › Pedido de entrada em condomínio › MEM-02 pedido de entrada continua em análise após recarregar @regression (6.9s)
✓  19 [chromium] › tests/register.spec.ts:21:3 › Cadastro › AUTH-07 senhas diferentes bloqueiam o envio @regression (357ms)
✓  20 [chromium] › tests/register.spec.ts:44:3 › Cadastro › AUTH-08 cadastro válido pede confirmação por e-mail @regression (504ms)
✓  21 [chromium] › tests/request-lifecycle.spec.ts:13:3 › Detalhe da solicitação (morador) › REQ-04 detalhe mostra título, descrição e status @regression (450ms)
✘  18 [chromium] › tests/profile.spec.ts:45:3 › Perfil do usuário › PROF-02 abrir /dashboard/profile direto mostra o nome atual no campo @regression (5.3s)
✓  22 [chromium] › tests/request-lifecycle.spec.ts:27:3 › Detalhe da solicitação (morador) › REQ-08 morador não vê ações de status nem exclusão @regression (396ms)
✓  24 [chromium] › tests/request-lifecycle.spec.ts:71:3 › Máquina de status (síndico) › REQ-06 síndico aprova solicitação aberta @smoke @regression (585ms)
✓  23 [chromium] › tests/request-lifecycle.spec.ts:43:3 › Detalhe da solicitação (morador) › REQ-05 dono edita a própria solicitação e a edição persiste @regression (1.2s)
✓  25 [chromium] › tests/request-lifecycle.spec.ts:88:3 › Máquina de status (síndico) › REQ-07 síndico recusa solicitação aberta @regression (819ms)
✓  26 [chromium] › tests/request-lifecycle.spec.ts:102:3 › Máquina de status (síndico) › REQ-09 síndico exclui solicitação após confirmar no diálogo @regression (1.4s)
✓  27 [chromium] › tests/requests.spec.ts:7:3 › Solicitações do morador › REQ-01 morador cria solicitação e ela persiste após recarregar @smoke @regression (1.4s)
✓  28 [chromium] › tests/requests.spec.ts:42:3 › Solicitações do morador › REQ-02 campos obrigatórios vazios não enviam a solicitação @regression (610ms)
✓  29 [chromium] › tests/requests.spec.ts:69:3 › Solicitações do morador › REQ-03 erro 500 da API aparece no formulário e mantém os dados @regression (618ms)
✓  30 [chromium] › tests/requests.spec.ts:99:3 › Solicitações do morador › REQ-10 busca e filtros de área e status @regression (1.2s)
Limpeza final: 0 solicitação(ões) de E2E-mxmey6oy7h3d-
✓  31 [cleanup] › tests/global.teardown.ts:13:1 › remove solicitações desta execução (53ms)
31 passed (27.2s)
```

JUnit (`e2e/test-results/junit.xml`): `tests=31 failures=0 skipped=0 errors=0 time=27.17s`.

Os dois `✘` são falhas **esperadas** (`test.fail`) dos bugs BUG-01 e BUG-02; o Playwright as
contabiliza como aprovadas. Detalhes em [`../../testes-e2e.md`](../../testes-e2e.md#8-bugs-encontrados).

| Total | Aprovados | Falhas esperadas | Falhas inesperadas | Ignorados | Instáveis | Tempo |
|---|---|---|---|---|---|---|
| 31 | 29 | 2 | 0 | 0 | 0 | 27,2 s |

## Repetição para detectar instabilidade

Comando: `CI=true npm run -w @condo-app/e2e-web test:e2e -- --repeat-each=3 --retries=0`

```text
Running 83 tests using 2 workers
83 passed (58.0s)
```

Cada cenário rodou 3 vezes (o setup roda 1 vez), sem retries: 83 aprovados, 0 instáveis.
As 6 falhas esperadas (2 bugs × 3) aparecem como `✘` no log e são contadas como aprovadas.
