# Convenções de log

Cada execução grava um arquivo **JSONL** (uma linha JSON por evento) em `artifacts/logs/run-<runId>.jsonl`, com `append: true`. O diretório base é `artifacts/` (sobrescrevível por `ARTIFACT_DIR`) e o nível vem de `LOG_LEVEL` (default `info`). Os logs são a fonte de evidência do relatório unificado e do cálculo de TCL (ver [ARCHITECTURE.md](ARCHITECTURE.md) e [ADR-0008](../../../docs/adr/0008-structured-logging-and-report.md)).

## Campos base

`createExecutionLogger()` injeta estes campos em todas as linhas:

| Campo | Descrição |
|-------|-----------|
| `runId` | Identificador único da execução (`E2E_RUN_ID`) |
| `suite` | Nome da suíte (`Health`, `Auth`, `Request flow`, `newman`, etc.) |
| `testCase` | Nome do caso atual, ou `setup`/`teardown` |
| `correlationId` | UUID renovado a cada caso de teste (`beginTest`); no setup usa o `runId` |
| `tier` | Criticidade: `smoke`, `regression` ou `extended` (quando o perfil é informado) |
| `speed` | Faixa de tempo: `fast` ou `slow` (quando o perfil é informado) |
| `event` | Tipo do evento (ver abaixo) |
| `time` | Timestamp ISO-8601 (Pino) |
| `msg` | Texto do evento (igual ao `event` em `logEvent`) |

## Eventos

| Evento | Quando ocorre | Campos específicos |
|--------|---------------|--------------------|
| `test.start` | Início da suíte (`beforeAll`) ou de cada caso (`beforeEach`) | `tier`, `speed` |
| `request` | Antes de cada chamada HTTP instrumentada | `agent`, `http.method`, `http.path` |
| `response` | Ao resolver a promise da requisição | `status`, `contentType`, `requestContentType`, `queryFields`, `bodyFields`, `durationMs` |
| `response` (erro) | Quando a requisição lança | `outcome: "failed"`, `error` |
| `assertion` | Ao chamar `.expect(<status numérico>)` | `expectedStatus` |
| `contract` | Após a resposta, quando há `ContractValidator` | `operation`, `outcome`, `expectedContentType`, `actualContentType`, `schemaValidated`, `violations` |
| `test.end` | Fim de cada caso (`afterEach`) | `cleanups` (nomes executados) |
| `cleanup` | Cada tarefa do `CleanupRegistry` | `task`, `outcome`, `error` (se falhar) |
| `cleanup` (teardown) | Limpeza final por prefixo (`afterAll`) | `details` (resultado de `cleanupE2eData`) |
| `validation.dataset` | Ao executar um dataset de validação | `dataset`, `cases` |
| `newman.summary` | Ao ingerir o JUnit do Newman | `folder`, `tier`, `speed`, `tests`, `failures`, `durationMs` |

Observações:

- Os campos `agent`, `http.method`, `http.path`, `testCase` e `correlationId` também acompanham `response`, `assertion` e `contract`.
- Em `enforce`, quando a operação não existe no OpenAPI, o evento `contract` sai com `outcome: "failed"` e `violations: ["Operação ausente do contrato OpenAPI"]` antes de o teste falhar.
- `violations` é truncado em 10 itens no log; a mensagem de erro do teste traz a lista completa.
- `queryFields`, `bodyFields` e `requestContentType` vêm de `.query()`, `.send()`, `.field()` e `.attach()` e alimentam o TCL (parâmetros/body).

## Exemplos

Linha de request + response:

```json
{"level":30,"time":"2026-12-09T12:00:00.000Z","runId":"m3x9ab","suite":"Auth","testCase":"login do admin","correlationId":"b1e2...","tier":"smoke","speed":"fast","event":"request","agent":"admin","http":{"method":"post","path":"/auth/login"}}
{"level":30,"time":"2026-12-09T12:00:00.120Z","runId":"m3x9ab","suite":"Auth","testCase":"login do admin","correlationId":"b1e2...","tier":"smoke","speed":"fast","event":"response","agent":"admin","http":{"method":"post","path":"/auth/login"},"status":200,"contentType":"application/json","requestContentType":"application/json","queryFields":[],"bodyFields":["email","password"],"durationMs":120}
```

Linha de contrato e de cleanup:

```json
{"event":"contract","operation":"POST /auth/login","status":200,"outcome":"passed","expectedContentType":"application/json","actualContentType":"application/json","schemaValidated":true,"violations":[]}
{"event":"cleanup","task":"delete-user-membership","outcome":"passed"}
```

Linha de dataset e de Newman:

```json
{"event":"validation.dataset","dataset":"request-validation.csv","cases":9}
{"event":"newman.summary","folder":"E2E CRUD (Newman)","tier":"regression","speed":"slow","tests":10,"failures":0,"durationMs":1500}
```

## Redação

São substituídos por `[REDACTED]`: `cookie`, `headers.cookie`, `headers.set-cookie`, `headers.authorization`, `password`, `body.password`, `token` e `serviceRoleKey`. A redação do Pino é por caminho (`*.headers.cookie`, etc.), portanto não dependa dela para outros nomes de campo sensíveis — evite logá-los.

## Consumindo os logs

```bash
# Só as respostas com falha
jq -c 'select(.event=="response" and .outcome=="failed")' artifacts/logs/run-*.jsonl

# Contagem por evento
jq -s 'group_by(.event) | map({event: .[0].event, total: length})' artifacts/logs/run-*.jsonl

# Violações de contrato
jq -c 'select(.event=="contract" and .outcome=="failed")' artifacts/logs/run-*.jsonl

# Linha do tempo de um caso
jq -c 'select(.correlationId=="<uuid>")' artifacts/logs/run-*.jsonl
```

## Relatório

`npm run report:test` lê todos os `run-*.jsonl` do diretório de logs, os JSONs do Jest (`jest-e2e-smoke.json`, `jest-e2e-regression.json` e `jest-e2e.json`), o XML do Newman (`apps/api/newman-report.xml`), a cobertura da API (`coverage-summary.json`) e o resumo TCL, produzindo:

- `artifacts/reports/run-<runId>.json` — resumo estruturado;
- `artifacts/reports/run-<runId>.html` e `index.html` — resumo com tiers, eventos, cobertura, TCL e falhas.

O agrupamento por criticidade (`tiers`) combina Jest (inferido pelo nome do arquivo) e Newman (via `newman.summary`). Falhas de Jest, contrato (`outcome: failed`) e Newman entram na lista `failures`, e o comando retorna código 1 quando há falhas registradas.
