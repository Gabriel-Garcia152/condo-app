# Automation Framework — Arquitetura

O pacote `@condo-app/automation-framework` concentra a infraestrutura reutilizável das suítes e2e da API. Ele cuida de configuração, contexto, requisições instrumentadas, contrato OpenAPI, datasets, logs e relatório; as suítes descrevem apenas o cenário.

Este documento descreve **como o framework funciona**, suas **camadas**, o **fluxo de uma suíte** e como **estendê-lo**. As decisões por trás de cada peça estão nos ADRs [0004](../../../docs/adr/0004-automation-framework-package.md)–[0011](../../../docs/adr/0011-newman-complementary-layer.md).

## Visão geral

```mermaid
flowchart TD
  Spec["Suíte e2e<br/>setupE2eSuite"] --> Config["config<br/>loadAutomationConfig"]
  Spec --> Context["core<br/>TestContext / TestProfile"]
  Spec --> RM["core<br/>RequestManager"]
  RM --> Contract["core<br/>ContractValidator"]
  RM --> Logger["core<br/>Pino JSONL"]
  Spec --> Data["data<br/>DataProvider / generators"]
  Spec --> Support["support<br/>preconditions / cleanup"]
  Logger --> Report["core<br/>ReportManager"]
  Jest["Jest JSON"] --> Report
  Newman["Newman JUnit"] --> Adapter["adapters<br/>newman-reporter"]
  Adapter --> Logger
  Adapter --> Report
  Coverage["coverage-summary.json"] --> Report
  TCL["core<br/>tcl-analyzer"] --> Report
  Report --> Artifacts["artifacts/reports<br/>JSON + HTML"]
```

## Camadas

- `config/config.loader.ts` — carrega `.env` e `.env.test`, aplica overrides de teste, valida URLs de loopback, resolve `runId`, escopa prefixos por worker (`JEST_WORKER_ID`), `failFast` e diretórios de artefatos. Ver [ADR-0010](../../../docs/adr/0010-e2e-environment-isolation.md).
- `core/logger.ts` — logger Pino em JSONL por run/worker (`run-<runId>-w<workerId>.jsonl`), com redação de cookies, senhas e tokens. Ver [ADR-0008](../../../docs/adr/0008-structured-logging-and-report.md).
- `core/test-context.ts` — variáveis por caso de teste (`{{ctx.nome}}`), `correlationId` e perfil `tier`/`speed`.
- `core/test-profile.ts` — taxonomia `smoke|regression|extended` e `fast|slow`. Ver [ADR-0009](../../../docs/adr/0009-test-profiles.md).
- `core/request-manager.ts` — Singleton com agentes nomeados (`anonymous`, `admin`, `syndic`, `resident`, `worker`) e instrumentação automática de requests Supertest. Ver [ADR-0005](../../../docs/adr/0005-request-manager-singleton.md).
- `core/contract-validator.ts` — validação de respostas contra o OpenAPI, com modo `warn`/`enforce`. Ver [ADR-0006](../../../docs/adr/0006-openapi-contract-validation.md).
- `core/report-manager.ts` — consolida logs (incluindo múltiplos workers), Jest, Newman, cobertura e TCL em JSON/HTML.
- `core/tcl-analyzer.ts` — deriva os níveis TCL0–TCL7 a partir das evidências de log e do catálogo de operações dos controllers.
- `support/` — pré-condições, registry de cleanup LIFO e asserções compartilhadas (`expectStatus`, `expectBodyMatch` e `SoftAssertions` com evento `assertion` no log).
- `data/` — geradores (`e2eName`, `e2eEmail`, `e2eCnpj`, `e2ePhone`, `e2eId`), fixtures, datasets JSON/CSV, schemas e `DataProvider`. Ver [ADR-0007](../../../docs/adr/0007-declarative-datasets.md).
- `adapters/newman-reporter.ts` — ingestão do XML JUnit gerado pelo Newman. Ver [ADR-0011](../../../docs/adr/0011-newman-complementary-layer.md).
- `cli/` — `report.ts`, `validate-datasets.ts` e `ingest-newman.ts` empacotam as operações acima para uso por script.

O adaptador específico do app fica em `apps/api/test/framework/index.ts` (`setupE2eSuite`), porque conhece o app Nest, o seed e os helpers de contexto/limpeza da API. Ver [ADR-0004](../../../docs/adr/0004-automation-framework-package.md).

## Fluxo de uma suíte

```mermaid
sequenceDiagram
  participant Spec
  participant Suite as setupE2eSuite
  participant Config as config.loader
  participant RM as RequestManager
  participant App as createE2eApp
  participant DB as Supabase local
  Spec->>Suite: setupE2eSuite('Users', { fixture, tier, speed })
  Suite->>Config: loadAutomationConfig() + assertAutomationEnvironment()
  Suite->>App: createE2eApp() -> app, server, openApiDocument
  Suite->>Suite: findJsonResponsesWithoutSchema(openApiDocument)
  Suite->>RM: configure({ config, logger, context, contract, enforce })
  Suite->>DB: assertSeedData / createE2eFixture
  loop cada caso
    Suite->>Suite: ctx.beginTest(name) (novo correlationId)
    Spec->>RM: as('admin').get(...).expect(200)
    RM-->>Spec: HttpResponse + eventos request/response/assertion/contract
    Suite->>Suite: cleanupRegistry.run() (LIFO)
  end
  Suite->>DB: cleanupE2eData(prefix/emailPrefix)
  Suite->>App: app.close()
```

1. `apps/api/test/setup-e2e.ts` carrega o ambiente e valida as travas antes de qualquer spec.
2. `setupE2eSuite(name, options)` (em `apps/api/test/framework`) cria o app Nest, valida o OpenAPI, registra agentes no `RequestManager`, valida o seed, instala o fixture (quando `fixture: true`) e carrega o perfil `tier`/`speed`.
3. Cada `beforeEach` renova o `TestContext` (novo `correlationId`) e injeta `adminEmail`/`seedPassword`.
4. Cada request registra eventos `request`, `response`, `assertion` e `contract`; em `enforce`, violações falham o teste.
5. `afterEach` executa os cleanups registrados em LIFO; `afterAll` remove dados por prefixo e fecha o app.
6. `npm run report:test` gera `run-<runId>.json`, `run-<runId>.html` e `index.html`.

## RequestManager

O `RequestManager` é um Singleton por processo. `configure()` define `config`, `logger`, `context`, `contract` e `contractMode`; `registerAgent(name, agent)` registra um `supertest.agent`; `as(name)` devolve o agente instrumentado (em cache) e o torna o ator ativo.

A instrumentação é feita com `Proxy`:

- métodos HTTP (`get`, `post`, `put`, `patch`, `delete`) logam `request` e devolvem um `HttpTest` também instrumentado;
- métodos encadeáveis (`query`, `send`, `field`, `attach`, `redirects`, `expect`) acumulam metadados (`queryFields`, `bodyFields`, `requestContentType`) e logam `assertion` quando `expect(status)` é numérico;
- `then` só loga a resposta após a resolução, dispara `ContractValidator.check()` e lança erro em `enforce` quando há operação ausente ou violação.

Para agentes pontuais, use `suite.newAgent(name)`, que cria um novo `supertest.agent` e o registra.

## ContractValidator

Recebe o `openApiDocument` e compila os paths, priorizando rotas literais sobre parametrizadas. Em `check()`:

- resolve a resposta por status exato, `NXX` ou `default`;
- compara o `content-type` real com os esperados (`+json` conta como JSON);
- valida o corpo com um subconjunto de JSON Schema (`$ref`, `allOf`, `oneOf`/`anyOf`, `type`, `enum`, `nullable`, `required`, `properties`, `additionalProperties`, `items`, limites de string/número);
- devolve `operation`, `schemaValidated` e a lista de violações.

`findJsonResponsesWithoutSchema()` impede que o OpenAPI declare `application/json` sem `schema`; `setupE2eSuite` falha o `beforeAll` nesse caso.

## Datasets

`DataProvider` lê datasets JSON ou CSV, valida contra um schema (`required`, `allowedStatuses`, `inputFields`, `id` único) e resolve `{{ctx.chave}}` com valores do `TestContext`. O mesmo provider alimenta as specs e o CLI `dataset:validate`. Formato e exemplos em [GENAI_DATASETS.md](GENAI_DATASETS.md); o uso de IA na geração de casos está registrado em [AI_USAGE.md](AI_USAGE.md).

## Logs, relatório e TCL

- Cada run grava `artifacts/logs/run-<runId>.jsonl`. Eventos e campos estão em [LOGGING_CONVENTIONS.md](LOGGING_CONVENTIONS.md).
- `ReportManager.generate()` lê os JSONL, os JSONs do Jest (`jest-e2e-smoke.json`, `jest-e2e-regression.json`, `jest-e2e.json`), o JUnit do Newman, o `coverage-summary.json` da API e um resumo TCL, e escreve JSON + HTML com resumo, tiers e falhas.
- `analyzeTcl()` monta o catálogo de operações a partir dos `*.controller.ts` (ignorando controllers `@ApiExcludeController`, voltados a endpoints internos como `GET /metrics`), correlaciona com as evidências dos logs e calcula TCL0–TCL7, percentuais e lacunas por operação.

## Isolamento de ambiente

`assertAutomationEnvironment()` exige `E2E_ALLOW_LOCAL_DB=true` e valida que `DATABASE_URL` e `SUPABASE_URL` são loopback (`localhost`, `127.0.0.1`, `::1`), com `SUPABASE_URL` em `http:`. O loader fixa `PORT`, `STORAGE_DRIVER=local`, CORS, `SWAGGER_ENABLED=false` e throttle relaxado, e gera `E2E_PREFIX`/`E2E_EMAIL_PREFIX` a partir do `runId` único. A limpeza é LIFO (`CleanupRegistry`) e por prefixo (`cleanupE2eData`). Ver [ADR-0010](../../../docs/adr/0010-e2e-environment-isolation.md).

## Testes do framework

O pacote tem suíte própria (Jest, `testEnvironment: node`), com **6 suítes / 17 casos**:

| Arquivo | Cobre |
|---------|-------|
| `core/request-manager.spec.ts` | Singleton, troca de agente, encaminhamento de requests |
| `core/contract-validator.spec.ts` | match de rotas, schema, enum/tipo, content-type, `$ref` |
| `core/tcl-analyzer.spec.ts` | cálculo de níveis, evidências e lacunas |
| `core/report-manager.spec.ts` | consolidação de logs/Jest/Newman e cobertura |
| `core/test-profile.spec.ts` | taxonomia e defaults de perfil |
| `data/data-provider.spec.ts` | datasets JSON/CSV, validação e resolução de contexto |

```bash
npm test -w @condo-app/automation-framework   # 6 suítes / 17 casos
npm run -w @condo-app/automation-framework typecheck
npm run -w @condo-app/automation-framework lint
```

## Comandos

```bash
# Build do pacote (necessário antes do e2e)
npm run -w @condo-app/automation-framework build

# Na raiz
npm run test:e2e          # build + Jest/Supertest instrumentado
npm run test:smoke        # datasets + health/auth críticos + Newman "Health"
npm run test:newman       # build + coleção "E2E CRUD (Newman)" + log + cleanup
npm run test:datasets     # valida os datasets JSON/CSV
npm run test:classify     # valida sufixos smoke/regression
npm run report:test       # consolida logs, Jest, Newman, cobertura e TCL
```

## Estendendo

Para adicionar um cenário:

1. Crie a spec usando `setupE2eSuite` e o sufixo de criticidade correto (`.smoke.` ou `.regression.`).
2. Use `suite.request.as('admin')` (ou outro agente) e `suite.ctx.set()` para dados únicos.
3. Registre limpeza com `suite.cleanupRegistry.register('nome', fn)` (executa em LIFO).
4. Se o caso for de validação em massa, adicione-o a um dataset + schema e rode `npm run test:datasets`.
5. Rode o e2e e depois `npm run report:test` para conferir contrato, tiers e TCL.

```ts
const suite = setupE2eSuite('Users', {
  fixture: true,
  tier: 'regression',
  speed: 'slow',
});
const admin = () => suite.request.as('admin');

it('lista usuários', async () => {
  const response = await admin().get('/users').expect(200);
  expect(Array.isArray(response.body)).toBe(true);
});
```

O fixture é tipado quando `fixture: true`. Para agentes pontuais, use `suite.newAgent(name)`.

## Limites (não objetivos)

- Não é um framework de browser/E2E de front (o Jest web roda em `node`, sem jsdom/Playwright/Cypress).
- Não implementa execução de carga; os cenários k6 do projeto ficam em `tests/load/k6/` e são independentes deste pacote. Veja o [guia de testes](../../../docs/TESTING.md).
- O validador de contrato cobre um subconjunto do OpenAPI; recursos novos exigem extensão.
- O Newman é uma camada complementar, não substitui o Jest/Supertest.
