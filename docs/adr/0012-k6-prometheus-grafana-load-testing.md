# ADR-0012: Testes de Carga com k6, Prometheus e Grafana

**Status:** Accepted
**Date:** 2026-12-12
**Last reviewed:** 2026-12-12
**Deciders:** Dev team

---

## Context

As camadas de teste existentes validam corretude, não capacidade:

- **Jest** (unitárias), **Jest + Supertest** (e2e) e **Newman** (coleção Postman)
  cobrem regras de negócio, contrato e integração;
- não há medição de latência sob concorrência, throughput, saturação ou
  degradação ao longo do tempo;
- a API expõe apenas health checks (`/health/live`, `/health/ready` em
  `apps/api/src/app.controller.ts:20-60`), sem métricas de runtime;
- não existe stack de observabilidade nos composes.

Dois pontos do código atual tornam uma medição ingênua inválida:

- o `ThrottlerGuard` global (`apps/api/src/app.module.ts:31-42`) limita por IP a
  3 req/s e 20 req/min por padrão, então um gerador de carga single-IP receberia
  `429`;
- o `docker-compose.homolog.yaml:40-42` limita a API a `cpus: 0.1` e
  `mem_limit: 512m`, o que mede o limite do container, não a aplicação.

O requisito é ter testes de carga reproduzíveis, com métricas em tempo real,
dashboards e limites de performance que possam falhar o pipeline. Também é
necessário decidir entre usar o recurso de performance do Postman e uma
ferramenta dedicada.

## Opções Avaliadas

### Opção A — Postman Performance Testing (local ou nuvem)

Reutilizar a coleção Postman existente para gerar carga pelo Collection Runner
ou pelo Postman CLI.

- **Prós:** reaproveita a coleção e os `pm.test()` já existentes; execução local
  disponível em todos os planos; nuvem distribuída sem provisionar
  infraestrutura; menor curva de aprendizado para o time.
- **Contras:** modelo apenas por VUs (sem taxa alvo de RPS); geração de carga
  apenas HTTP; resultados ficam no workspace do Postman, sem export nativo para
  Prometheus, Grafana ou OpenTelemetry; a configuração de performance não é um
  arquivo versionado (UI/flags do CLI); nuvem é paga e metered por VU-hora;
  `--pass-if` não considera falhas de assert; não atende ao requisito de
  observabilidade com Grafana/Prometheus.

### Opção B — k6 + Prometheus + Grafana (self-hosted)

Escrever cenários em TypeScript no k6, enviar métricas do gerador para o
Prometheus via remote write e instrumentar a API com `prom-client` para
scrape do endpoint `/metrics`. Dashboards provisionados no Grafana.

- **Prós:** código versionado e revisável; modelo por VUs e modelo aberto
  (`constant-arrival-rate`); cenários, executors, checks e `thresholds` nativos,
  com exit code não-zero em violação; output nativo para Prometheus remote write
  (e caminho para OpenTelemetry); dashboards e alertas no Grafana; ferramenta
  open source, sem custo por VU.
- **Contras:** mais uma suíte e um runtime para manter; exige subir e operar
  Prometheus/Grafana; exige instrumentar a API e controlar cardinalidade; a
  saída `experimental-prometheus-rw` está deprecated no k6 v2.4 (remoção
  planejada para a v3), exigindo pin da v2.x e migração futura para OTel.

### Opção C — JMeter, Gatling, Locust ou equivalente

Adotar uma ferramenta de carga consolidada de outro ecossistema.

- **Prós:** maturidade, muitos protocolos e ecossistema de plugins/relatórios.
- **Contras:** introduz outro runtime e formato de projeto (XML, Scala/Java ou
  Python) em um monorepo TypeScript; a integração com Prometheus/Grafana e CI
  exigiria o mesmo esforço de infraestrutura; não há ganho relevante para o alvo
  HTTP da API.

## Decision

**Escolhemos a Opção B: k6 como ferramenta de testes de carga, com métricas do
gerador enviadas ao Prometheus via `experimental-prometheus-rw` e métricas da API
expostas em `/metrics` via `prom-client`, visualizadas no Grafana.**

O Postman/Newman permanece como camada funcional/contrato (ADR-0011), não como
ferramenta de carga.

### Rationale

1. **Atende ao requisito de observabilidade.** k6 envia métricas nativamente ao
   Prometheus e o Grafana consulta a mesma fonte para dashboards de carga e de
   saúde da API.
2. **Gate real de performance.** `thresholds` do k6 retornam exit code não-zero,
   permitindo bloquear um workflow de performance sem parser adicional.
3. **Modelo de carga adequado.** Além de VUs, o k6 permite taxa constante de
   requisições e múltiplos cenários no mesmo teste, o que o modelo VU-only do
   Postman não oferece.
4. **Código versionado.** Cenários em TypeScript ficam no Git, passam por
   revisão e type-check (`tsc --noEmit`), ao contrário da configuração de
   performance do Postman.
5. **Complementaridade.** Reutiliza a infraestrutura de seed e o conhecimento de
   autenticação já existentes, sem substituir Jest/Newman.
6. **Sem lock-in de nuvem.** A execução local/CI é gratuita; a escala
   distribuída pode ser resolvida depois com k6 Cloud ou múltiplos geradores,
   sem mudar a linguagem dos testes.

### Restrições adotadas

- **k6 v2.x pinado.** A saída `experimental-prometheus-rw` funciona na v2.x e
  está deprecated para remoção na v3. A migração para `--out opentelemetry` +
  OpenTelemetry Collector será uma decisão/PR separado antes de atualizar para
  a v3.
- **Endpoint `/metrics` interno.** Desabilitado por padrão
  (`METRICS_ENABLED=false`), protegido por token, com
  `@SkipThrottle({ short: true, long: true })` e sem
  porta pública. O Prometheus acessa pela rede interna do Compose.
- **Cardinalidade controlada.** Labels de rota usam controller + handler, nunca
  a URL crua com IDs.
- **Ambiente dedicado.** Testes de carga rodam em ambiente de performance com
  `THROTTLE_*` elevado e sem os limites baixos de CPU/memória do homolog.
- **Escrita nunca em produção.** O padrão é leitura; cenários de escrita exigem
  ambiente dedicado, prefixo `LOADTEST_<testid>` e limpeza posterior.
- **Autenticação eficiente.** Login único em `setup()` e cookies compartilhados
  entre VUs, evitando rate limit do GoTrue.

## Consequences

### Positive

- Métricas de carga (RPS, latência p50/p95/p99, falhas, VUs) e métricas da API
  (rotas, erros, event loop, CPU, memória) no mesmo Prometheus.
- Dashboards versionados e thresholds que falham o CI de forma objetiva.
- Testes de carga em código TypeScript revisável, sem configuração presa a UI.
- Base para testes de estresse, spike e soak sem trocar de ferramenta.

### Negative

- Mais uma suíte (`tests/load/k6`) e uma stack de observabilidade para manter.
- A instrumentação da API adiciona dependência (`prom-client`) e exige testes
  próprios.
- Pinar k6 v2.x cria uma dívida técnica de migração para OTel quando a v3 for
  adotada.
- Resultados de carga são sensíveis ao ambiente; exigem baseline e disciplina
  para não comparar execuções feitas em infraestruturas diferentes.

### Neutral

- Postman/Newman continuam sendo a camada funcional; não há sobreposição de
  propósito.
- O Grafana não é necessário no CI: o gate é feito pelo exit code do k6 e o
  resultado é publicado como artifact.
- A primeira entrega pode ser somente leitura, com cenários de escrita e soak
  habilitados depois.

## Implementation Notes

Detalhes completos em
[`docs/plans/LOAD_TESTING_K6_OBSERVABILITY_PLAN.md`](../plans/LOAD_TESTING_K6_OBSERVABILITY_PLAN.md).

- **API:** módulo `metrics` com `prom-client`, `HttpMetricsInterceptor` global,
  `GET /metrics` com token e `@SkipThrottle({ short: true, long: true })`,
  prefixo `condo_api_`.
- **Observabilidade:** `docker-compose.observability.yaml`, configs em
  `observability/prometheus` e `observability/grafana` (datasource e dashboards
  provisionados).
- **k6:** cenários TypeScript em `tests/load/k6`, `testid` por execução,
  `K6_PROMETHEUS_RW_TREND_STATS=p(50),p(90),p(95),p(99),avg,max`.
- **CI:** workflow manual/nightly, smoke como gate; load/stress/soak sob demanda.
- **Documentação:** runbook em `docs/operations/` e atualização do índice em
  `docs/README.md`.

## References

- [`docs/plans/LOAD_TESTING_K6_OBSERVABILITY_PLAN.md`](../plans/LOAD_TESTING_K6_OBSERVABILITY_PLAN.md)
- [`apps/api/src/app.module.ts`](../../apps/api/src/app.module.ts)
- [`apps/api/src/app.controller.ts`](../../apps/api/src/app.controller.ts)
- [`docker-compose.homolog.yaml`](../../docker-compose.homolog.yaml)
- [ADR-0011: Newman como camada complementar](0011-newman-complementary-layer.md)
- [k6 — Prometheus remote write](https://grafana.com/docs/k6/latest/results-output/real-time/prometheus-remote-write/)
- [Grafana — dashboard oficial k6 Prometheus (19665)](https://grafana.com/grafana/dashboards/19665-k6-prometheus/)
