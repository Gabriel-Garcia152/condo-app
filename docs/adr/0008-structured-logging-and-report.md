# ADR-0008: Logs Estruturados (Pino JSONL) e Relatório Unificado

**Status:** Accepted
**Date:** 2026-12-09
**Last reviewed:** 2026-12-09
**Deciders:** Dev team

---

## Context

A automação produz três fontes distintas de resultado: eventos do framework (requisições, asserções, contrato), relatórios do Jest (e2e) e o XML JUnit do Newman. Sem consolidação, é difícil responder "o que falhou e por quê" e não há evidência para medir cobertura HTTP (TCL).

Além disso, logs precisam ser legíveis por máquina, correlacionáveis por caso e seguros (sem vazar cookies, tokens ou senhas).

## Opções Avaliadas

### Opção A — `console.log`/texto livre

- **Prós:** trivial.
- **Contras:** não estruturado; impossível agregar; risco de vazar segredos; sem correlação por caso.

### Opção B — Só os relatórios nativos (Jest + Newman), separados

- **Prós:** menos código.
- **Contras:** não há visão única; eventos de contrato/request não existem; TCL inviável.

### Opção C — Logs estruturados em Pino JSONL + relatório unificado

- Logger Pino grava `artifacts/logs/run-<runId>.jsonl` com campos base (`runId`, `suite`, `testCase`, `correlationId`, `tier`, `speed`) e redação de segredos;
- eventos tipados: `test.start`, `request`, `response`, `contract`, `assertion`, `test.end`, `cleanup`, `validation.dataset`, `newman.summary`;
- `ReportManager` consolida JSONL + relatórios Jest (`jest-e2e*.json`) + JUnit do Newman + cobertura da API + resumo TCL em `run-<runId>.json`, `run-<runId>.html` e `index.html`;
- o HTML agrupa por criticidade (`tier`) e lista falhas de Jest, contrato e Newman; o comando retorna código 1 quando há falhas.

- **Prós:** uma fonte de verdade; logs consultáveis por máquina; correlação por `correlationId`; redação de segredos; relatório único em HTML/JSON; alimenta o TCL.
- **Contras:** mais peças a manter; JSONL cresce com a execução; HTML é gerado por template próprio.

## Decision

**Escolhemos a Opção C: Pino em JSONL com eventos tipados e redação, e um `ReportManager` que consolida logs, Jest, Newman, cobertura e TCL em um relatório único (JSON + HTML).**

### Rationale

1. **Uma execução, um relatório.** `npm run report:test` gera `artifacts/reports/index.html` e o JSON correspondente, com resumo, tiers, eventos e falhas.
2. **Correlação.** `correlationId` é renovado por caso; `testCase` amarra requests, asserções, contrato e cleanup do mesmo cenário.
3. **Segurança por padrão.** Pino redige `cookie`, `headers.cookie`, `headers.set-cookie`, `headers.authorization`, `password`, `body.password`, `token` e `serviceRoleKey`.
4. **Base mensurável.** Os eventos `assertion`, `contract`, `response` e `validation.dataset` são a matéria-prima do analisador TCL, que calcula o nível alcançado e as lacunas por operação.

### Eventos

| Evento | Conteúdo principal |
|--------|--------------------|
| `test.start` / `test.end` | início/fim de suíte ou caso; `cleanups` no fim |
| `request` | `agent`, `http.method`, `http.path`, `correlationId` |
| `response` | `status`, `contentType`, `durationMs`, `queryFields`, `bodyFields` ou `outcome: failed` |
| `assertion` | `expectedStatus` |
| `contract` | `operation`, `outcome`, `schemaValidated`, `violations` |
| `cleanup` | `task`, `outcome` |
| `validation.dataset` | `dataset`, `cases` |
| `newman.summary` | `folder`, `tier`, `speed`, `tests`, `failures`, `durationMs` |

## Consequences

### Positive

- Um único HTML/JSON responde "o que rodou, o que falhou e por quê".
- Logs seguros e correlacionáveis, prontos para inspeção e para o TCL.
- Falhas de contrato e Newman entram no mesmo resumo de falhas.

### Negative

- O `ReportManager` precisa conhecer o formato de cada fonte (Jest, JUnit, coverage-summary), então mudanças nesses formatos exigem ajuste.
- O HTML é um template interno; não é um dashboard interativo.

### Neutral

- O relatório também inclui a cobertura unitária da API a partir de `coverage-summary.json`.
- O resumo TCL é calculado pelo `cli/report.ts` e anexado ao relatório.

## References

- [`packages/automation-framework/src/core/logger.ts`](../../packages/automation-framework/src/core/logger.ts)
- [`packages/automation-framework/src/core/report-manager.ts`](../../packages/automation-framework/src/core/report-manager.ts)
- [`packages/automation-framework/src/core/tcl-analyzer.ts`](../../packages/automation-framework/src/core/tcl-analyzer.ts)
- [`packages/automation-framework/src/cli/report.ts`](../../packages/automation-framework/src/cli/report.ts)
- [`packages/automation-framework/docs/LOGGING_CONVENTIONS.md`](../../packages/automation-framework/docs/LOGGING_CONVENTIONS.md)
- [ADR-0005: RequestManager Singleton](0005-request-manager-singleton.md)
