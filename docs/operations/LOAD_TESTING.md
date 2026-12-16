# Load Testing e Observabilidade

Runbook para testes de carga com k6 e stack Prometheus + Grafana. Decisão
arquitetural: [`docs/adr/0012-k6-prometheus-grafana-load-testing.md`](../adr/0012-k6-prometheus-grafana-load-testing.md).

## Pré-requisitos

- Node.js 22 e dependências instaladas (`npm ci`).
- API rodando com banco migrado e seed aplicado.
- Docker/Compose para Prometheus, Grafana e k6 em container.
- k6 local é opcional; `scripts/run-k6.mjs` usa o container
  `grafana/k6:2.4.0` quando o binário não existe.
- Usuário de carga com e-mail confirmado e vínculo ativo.

**Nunca** use credenciais de produção nem rode cenários de escrita contra
produção.

## 1. Subir métricas e observabilidade

Para subir o Supabase local, a API e Prometheus/Grafana em sequência, prepare
as credenciais locais uma única vez:

```bash
cp observability/.env.example observability/.env
```

Preencha `METRICS_TOKEN` e `GRAFANA_ADMIN_PASSWORD` em `observability/.env` e
então use:

```bash
npm run stack:up
```

Esse comando executa `npx supabase start` e depois inicia `api`, `prometheus`
e `grafana` pelo Compose. Para parar os serviços Compose e o Supabase local:

```bash
npm run stack:down
```

Os volumes nomeados do Compose são preservados. O comando `stack:up` não roda
migrações nem seed fora do fluxo já definido pelo serviço `migrate`.

### Subida manual

Gere um token interno e crie o arquivo lido pelo Prometheus:

```bash
export METRICS_TOKEN="$(openssl rand -hex 32)"
printf '%s' "$METRICS_TOKEN" > observability/prometheus/metrics-token
# Prometheus roda como nobody (65534); o bind mount precisa ser legível.
chmod 644 observability/prometheus/metrics-token

cp observability/.env.example observability/.env
# Preencha METRICS_TOKEN e GRAFANA_ADMIN_PASSWORD em observability/.env
set -a; source observability/.env; set +a
```

Com a API no Compose:

```bash
docker compose -f docker-compose.yaml -f docker-compose.observability.yaml \
  up -d api prometheus grafana
```

Com a API rodando no host:

```bash
METRICS_ENABLED=true METRICS_TOKEN="$METRICS_TOKEN" \
  npm run dev -w @condo-app/api

PROMETHEUS_CONFIG=./observability/prometheus/prometheus.host.yml \
docker compose -f docker-compose.yaml -f docker-compose.observability.yaml \
  up -d prometheus grafana
```

Métricas de host/containers (opcional, com a API no Compose):

```bash
PROMETHEUS_CONFIG=./observability/prometheus/prometheus.host-metrics.yml \
docker compose -f docker-compose.yaml -f docker-compose.observability.yaml \
  --profile host-metrics up -d prometheus grafana node-exporter cadvisor
```

Verificações:

```bash
curl -i -H "Authorization: Bearer $METRICS_TOKEN" http://localhost:3000/metrics
curl -i http://localhost:3000/metrics    # sem token: 401
```

- Prometheus: `http://localhost:9090/targets` com `condo-api` **UP**.
- Alertas: `http://localhost:9090/alerts`.
- Grafana: `http://localhost:3002`, dashboards `Condo API — Overview` e
  `Condo — k6 Load Test`.

`METRICS_ENABLED=false` faz o endpoint responder `404`. Em produção mantenha
desabilitado ou proteja o `/metrics` na rede interna; nunca publique a porta
da API apenas para o scrape.

## 2. Executar cenários

```bash
export LOAD_TEST_EMAIL='sindico@condo.app'
export LOAD_TEST_PASSWORD='SenhaSegura123'

npm run test:load:typecheck
npm run test:load:smoke
npm run test:load
npm run test:load:stress
npm run test:load:soak
```

Para medir os três patamares previstos no baseline, execute o cenário `load`
com 10, 30 e 50 VUs. Cada execução dura cerca de 12 minutos:

```bash
LOAD_TEST_VUS=10 npm run test:load
LOAD_TEST_VUS=30 npm run test:load
LOAD_TEST_VUS=50 npm run test:load
```

`LOAD_TEST_VUS` aceita inteiros de 1 a 200 e só altera o patamar sustentado;
as rampas continuam em 1 minuto e o patamar em 10 minutos.

Cada execução:

- gera um `TEST_ID` (`<cenário>-<timestamp>-<random>`) ou usa `TEST_ID` definido;
- envia séries `k6_*` com a label `testid` para o Prometheus;
- grava `artifacts/reports/k6/<testid>/summary.json`;
- retorna exit code não-zero quando um threshold falha.

Escrita no cenário `load`:

```bash
LOAD_TEST_WRITE=true npm run test:load
```

Os títulos são prefixados com `LOADTEST_<testid>-`. Use somente em ambiente de
performance dedicado.

## 3. Interpretar

| Sinal                         | Onde ver                  | Ação                                                                 |
| ----------------------------- | ------------------------- | -------------------------------------------------------------------- |
| 429                           | summary/k6 + dashboard k6 | Eleve `THROTTLE_SHORT_LIMIT`/`THROTTLE_LONG_LIMIT` e reinicie a API. |
| p95/p99 subindo com CPU baixa | `api-overview`            | Verifique pool do Postgres, locks ou dependências externas.          |
| Event loop lag p99 alto       | `api-overview`            | Procure operações síncronas e saturação de CPU.                      |
| Erros 5xx                     | `api-overview`            | Correlacione com logs da API e `summary.json`.                       |
| Memória crescendo no soak     | `api-overview`            | Investigue vazamento e conexões abertas.                             |
| RPS do k6 sem séries          | Prometheus                | Confirme remote write receiver e `K6_PROMETHEUS_RW_SERVER_URL`.      |

Registre medições válidas em
[`PERFORMANCE_BASELINE.md`](PERFORMANCE_BASELINE.md). Só ajuste thresholds do k6
depois de um baseline medido.

## 4. Limpar dados de escrita

Os dados de carga não são removidos automaticamente. Em ambiente de
performance, remova apenas o prefixo da execução:

```bash
psql "$DATABASE_URL" -c \
  "DELETE FROM \"Request\" WHERE title LIKE 'LOADTEST_<testid>-%';"
```

Confirme o `testid` exibido no início da execução. Nunca use `DELETE` sem
`WHERE` e nunca execute a limpeza em produção.

## 5. Troubleshooting

### `/metrics` retorna 404

`METRICS_ENABLED` não está como `true` ou `METRICS_TOKEN` está vazio.

### `/metrics` retorna 401

O header deve ser exatamente `Authorization: Bearer <METRICS_TOKEN>` e o token
do Prometheus (`observability/prometheus/metrics-token`) deve ser o mesmo da API.

### Prometheus não encontra a API

- API no Compose: use `prometheus.yml` e target `api:3000`.
- API no host: use `prometheus.host.yml`, target `host.docker.internal:3000` e
  o `extra_hosts` já presente no override.
- CI: use `prometheus.ci.yml` com `--network host`.

### k6 não envia métricas

Confirme `--web.enable-remote-write-receiver`, a porta `9090` e a URL de remote
write. Em Docker Desktop, o wrapper usa `host.docker.internal`; em Linux, usa
`--network host`. Para rodar sem Prometheus:

```bash
K6_NO_PROMETHEUS=true npm run test:load:smoke
```

### k6 não monta o volume de relatórios

O wrapper executa o container com o UID/GID atual. Se o problema persistir,
ajuste permissões de `artifacts/reports/k6/` ou use `K6_BIN` com um k6 local.

### Typecheck do k6 falha em imports

Imports locais devem incluir `.ts` (ex.: `import { loadConfig } from
'../lib/config.ts'`). O k6 não resolve aliases do `tsconfig`.

### Limites de homolog

`docker-compose.homolog.yaml` limita a API a `cpus: 0.1` e `512m`. Medi-lo como
performance da aplicação é inválido; use um ambiente dedicado sem esses
limites.
