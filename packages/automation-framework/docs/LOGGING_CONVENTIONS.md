# Convenções de log

Cada execução grava `artifacts/logs/run-<runId>.jsonl`. Todas as linhas são JSON com os campos base:

| Campo | Descrição |
|-------|-----------|
| `runId` | Identificador único da execução |
| `suite` | Nome da suíte (`Health`, `Auth`, `newman`, etc.) |
| `testCase` | Nome do caso atual ou `setup`/`teardown` |
| `correlationId` | UUID renovado por caso de teste |
| `tier` | Criticidade: `smoke`, `regression` ou `extended` |
| `speed` | Faixa de tempo: `fast` ou `slow` |
| `event` | Tipo do evento |
| `time` | Timestamp ISO (Pino) |

## Eventos

| Evento | Quando ocorre |
|--------|---------------|
| `test.start` | Início da suíte ou de cada caso |
| `request` | Antes de cada chamada HTTP instrumentada |
| `response` | Após a resposta, com `status`, `durationMs` ou `outcome: failed` |
| `assertion` | Asserções explícitas das helpers |
| `cleanup` | Tarefa de cleanup executada (com `outcome`) |
| `newman.summary` | Resumo da coleção importada do JUnit, com `folder`, `tier` e `speed` |

## Redação

São substituídos por `[REDACTED]`: `cookie`, `headers.cookie`, `headers.set-cookie`, `headers.authorization`, `password`, `body.password`, `token` e `serviceRoleKey`.

## Relatório

`npm run report:test` lê os JSONL, os JSONs do Jest (`jest-e2e-smoke.json`, `jest-e2e-regression.json` e `jest-e2e.json`) e o XML do Newman (`apps/api/newman-report.xml`), produzindo resumo em JSON e HTML com um agrupamento por criticidade. O comando retorna código 1 quando há falhas registradas.
