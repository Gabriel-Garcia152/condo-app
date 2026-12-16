# Testes

Este é o ponto de entrada para executar e entender as suítes do monorepo. Os
detalhes de cada ferramenta ficam nos documentos especializados linkados aqui.

## Escolha uma execução

| Objetivo | Comando na raiz | Requisitos principais |
|---|---|---|
| Todas as suítes unitárias | `npm test` | Dependências instaladas |
| Smoke funcional | `npm run test:smoke` | Supabase local migrado e seed aplicado |
| Regressão rápida | `npm run test:regression:fast` | Dependências instaladas |
| Regressão completa | `npm run test:regression` | Supabase local migrado, seed e `.env.test` |
| E2E do front (Playwright) | `npm run test:e2e:web` | Supabase local migrado, seed e `e2e/.env` |
| Carga curta | `npm run test:load:smoke` | API acessível, usuário de carga e stack de métricas |

`npm test` roda as suítes unitárias via Turborepo. E2E e carga são execuções
separadas; elas não são iniciadas por `npm test`.

## Camadas de teste

| Camada | O que valida | Onde ficam os testes | Guia |
|---|---|---|---|
| Unitária | Regras isoladas da API, web e framework | `apps/*/src`, `packages/automation-framework/src` | [Comandos e perfis abaixo](#comandos-por-camada) |
| E2E da API | HTTP real com NestJS, Supabase local, Postgres e GoTrue | `apps/api/test/*.e2e-spec.ts` | [Preparar ambiente e executar E2E](#preparar-o-ambiente-e2e) |
| Newman | Fluxos da coleção Postman contra a API | `docs/reference/api/` | [README da API](../apps/api/README.md#newman-colecao-postman-canonica) |
| E2E do front | Fluxos da interface no navegador (Chromium) contra API e Supabase reais | `e2e/tests/` | [Testes E2E do front](testes-e2e.md) |
| Carga | Concorrência, latência e thresholds com k6 | `tests/load/k6/` | [Runbook de carga](operations/LOAD_TESTING.md) |
| Cobertura HTTP | Operações, contratos e fluxos observados em E2E | Relatório do framework | [Checklist TCL](plans/TCL_COVERAGE_CHECKLIST.md) |

O framework em `packages/automation-framework` fornece suporte compartilhado
para os testes E2E da API: contexto, datasets, instrumentação HTTP, validação
OpenAPI, logs e relatórios. Sua arquitetura está em
[ARCHITECTURE.md](../packages/automation-framework/docs/ARCHITECTURE.md).

## Comandos por camada

### Unitários

```bash
npm test
npm run test:cov
npm run test:cov:api
```

Para rodar um workspace isolado:

```bash
npm run test -w @condo-app/api
npm run test -w web
npm test -w @condo-app/automation-framework
```

### Smoke e regressão

```bash
npm run test:smoke
npm run test:regression:fast
npm run test:regression:slow
npm run test:regression
```

O smoke inclui validação de datasets, casos críticos da API e a pasta `Health`
do Newman. A regressão rápida executa unitários; a lenta executa E2E completa e
Newman CRUD; a regressão completa combina as duas.

### E2E da API

O ambiente E2E precisa de Supabase local com migrations e seed, além de
`apps/api/.env.test`. A partir da raiz:

```bash
npx supabase start
npm run -w @condo-app/api prisma:generate
npm run -w @condo-app/api prisma:migrate
npm run -w @condo-app/api prisma:seed
cp apps/api/.env.test.example apps/api/.env.test
```

Preencha as chaves locais do Supabase no `.env.test` e habilite
`E2E_ALLOW_LOCAL_DB=true`. Então execute:

```bash
npm run test:e2e
npm run -w @condo-app/api test:e2e:smoke
npm run -w @condo-app/api test:e2e:regression
npm run test:e2e:cleanup
```

As proteções E2E recusam URLs remotas, não resetam o banco e isolam/limpam os
dados pelo prefixo único da execução. Leia as regras completas em
[apps/api/README.md](../apps/api/README.md#e2e-reais-com-supabase) antes de executar contra
um banco existente.

### Newman, datasets e relatórios

```bash
npm run test:newman
npm run test:datasets
npm run test:classify
npm run report:test
```

O Newman também aceita `NEWMAN_FOLDER=Health` para executar só o smoke da
coleção. A saída consolidada fica em `artifacts/reports/`.

## Testes de carga

Para typecheck ou execução dos cenários k6:

```bash
npm run test:load:typecheck
npm run test:load:smoke
npm run test:load
npm run test:load:stress
npm run test:load:soak
```

A stack Supabase + aplicação + observabilidade pode ser iniciada com
`npm run stack:up` após configurar `observability/.env`; pare-a com
`npm run stack:down`. Para as credenciais, os perfis e o significado dos
cenários, consulte o [runbook de carga](operations/LOAD_TESTING.md).

## Métricas e relatórios

| Métrica | Onde consultar | Como gerar |
|---|---|---|
| Contagem de suítes/testes | [Production Readiness](operations/PRODUCTION_READINESS.md#test-coverage) | `npm test`, `npm run test:e2e` |
| Cobertura unitária | `apps/api/coverage/`, `apps/web/coverage/` | `npm run test:cov` / `npm run test:cov:api` |
| Cobertura HTTP (TCL) | [Checklist TCL](plans/TCL_COVERAGE_CHECKLIST.md) e `artifacts/reports/` | `npm run test:e2e && npm run report:test` |
| Carga e performance | [Baseline de performance](operations/PERFORMANCE_BASELINE.md) | `npm run test:load:*` |

O gate de cobertura da API é **81%** (statements, branches, functions e lines,
definido em `apps/api/package.json`), aplicado por `npm run test:cov:api` no job
`coverage` do CI; a web não tem threshold. Última medição (2026-12-12): API
lines 90,88% / statements 90,01% / functions 91,07% / branches 81,23%; web lines
93,02% / statements 93,15% / functions 87,36% / branches 92,30%.

O relatório consolidado (`npm run report:test`) agrega Jest, Newman, cobertura e
TCL em `artifacts/reports/` (HTML e JSON). O TCL atual é **TCL7 (60/60
operações, 26 fluxos, 9 casos de dataset)**; operações internas marcadas com
`@ApiExcludeController` (ex.: `GET /metrics`) ficam fora do catálogo. O baseline
de carga ainda não foi medido — ver
[PERFORMANCE_BASELINE.md](operations/PERFORMANCE_BASELINE.md).

## Automação e CI

O workflow [CI](../.github/workflows/ci.yml) executa unitários, cobertura da
API, E2E e Newman. O workflow de [performance](../.github/workflows/performance.yml)
roda smoke agendado e permite cenários de carga sob demanda. Os relatórios
ficam disponíveis como artifacts do workflow.

