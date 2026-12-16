# Plano — Testes de carga (k6) com Prometheus + Grafana

Status: implementado; baseline pendente de medição
Última atualização: 2026-12-12
Implementação detalhada: [`LOAD_TESTING_K6_OBSERVABILITY_IMPLEMENTATION.md`](LOAD_TESTING_K6_OBSERVABILITY_IMPLEMENTATION.md)

## 1. Contexto

O projeto tem hoje três camadas de teste funcionais: unitárias (Jest), e2e
(Jest + Supertest + Supabase local) e coleção Postman (Newman). Todas validam
**corretude**; nenhuma mede **capacidade, latência sob concorrência ou saturação
de recursos**. A API só expõe health checks (`/health/live` e `/health/ready` em
`apps/api/src/app.controller.ts:20-60`), sem métricas de runtime.

Lacunas relevantes para carga:

- **Sem métricas da aplicação** (`/metrics` inexistente) e sem stack de
  observabilidade no `docker-compose.yaml`.
- **Rate limit global** `ThrottlerGuard` em `apps/api/src/app.module.ts:31-42`
  (padrão 3 req/s e 20 req/min por IP). Um teste de carga a partir de um único
  IP receberia `429` em segundos.
- **`docker-compose.homolog.yaml` limita a API** a `cpus: 0.1` e `mem_limit:
  512m` (`docker-compose.homolog.yaml:40-42`). Resultados de carga nesse
  ambiente refletiriam o limite do container, não a aplicação.
- **Sem ambiente dedicado de performance.** Testes de escrita contra produção
  (ou mesmo homolog compartilhado) poluiriam dados e consumiriam cota do
  Supabase.
- **k6 v2.4.0 (nov/2026) marcou `experimental-prometheus-rw` como deprecated**
  para remoção na v3. A saída continua funcionando na v2.x; a migração futura é
  para `--out opentelemetry` + OpenTelemetry Collector.

## 2. Objetivos

1. Medir a API com cenários reproduzíveis de fumaça, carga, estresse e soak.
2. Coletar métricas do k6 e da aplicação em tempo real no Prometheus.
3. Visualizar execuções e saúde da API no Grafana (dashboards versionados).
4. Transformar limites de performance em **thresholds que falham o pipeline**
   (não apenas relatório visual).
5. Rodar performance em ambiente isolado, sem risco para produção e sem
   poluir dados funcionais.

**Fora de escopo nesta entrega:** APM distribuído, tracing ponta a ponta, RUM,
testes de browser (k6 browser), alertas 24/7 com on-call, load test contínuo em
todo PR e execução de escrita contra produção.

## 3. Decisões de arquitetura

| Decisão | Escolha | Justificativa |
|---|---|---|
| Runtime do k6 | k6 v2.x pinado (ex.: `grafana/k6:2.4.0`) | Evita quebra quando a v3 remover o remote write nativo; a v2.x ainda suporta a saída necessária. |
| Linguagem dos testes | TypeScript (`.ts`) com `@types/k6` | k6 ≥ 0.57 roda `.ts` nativamente (esbuild remove tipos, sem type-check). O type-check é feito à parte com `tsc --noEmit`. |
| Envio de métricas do k6 | `k6 run -o experimental-prometheus-rw` → Prometheus | Menor caminho para k6 + Prometheus + Grafana. Prometheus roda com `--web.enable-remote-write-receiver`. |
| Migração futura | `--out opentelemetry` → OTel Collector → Prometheus | Caminho recomendado pelo Grafana Labs para a v3; planejado como fase opcional. |
| Métricas da API | `prom-client` em um módulo NestJS, endpoint `/metrics` interno | Controle de cardinalidade, autenticação por token e sem dependência de agente externo. |
| Ambiente de carga | Ambiente de performance dedicado (Supabase dedicado + API sem limites de CPU/memória) | Nunca produção para cenários de escrita; homolog com `cpus: 0.1` invalida a medição. |
| Localização dos testes k6 | `tests/load/k6/` na raiz | Evita que o `tsconfig` da API e o Jest/e2e/classificador de testes capturem esses arquivos. |
| Localização da stack | `docker-compose.observability.yaml` na raiz + configs em `observability/` | Segue a convenção atual dos `docker-compose*.yaml` na raiz. |
| Dashboard k6 | Reutilizar o dashboard oficial k6 Prometheus (ID 19665) + dashboard próprio da API | O oficial já cobre VUs, RPS, latência e falhas; o próprio cobre métricas do NestJS. |

### 3.1 Arquitetura alvo

```text
                         HTTP (VUs)                  SQL
  k6 (container/local) ───────────────► API NestJS ─────────► Supabase Postgres
        │                                  │
        │ remote write (5s)                │ scrape /metrics (15s)
        ▼                                  ▼
     Prometheus ◄─────────────────────────┘
        │
        ▼
     Grafana (dashboards k6 + API)
```

## 4. Estrutura de arquivos proposta

```text
docker-compose.observability.yaml       # override: prometheus, grafana, exporters, k6
observability/
├── .env.example                        # portas, credenciais, retenção
├── prometheus/
│   ├── prometheus.yml                  # scrape configs
│   ├── prometheus.ci.yml               # config enxuta para CI
│   └── rules/api-alerts.yml            # alert rules (fase 4)
└── grafana/
    ├── provisioning/datasources/prometheus.yml
    ├── provisioning/dashboards/dashboards.yml
    └── dashboards/
        ├── k6-load-test.json           # ou import do oficial 19665
        └── api-overview.json

apps/api/src/modules/metrics/
├── metrics.module.ts
├── metrics.service.ts                  # Registry + métricas
├── metrics.controller.ts               # GET /metrics
├── metrics-token.guard.ts              # token interno
├── http-metrics.interceptor.ts         # latência/contagem HTTP
└── *.spec.ts

tests/load/k6/
├── lib/config.ts                       # env, thresholds, testid
├── lib/auth.ts                         # login + cookies compartilhados
├── lib/http.ts                         # wrapper com tags/checks
├── lib/data.ts                         # fixtures/SharedArray
├── scenarios/smoke.ts
├── scenarios/load.ts
├── scenarios/stress.ts                 # opcional
├── scenarios/soak.ts                   # opcional
├── tsconfig.json                       # types: ["k6"], noEmit
└── README.md

scripts/run-k6.mjs                      # wrapper local/Docker
.github/workflows/performance.yml       # manual + nightly
```

## 5. Fase 0 — Pré-requisitos e ambiente de performance

**Tarefas**

1. Definir o ambiente alvo:
   - **Local/CI:** Supabase local (`supabase start`) + API local; bom para fumaça
     e regressão rápida.
   - **Homolog de performance:** Supabase dedicado (projeto/branch separado) +
     API sem `mem_limit`/`cpus` baixos. Preferir banco com pooler do Supabase
     para evitar esgotar conexões.
2. Criar override `docker-compose.perf.yaml` (ou perfil no compose de homolog)
   com:
   - `THROTTLE_SHORT_LIMIT`/`THROTTLE_LONG_LIMIT` altos (ex.: `1000000`);
   - remoção/aumento dos limites de CPU e memória da API;
   - `METRICS_ENABLED=true` e `METRICS_TOKEN`;
   - `NODE_ENV` coerente (se `production`, cookies `secure` exigem HTTPS; para
     HTTP local/homolog, use `NODE_ENV` não-production ou TLS).
3. Criar usuários dedicados de carga (não reutilizar `sindico@condo.app` em
   ambiente compartilhado). Reaproveitar o padrão do seed
   (`apps/api/prisma/seed.ts`), com credenciais vindas de variáveis de ambiente.
4. Garantir que o `DATABASE_URL` de performance use pooler/limite de conexões
   adequado e registrar `connection_limit` no runbook.
5. Documentar que **produção não é alvo de cenários de escrita**; no máximo
   leitura, com aprovação explícita e janela de manutenção.

**Critério de aceite:** uma execução de fumaça consegue autenticar e ler
endpoints sem `429`, e a API não está limitada artificialmente por CPU/memória.

## 6. Fase 1 — Instrumentação da API (`/metrics`)

**Dependência:** `prom-client` (produção). Nenhuma dependência de Agente/APM.

**Implementação**

1. `MetricsService`:
   - `Registry` próprio;
   - `collectDefaultMetrics({ register, prefix })` para CPU, memória, event loop
     lag, GC e file descriptors;
   - `Counter` `http_requests_total{method,route,status_code}`;
   - `Histogram` `http_request_duration_seconds{method,route,status_code}` com
     buckets `0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10`;
   - `Gauge` `http_requests_in_flight`.
2. `HttpMetricsInterceptor` registrado como `APP_INTERCEPTOR`:
   - rótulo `route` derivado de **controller + handler**
     (ex.: `RequestController.findAll`), nunca da URL crua — evita explosão de
     cardinalidade com `:id`;
   - usa `finalize`/`tap` para decrementar o gauge e registrar também respostas
     de erro;
   - ignora a própria rota `/metrics`.
3. `MetricsController`:
   - `GET /metrics` (sem prefixo `api`; hoje não há global prefix);
   - `@SkipThrottle({ short: true, long: true })` para o `ThrottlerGuard` global
     (throttlers nomeados) não bloquear o scrape;
   - `@ApiExcludeController()` para não aparecer no Swagger;
   - `Content-Type` igual a `registry.contentType`.
4. `MetricsTokenGuard`:
   - exige `Authorization: Bearer <METRICS_TOKEN>`;
   - comparação com `crypto.timingSafeEqual`;
   - quando `METRICS_ENABLED=false`, responde `404` (ou não registra a rota).
5. Variáveis novas (adicionar em `apps/api/.env.example` e nos composes):
   - `METRICS_ENABLED` (padrão `false`; `true` em performance/homolog);
   - `METRICS_TOKEN` (obrigatório quando habilitado);
   - `METRICS_PREFIX` (padrão `condo_api_`).
6. Segurança de exposição:
   - não mapear porta da API só para métricas; Prometheus acessa pela rede
     interna do compose;
   - em produção, `/metrics` acessível apenas na rede privada ou atrás de proxy
     com allowlist;
   - nunca logar o token.
7. Testes unitários:
   - guard (token ausente, inválido, válido, desabilitado);
   - interceptor (labels, contagem em sucesso/erro, in-flight volta a zero,
     rota `/metrics` ignorada);
   - controller (content type e status).

**Critério de aceite:** `curl -H "Authorization: Bearer $METRICS_TOKEN"
http://localhost:3000/metrics` retorna `200` com séries `nodejs_*`,
`process_*` e `condo_api_http_request_duration_seconds_*`; sem token retorna
`401`; `METRICS_ENABLED=false` retorna `404`. `npm run test -w @condo-app/api`
e `npm run typecheck` seguem verdes.

## 7. Fase 2 — Stack Prometheus + Grafana

**Compose** (`docker-compose.observability.yaml`, uso explícito, nunca incluído
no fluxo de produção):

- `prometheus`:
  - imagem pinada (v3.x estável no momento da implementação);
  - `--config.file=/etc/prometheus/prometheus.yml`;
  - `--web.enable-remote-write-receiver`;
  - `--storage.tsdb.retention.time=15d`;
  - volume `prometheus_data`;
  - porta `9090` publicada apenas em `127.0.0.1` no ambiente local.
- `grafana`:
  - imagem pinada;
  - porta `3002` (evita conflito com 3000/3001);
  - `GF_SECURITY_ADMIN_USER`/`GF_SECURITY_ADMIN_PASSWORD` via env;
  - `GF_USERS_ALLOW_SIGN_UP=false`;
  - volume `grafana_data` e provisioning montado em `/etc/grafana/provisioning`;
  - datasource padrão apontando para `http://prometheus:9090`.
- `node-exporter` e `cadvisor` (opcional, recomendado): CPU/memória/rede do host
  e dos containers; sem portas públicas.
- `k6`: imagem pinada, perfil/uso via `docker compose run`, scripts montados em
  `/scripts`, reports em `artifacts/reports/k6`.

**`prometheus.yml` (esqueleto):**

```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s
  external_labels:
    environment: performance

scrape_configs:
  - job_name: condo-api
    metrics_path: /metrics
    authorization:
      credentials_file: /etc/prometheus/metrics-token
    static_configs:
      - targets: ['api:3000']
  - job_name: prometheus
    static_configs:
      - targets: ['localhost:9090']
```

> O token de scrape deve ser montado como secret/arquivo; não versionar valor.

**Dashboards**

1. `k6-load-test.json`:
   - testid (variável), VUs ativos, iterações, RPS
     (`k6_http_reqs_total`), taxa de falha (`k6_http_req_failed_rate`),
     checks, latência p50/p95/p99 (`k6_http_req_duration_p95` etc.), tráfego
     enviado/recebido, dropped iterations.
   - Alternativa: importar o dashboard oficial **19665 (k6 Prometheus)**,
     commitando o JSON com atribuição, e adicionar variável de `testid`.
2. `api-overview.json`:
   - RPS e erros `5xx` por rota (`condo_api_http_requests_total`);
   - p95/p99 por rota (`histogram_quantile` sobre
     `condo_api_http_request_duration_seconds_bucket`);
   - requisições em voo, event loop lag, CPU, memória, GC;
   - `up{job="condo-api"}`.

**Critério de aceite:** `docker compose -f docker-compose.yaml -f
docker-compose.observability.yaml up -d prometheus grafana` sobe ambos; em
`http://localhost:9090/targets` o job `condo-api` fica `UP`; Grafana em
`http://localhost:3002` mostra os dois dashboards provisionados.

## 8. Fase 3 — Suíte k6

**Configuração e bibliotecas**

- `lib/config.ts`: lê `BASE_URL`, credenciais de carga e gera `testid`
  (`SCENARIO-<timestamp>-<rand>`), exporta thresholds por cenário.
- `lib/auth.ts`: login **uma vez em `setup()`** via `POST /auth/login`, extrai
  os cookies `auth-token`/`auth-refresh-token` dos headers e devolve os valores.
  Cada VU aplica os cookies no jar via `http.cookieJar().set`.
  - Evita bombardear o GoTrue com logins por VU (rate limit do Supabase Auth).
  - Para soak > 1h, implementar renovação via `POST /auth/refresh` usando o
    refresh cookie.
- `lib/http.ts`: wrapper de `http.get/post` com `tags: { endpoint, name }`,
  checks padrão e registro de falhas.
- `lib/data.ts`: fixtures e IDs de condomínio/request obtidos em `setup()` ou
  via `SharedArray` de dataset, sem PII.

**Cenários**

| Cenário | Perfil | Alvo principal | Threshold inicial |
|---|---|---|---|
| `smoke` | 1 VU, 30s | `/health/live`, `/health/ready`, `GET /users/me`, `GET /condominium` | `http_req_failed < 1%`, `http_req_duration p95 < 500ms` |
| `load` | rampa 0→50 VUs, patamar 10min | mix 90% leitura (`/request`, `/request/:id`, `/condominium/:id/stats`, `/users/me`) + 10% escrita opcional | `failed < 1%`, `p95 < 800ms`, `checks > 99%` |
| `stress` | rampa 0→200 VUs até degradar | identificar joelho de latência/erros | sem gate rígido; registrar ponto de saturação |
| `soak` | 20 VUs, 2h (opcional) | vazamento de memória, pool de conexões, degradação | `failed < 1%`, memória estável |

Regras:

- **Padrão é leitura.** Cenário de escrita (`POST /request`) só roda com
  `LOAD_TEST_WRITE=true`, em ambiente dedicado, marcando descrições com
  `LOADTEST_<testid>` para limpeza posterior (script de cleanup com service
  role ou reset do banco de performance).
- Cada request recebe `tags: { endpoint: 'requests_list' }`; thresholds podem
  ser específicos por endpoint além do global.
- `handleSummary` grava `artifacts/reports/k6/<testid>/summary.json` e um
  resumo textual; opcionalmente HTML.
- Executar com `--tag testid=$TESTID` e
  `K6_PROMETHEUS_RW_LABELS=environment=performance` para separar execuções no
  Prometheus.

**Comando de execução (exemplo):**

```bash
K6_PROMETHEUS_RW_SERVER_URL=http://localhost:9090/api/v1/write \
K6_PROMETHEUS_RW_TREND_STATS=p(50),p(90),p(95),p(99),avg,max \
K6_PROMETHEUS_RW_STALE_MARKERS=true \
k6 run -o experimental-prometheus-rw \
  --tag testid="$TESTID" tests/load/k6/scenarios/load.ts
```

**Scripts npm propostos na raiz**

```json
{
  "test:load:typecheck": "tsc -p tests/load/k6/tsconfig.json --noEmit",
  "test:load:smoke": "node scripts/run-k6.mjs smoke",
  "test:load": "node scripts/run-k6.mjs load",
  "test:load:stress": "node scripts/run-k6.mjs stress",
  "observability:up": "docker compose -f docker-compose.yaml -f docker-compose.observability.yaml up -d prometheus grafana",
  "observability:down": "docker compose -f docker-compose.yaml -f docker-compose.observability.yaml down"
}
```

`scripts/run-k6.mjs` abstrai k6 local (`k6` no PATH) e Docker
(`grafana/k6`); em Linux/CI usa `--network host` e em Docker Desktop usa
`host.docker.internal`. Ele repassa `BASE_URL`, credenciais e variáveis
`K6_PROMETHEUS_RW_*`.

**Critério de aceite:** `npm run test:load:typecheck` passa; smoke executa e
produz summary; as métricas aparecem no Prometheus com o `testid` da execução e
o dashboard k6 as exibe.

## 9. Fase 4 — Dashboards, baseline e alertas

1. Rodar o baseline em ambiente de performance e registrar em
   `docs/operations/PERFORMANCE_BASELINE.md` (data, commit, infra, VUs,
   p50/p95/p99, RPS, erros, saturação). Ajustar thresholds a partir do baseline,
   não por chute.
2. Adicionar alert rules (`observability/prometheus/rules/api-alerts.yml`):
   - `CondoApiDown` (`up{job="condo-api"} == 0` por 1m);
   - `CondoApiHigh5xx` (proporção `5xx` > 2% por 5m);
   - `CondoApiHighP95` (p95 > 0,8s por 10m);
   - `CondoApiEventLoopLag` (lag > 100ms por 5m).
3. Configurar notificação no Grafana (e-mail/webhook) apenas se houver canal
   definido; caso contrário, manter as rules visíveis no Prometheus.

**Critério de aceite:** baseline documentado; alertas carregados
(`/alerts` no Prometheus); dashboard API mostra métricas reais da execução de
carga.

## 10. Fase 5 — CI

Criar `.github/workflows/performance.yml` com `workflow_dispatch` e `schedule`
(nightly), **não** em todo PR.

Fluxo do job:

1. `checkout` + action de setup existente (`.github/actions/setup`).
2. Subir Supabase local como no job `test` do `ci.yml` e exportar env.
3. `prisma:generate` + `prisma:migrate` + seed.
4. Buildar e iniciar a API em background com `METRICS_ENABLED=true`,
   `METRICS_TOKEN` e `THROTTLE_*` altos.
5. Iniciar Prometheus com `prometheus.ci.yml` e
   `--web.enable-remote-write-receiver`.
6. Rodar `k6` (smoke gate; load em dispatch manual) com remote write.
7. Upload de `artifacts/reports/k6/` e do summary como artifact.
8. O job falha se os thresholds do k6 falharem (exit code do k6).

Observações:

- Grafana não é necessário no CI; opcionalmente subir via compose para snapshot
  dos dashboards, mas aumenta tempo e recursos.
- Não usar credenciais de produção; usar usuários de carga efêmeros.
- Execuções agendadas devem usar ambiente de performance, não produção.

**Critério de aceite:** workflow manual roda smoke verde e publica artifacts;
uma execução com threshold violado falha de forma explícita.

## 11. Fase 6 — Documentação

1. Atualizar `docs/README.md` (índice de planos e seção de testes) apontando
   para este plano; após implementação, para o runbook.
2. Criar runbook em `docs/operations/LOAD_TESTING.md`: pré-requisitos, como
   subir a stack, executar cada cenário, interpretar dashboards, limpar dados e
   solucionar `429`/pool de conexões.
3. Registrar a decisão em ADR `docs/adr/0012-load-testing-and-observability.md`
   (k6 + Prometheus + Grafana, remote write, endpoint `/metrics` interno e
   política de não testar escrita em produção).
4. Adicionar seção curta no `README.md` raiz (comandos `observability:up`,
   `test:load:smoke`).

## 12. Verificação global

- [ ] `npm run test -w @condo-app/api` e `npm run typecheck` verdes.
- [ ] `npm run lint` verde.
- [ ] `/metrics` autenticado, com Cardinalidade controlada e sem rota `/metrics`
      auto-observada.
- [ ] Prometheus com `condo-api` `UP`; Grafana com dashboards provisionados.
- [ ] `npm run test:load:typecheck` e `test:load:smoke` verdes.
- [ ] Execução com threshold violado retorna exit code ≠ 0.
- [ ] Nenhuma métrica/credencial exposta publicamente; token e senhas fora do
      Git.
- [ ] Nenhum dado de produção afetado; cenários de escrita restritos a ambiente
      dedicado.

## 13. Riscos e mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| `experimental-prometheus-rw` deprecated na v3 | Quebra ao atualizar k6 | Pinar k6 v2.x; abrir tarefa de migração para `--out opentelemetry` + OTel Collector. |
| `ThrottlerGuard` global (3 req/s, 20/min) | `429` e teste inválido | Elevar `THROTTLE_*` no ambiente de performance; nunca em produção. |
| Limites de CPU/memória em homolog | Mede o limite, não a API | Override de performance sem limites baixos. |
| Esgotar conexões do Postgres/Supabase | Timeouts e resultados falsos | Pooler do Supabase, `connection_limit` explícito, monitorar `pg_stat_activity`; começar com poucas VUs. |
| Rate limit do GoTrue no login | Falhas de autenticação no setup | Login único em `setup()` + cookies compartilhados; refresh só quando necessário. |
| Cardinalidade de labels | Prometheus lento/caro | Rotas como `Controller.handler`, status numérico, sem IDs/usuários como label. |
| Exposição de `/metrics` | Vazamento de dados operacionais | Token, rede interna, sem porta pública; `METRICS_ENABLED=false` por padrão. |
| Poluição de dados por escrita | Dados de teste em ambiente real | Leitura como padrão; escrita opt-in com prefixo `LOADTEST_<testid>` e cleanup/reset. |
| Flakiness no CI | Falso negativo/positivo | Smoke curto; load manual/nightly; thresholds após baseline; artifacts para diagnóstico. |
| Docker Desktop + `--network host` | k6 não alcança API/Prometheus | Wrapper detecta plataforma e usa `host.docker.internal`/rede do compose. |

## 14. Ordem de execução sugerida

1. **Fase 1** — `/metrics` na API + testes unitários (independente da stack).
2. **Fase 2** — Prometheus/Grafana via compose + provisionamento.
3. **Fase 3** — suíte k6 (`smoke` primeiro, depois `load`; `stress`/`soak`
   opcionais) + scripts npm.
4. **Fase 4** — baseline, thresholds definitivos e alert rules.
5. **Fase 5** — workflow de CI manual/nightly.
6. **Fase 6** — runbook, ADR e atualização dos índices.

Estimativa de esforço (1 dev): Fase 1 ~1 dia; Fase 2 ~1 dia; Fase 3 ~2 dias;
Fase 4 ~1 dia; Fase 5 ~1 dia; Fase 6 ~0,5 dia. Total ~6–7 dias, podendo reduzir
com o dashboard oficial e adiando `stress`/`soak`.

## 15. Decisões pendentes

1. **Ambiente alvo:** Supabase local no CI + homolog dedicado para carga real,
   ou apenas local nesta primeira entrega?
2. **Cenários de escrita:** entram já (com cleanup) ou ficam para uma segunda
   fase? Recomendado: somente leitura no primeiro ciclo.
3. **Dashboard:** importar o oficial 19665 ou manter apenas o dashboard próprio
   mínimo?
4. **Transporte de métricas:** manter remote write na v2.x agora e migrar para
   OTel na v3, ou já iniciar com OTel Collector?
5. **Thresholds:** validar os valores iniciais (p95 500ms/800ms, erro < 1%)
   contra o baseline e a expectativa de produto.
6. **Alertas:** há canal (e-mail/Slack/webhook) para notificação ou apenas
   visualização no Prometheus/Grafana?
7. **Grafana em produção:** ficará apenas em ambiente de performance/homolog ou
   haverá instância compartilhada com autenticação?
