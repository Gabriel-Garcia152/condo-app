# Baseline de Performance

Status: **a preencher** — este documento só deve ser considerado válido após a
execução do procedimento abaixo em ambiente de performance dedicado.

ADR: [`docs/adr/0012-k6-prometheus-grafana-load-testing.md`](../adr/0012-k6-prometheus-grafana-load-testing.md)
Runbook: [`docs/operations/LOAD_TESTING.md`](LOAD_TESTING.md)

## Procedimento

1. Suba a API sem `cpus`/`mem_limit` baixos (não use as restrições de
   `docker-compose.homolog.yaml`).
2. Eleve os limites globais de throttle no processo da API:
   `THROTTLE_SHORT_LIMIT=1000000`, `THROTTLE_LONG_LIMIT=1000000`.
3. Habilite métricas internas:
   `METRICS_ENABLED=true`, `METRICS_TOKEN=<token>`.
4. Suba Prometheus/Grafana:
   `docker compose -f docker-compose.yaml -f docker-compose.observability.yaml up -d prometheus grafana`.
5. Execute `npm run test:load:smoke` três vezes.
6. Execute `LOAD_TEST_VUS=10 npm run test:load`, depois com `30` e `50`. Cada
   execução tem rampa de 1 minuto, patamar de 10 minutos e rampa de saída de
   1 minuto. Faça três execuções por patamar quando o ambiente permitir.
7. Registre abaixo data, commit, infraestrutura e resultados.
8. Ajuste thresholds dos cenários k6 somente com base no baseline medido.

## Ambiente

| Campo              | Valor   |
| ------------------ | ------- |
| Data               | —       |
| Commit             | —       |
| Responsável        | —       |
| CPU disponível     | —       |
| Memória disponível | —       |
| Postgres/Supabase  | —       |
| Versão k6          | `2.4.0` |
| Condições de rede  | —       |

## Resultados

### Smoke

| Execução | RPS | p50 | p95 | p99 | Erros | Observações |
| -------- | --: | --: | --: | --: | ----: | ----------- |
| 1        |   — |   — |   — |   — |     — | —           |
| 2        |   — |   — |   — |   — |     — | —           |
| 3        |   — |   — |   — |   — |     — | —           |

### Load

| VUs | RPS | p50 | p95 | p99 | Erros | Saturação | Conexões DB |
| --: | --: | --: | --: | --: | ----: | --------- | ----------: |
|  10 |   — |   — |   — |   — |     — | —         |           — |
|  30 |   — |   — |   — |   — |     — | —         |           — |
|  50 |   — |   — |   — |   — |     — | —         |           — |

## Limites observados

- CPU: —
- Memória: —
- Pool de conexões do Postgres: —
- Event loop lag p99: —
- Primeiro ponto de saturação: —

## Thresholds acordados

| Métrica                 | Limite | Justificativa |
| ----------------------- | -----: | ------------- |
| `http_req_failed`       |      — | —             |
| `http_req_duration` p95 |      — | —             |
| `checks`                |      — | —             |

## Histórico

| Data | Commit | Mudança | Resultado |
| ---- | ------ | ------- | --------- |
| —    | —      | —       | —         |
