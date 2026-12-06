# Automation Framework — Arquitetura

Pacote `@condo-app/automation-framework` concentra a infraestrutura reutilizável das suítes e2e da API.

## Camadas

- `config/config.loader.ts`: carrega `.env` e `.env.test`, aplica overrides de teste, valida URLs de loopback, resolve `runId`, escopa prefixos por worker (`JEST_WORKER_ID`), `failFast` e diretórios de artefatos.
- `core/logger.ts`: logger Pino em JSONL por run/worker (`run-<runId>-w<workerId>.jsonl`), com redação de cookies, senhas e tokens.
- `core/test-context.ts`: variáveis por caso de teste (`{{ctx.nome}}`), `correlationId` e perfil `tier`/`speed`.
- `core/test-profile.ts`: taxonomia `smoke|regression|extended` e `fast|slow`.
- `core/request-manager.ts`: Singleton com agentes nomeados (`anonymous`, `admin`, `syndic`, `resident`, `worker`) e instrumentação automática de requests Supertest.
- `support/`: pré-condições, registry de cleanup LIFO e asserções compartilhadas (`expectStatus`, `expectBodyMatch` e `SoftAssertions` com evento `assertion` no log).
- `data/`: geradores, datasets JSON/CSV, schemas e validação.
- `adapters/`: ingestão do XML JUnit gerado pelo Newman.
- `core/report-manager.ts` + `cli/`: consolida logs, Jest e Newman em `artifacts/reports`.

## Fluxo de uma suíte

1. `setup-e2e.ts` carrega config e valida ambiente antes de qualquer spec.
2. `setupE2eSuite(name, options)` (em `apps/api/test/framework`) cria app Nest, registra agentes no `RequestManager`, valida seed, opcionalmente instala o fixture e carrega o perfil `tier`/`speed`.
3. Cada `beforeEach` renova o `TestContext`; cada request registra eventos `request`/`response`.
4. `afterEach` executa cleanups registrados; `afterAll` remove dados por prefixo e fecha o app.
5. `npm run report:test` gera `run-<runId>.json`, `run-<runId>.html` e `index.html`.

## Uso

```ts
const suite = setupE2eSuite('Users', {
  fixture: true,
  tier: 'regression',
  speed: 'slow',
});
const admin = () => suite.request.as('admin');
```

O fixture é tipado quando `fixture: true`. Para agentes pontuais, use `suite.newAgent(name)`.
