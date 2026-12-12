# Plano de Implementação — k6 + Prometheus + Grafana

Status: implementado (PR1–PR5); baseline pendente de medição
Última atualização: 2026-12-12
ADR: [`docs/adr/0012-k6-prometheus-grafana-load-testing.md`](../adr/0012-k6-prometheus-grafana-load-testing.md)
Plano de referência: [`docs/plans/LOAD_TESTING_K6_OBSERVABILITY_PLAN.md`](LOAD_TESTING_K6_OBSERVABILITY_PLAN.md)

---

## 1. Escopo

Entregar a solução aprovada no ADR-0012 em cinco PRs independentes e
reversíveis:

1. Métricas da API em `/metrics` (`prom-client`).
2. Stack Prometheus + Grafana em Compose, com provisionamento e dashboards.
3. Suíte de carga k6 em TypeScript, com cenários smoke/load/stress/soak.
4. Baseline, alertas e workflow de performance no CI.
5. Runbook, atualização de índices e documentação operacional.

Premissas:

- Node.js 22, Docker/Compose e Supabase local disponíveis.
- k6 executado por container `grafana/k6` (ou binário local no PATH).
- Ambiente de performance dedicado para carga real; **nunca** produção para
  cenários de escrita.
- O endpoint `/metrics` é interno, desabilitado por padrão e protegido por
  token.

Fora de escopo: migração imediata para OpenTelemetry, tracing, RUM, testes de
browser, alta disponibilidade do Prometheus/Grafana e execução de carga em todo
PR.

## 2. Versões e dependências

| Componente | Versão/ação | Observação |
|---|---|---|
| k6 | v2.x pinado; exemplo `grafana/k6:2.4.0` | v3 remove a saída remote write experimental; não atualizar sem migrar para OTel. |
| `@types/k6` | 2.x compatível com o k6 pinado | Apenas type-check; k6 remove os tipos em runtime. |
| `prom-client` | versão estável atual (v15+) | Dependência de produção da API. |
| Prometheus | v3.x estável (pin exato no Compose) | Precisa de `--web.enable-remote-write-receiver`. |
| Grafana | v12.x estável (pin exato no Compose) | Provisionamento por arquivos. |
| node-exporter/cadvisor | opcional | Métricas de host/containers. |

Comandos de instalação (executar na implementação, não agora):

```bash
npm install -w @condo-app/api prom-client
npm install -D @types/k6@^2.3.1
```

## 3. Visão dos PRs

| PR | Entrega | Depende de | Critério de merge |
|---|---|---|---|
| PR1 | `/metrics` na API + testes | — | Unitários, typecheck e lint verdes; endpoint autenticado responde |
| PR2 | Compose + Prometheus + Grafana | PR1 | Targets `UP`; dashboards provisionados |
| PR3 | Suíte k6 + scripts npm | PR1/PR2 | Typecheck + smoke verde; métricas com `testid` no Prometheus |
| PR4 | Baseline + alertas + CI | PR3 | Workflow manual/nightly verde; threshold falha o job |
| PR5 | Runbook + docs | PR1–PR4 | Documentação indexada e reproducível |

Cada PR deve ser pequeno o suficiente para revisão e não deve habilitar
`METRICS_ENABLED=true` em produção sem token configurado.

---

## 4. PR1 — Instrumentação da API

### 4.1 Arquivos

```text
apps/api/src/modules/metrics/
├── metrics.module.ts
├── metrics.service.ts
├── metrics.controller.ts
├── metrics-token.guard.ts
├── http-metrics.interceptor.ts
├── metrics.service.spec.ts
├── metrics.controller.spec.ts
├── metrics-token.guard.spec.ts
└── http-metrics.interceptor.spec.ts
```

Alterações:

- `apps/api/src/app.module.ts`: importar `MetricsModule`.
- `apps/api/.env.example`: documentar `METRICS_ENABLED`, `METRICS_TOKEN` e
  `METRICS_PREFIX`.
- `docker-compose.prod.yaml` e `docker-compose.homolog.yaml`: repassar as
  variáveis (valores padrão seguros).

### 4.2 Implementação — `metrics.service.ts`

Criar um `Registry` próprio para evitar conflito em testes e registrar:

- métricas default do Node (`process_*`, `nodejs_*`);
- contador, histograma e gauge HTTP com prefixo configurável.

```ts
import { Injectable } from '@nestjs/common';
import {
  collectDefaultMetrics,
  Counter,
  Gauge,
  Histogram,
  Registry,
} from 'prom-client';

@Injectable()
export class MetricsService {
  readonly registry = new Registry();
  private readonly prefix = process.env.METRICS_PREFIX ?? 'condo_api_';

  readonly httpRequestsTotal = new Counter({
    name: `${this.prefix}http_requests_total`,
    help: 'Total de requisições HTTP',
    labelNames: ['method', 'route', 'status_code'] as const,
    registers: [this.registry],
  });

  readonly httpRequestDuration = new Histogram({
    name: `${this.prefix}http_request_duration_seconds`,
    help: 'Duração das requisições HTTP em segundos',
    labelNames: ['method', 'route', 'status_code'] as const,
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [this.registry],
  });

  readonly httpRequestsInFlight = new Gauge({
    name: `${this.prefix}http_requests_in_flight`,
    help: 'Requisições HTTP em andamento',
    registers: [this.registry],
  });

  constructor() {
    collectDefaultMetrics({ register: this.registry });
  }

  get contentType(): string {
    return this.registry.contentType;
  }

  metrics(): Promise<string> {
    return this.registry.metrics();
  }
}
```

> Não aplicar `prefix` às métricas default; `collectDefaultMetrics` já usa
> nomes canônicos (`process_cpu_seconds_total`,
> `nodejs_eventloop_lag_p99_seconds`, etc.).

### 4.3 Implementação — `http-metrics.interceptor.ts`

```ts
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, catchError, finalize, tap, throwError } from 'rxjs';
import { MetricsService } from './metrics.service';

@Injectable()
export class HttpMetricsInterceptor implements NestInterceptor {
  constructor(private readonly metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();

    if (req.path === '/metrics') {
      return next.handle();
    }

    const route = `${context.getClass().name}.${context.getHandler().name}`;
    const start = process.hrtime.bigint();
    this.metrics.httpRequestsInFlight.inc();

    const record = (statusCode: number) => {
      const seconds = Number(process.hrtime.bigint() - start) / 1e9;
      const labels = {
        method: req.method,
        route,
        status_code: String(statusCode),
      };
      this.metrics.httpRequestsTotal.inc(labels);
      this.metrics.httpRequestDuration.observe(labels, seconds);
    };

    return next.handle().pipe(
      tap(() => record(res.statusCode)),
      catchError((error) => {
        const status =
          typeof error?.getStatus === 'function' ? error.getStatus() : 500;
        record(status);
        return throwError(() => error);
      }),
      finalize(() => this.metrics.httpRequestsInFlight.dec()),
    );
  }
}
```

Regras:

- `route` é `Controller.handler`, não a URL crua; evita cardinalidade por `:id`.
- `status_code` é numérico em string, limitado ao conjunto de respostas.
- A própria rota `/metrics` não é observada.
- `finalize` garante a decrementação do gauge mesmo em erro.

### 4.4 Implementação — guard e controller

```ts
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';

@Injectable()
export class MetricsTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (process.env.METRICS_ENABLED !== 'true') {
      throw new NotFoundException();
    }

    const expected = process.env.METRICS_TOKEN;
    if (!expected) {
      throw new NotFoundException();
    }

    const req = context.switchToHttp().getRequest<Request>();
    const header = req.headers.authorization ?? '';
    const supplied = header.startsWith('Bearer ') ? header.slice(7) : '';
    const suppliedBuffer = Buffer.from(supplied);
    const expectedBuffer = Buffer.from(expected);

    if (
      suppliedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(suppliedBuffer, expectedBuffer)
    ) {
      throw new UnauthorizedException();
    }

    return true;
  }
}
```

```ts
import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { MetricsService } from './metrics.service';
import { MetricsTokenGuard } from './metrics-token.guard';

@ApiExcludeController()
@SkipThrottle({ short: true, long: true })
@UseGuards(MetricsTokenGuard)
@Controller('metrics')
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  async getMetrics(@Res({ passthrough: true }) res: Response): Promise<string> {
    res.setHeader('Content-Type', this.metrics.contentType);
    return this.metrics.metrics();
  }
}
```

`@SkipThrottle({ short: true, long: true })` é obrigatório: o `ThrottlerGuard`
global usa os throttlers nomeados `short`/`long` e bloquearia o scrape do
Prometheus. O `@SkipThrottle()` sem nomes só desativa o throttler `default`.

### 4.5 Implementação — `metrics.module.ts` e `app.module.ts`

```ts
import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { HttpMetricsInterceptor } from './http-metrics.interceptor';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';
import { MetricsTokenGuard } from './metrics-token.guard';

@Module({
  controllers: [MetricsController],
  providers: [
    MetricsService,
    MetricsTokenGuard,
    { provide: APP_INTERCEPTOR, useClass: HttpMetricsInterceptor },
  ],
})
export class MetricsModule {}
```

Em `app.module.ts`, adicionar `MetricsModule` ao array `imports` (antes ou
depois dos módulos de domínio; não há dependência circular).

### 4.6 Variáveis de ambiente

Adicionar em `apps/api/.env.example`:

```dotenv
# Métricas Prometheus (endpoint interno)
METRICS_ENABLED=false
METRICS_TOKEN=
# METRICS_PREFIX=condo_api_
```

Nos composes:

- `docker-compose.prod.yaml`: `METRICS_ENABLED: ${METRICS_ENABLED:-false}` e
  `METRICS_TOKEN: ${METRICS_TOKEN:-}`.
- `docker-compose.homolog.yaml`: mesmas variáveis, com `METRICS_ENABLED`
  controlado pelo ambiente.
- O override de observabilidade (PR2) define `METRICS_ENABLED=true` para a
  stack local/performance.

### 4.7 Testes unitários

| Arquivo | Casos mínimos |
|---|---|
| `metrics.service.spec.ts` | registra métricas default; nomes/tipos esperados; `contentType` |
| `metrics-token.guard.spec.ts` | desabilitado → 404; sem token → 404/401; token inválido → 401; token válido → true |
| `http-metrics.interceptor.spec.ts` | sucesso incrementa contador/histograma; erro registra status e decrementa in-flight; `/metrics` ignorado |
| `metrics.controller.spec.ts` | retorna string do registry e define content type |

Usar `@nestjs/testing` e um `ExecutionContext` mockado para o interceptor.
Instanciar um `MetricsService` novo por teste para evitar registro duplicado.

### 4.8 Verificação do PR1

```bash
npm run -w @condo-app/api test
npm run -w @condo-app/api typecheck
npm run lint
```

Com a API local:

```bash
METRICS_ENABLED=true METRICS_TOKEN=dev-token npm run dev -w @condo-app/api

curl -i -H 'Authorization: Bearer dev-token' http://localhost:3000/metrics
curl -i http://localhost:3000/metrics # 401
METRICS_ENABLED=false npm run dev -w @condo-app/api
curl -i http://localhost:3000/metrics # 404
```

Esperado no `200`: `process_cpu_seconds_total`, `nodejs_eventloop_lag_*` e
`condo_api_http_requests_total`/`condo_api_http_request_duration_seconds_*`.

---

## 5. PR2 — Stack Prometheus + Grafana

### 5.1 Arquivos

```text
docker-compose.observability.yaml
observability/
├── .env.example
├── prometheus/
│   ├── prometheus.yml
│   ├── prometheus.host.yml
│   ├── prometheus.ci.yml
│   ├── prometheus.host-metrics.yml
│   ├── rules/api-alerts.yml
│   └── metrics-token          # gitignored, gerado localmente
└── grafana/
    ├── provisioning/datasources/prometheus.yml
    ├── provisioning/dashboards/dashboards.yml
    └── dashboards/
        ├── k6-load-test.json
        └── api-overview.json
```

Adicionar ao `.gitignore`:

```gitignore
observability/prometheus/metrics-token
observability/grafana/data/
artifacts/reports/k6/
```

### 5.2 `docker-compose.observability.yaml`

Uso explícito, nunca incluído no fluxo de produção:

```yaml
services:
  api:
    environment:
      METRICS_ENABLED: ${METRICS_ENABLED:-true}
      METRICS_TOKEN: ${METRICS_TOKEN:?Defina METRICS_TOKEN}

  prometheus:
    image: ${PROMETHEUS_IMAGE:-prom/prometheus:v3.5.0}
    container_name: condo_prometheus
    command:
      - --config.file=/etc/prometheus/prometheus.yml
      - --web.enable-remote-write-receiver
      - --storage.tsdb.retention.time=${PROMETHEUS_RETENTION:-15d}
    volumes:
      - ${PROMETHEUS_CONFIG:-./observability/prometheus/prometheus.yml}:/etc/prometheus/prometheus.yml:ro
      - ./observability/prometheus/rules:/etc/prometheus/rules:ro
      - ./observability/prometheus/metrics-token:/etc/prometheus/metrics-token:ro
      - prometheus_data:/prometheus
    ports:
      - '127.0.0.1:9090:9090'

  grafana:
    image: ${GRAFANA_IMAGE:-grafana/grafana:12.2.0}
    container_name: condo_grafana
    environment:
      GF_SECURITY_ADMIN_USER: ${GRAFANA_ADMIN_USER:-admin}
      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_ADMIN_PASSWORD:?Defina GRAFANA_ADMIN_PASSWORD}
      GF_USERS_ALLOW_SIGN_UP: 'false'
    volumes:
      - grafana_data:/var/lib/grafana
      - ./observability/grafana/provisioning:/etc/grafana/provisioning:ro
      - ./observability/grafana/dashboards:/var/lib/grafana/dashboards:ro
    ports:
      - '127.0.0.1:3002:3000'
    depends_on:
      - prometheus

  node-exporter:
    image: ${NODE_EXPORTER_IMAGE:-prom/node-exporter:latest}
    profiles: ['host-metrics']
    command:
      - --path.procfs=/host/proc
      - --path.sysfs=/host/sys
      - --path.rootfs=/host
    volumes:
      - /proc:/host/proc:ro
      - /sys:/host/sys:ro
      - /:/host:ro
    pid: host

  cadvisor:
    image: ${CADVISOR_IMAGE:-gcr.io/cadvisor/cadvisor:latest}
    profiles: ['host-metrics']
    volumes:
      - /:/rootfs:ro
      - /var/run:/var/run:ro
      - /sys:/sys:ro
      - /var/lib/docker/:/var/lib/docker:ro
    privileged: true

volumes:
  prometheus_data:
  grafana_data:
```

> Ajustar as tags exatas para a versão estável no momento da implementação e
> registrar no PR. `latest` só é aceitável em exporters opcionais.

### 5.3 Configuração do Prometheus

`observability/prometheus/prometheus.yml` (API no Compose):

```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s
  external_labels:
    environment: performance

rule_files:
  - /etc/prometheus/rules/*.yml

scrape_configs:
  - job_name: condo-api
    metrics_path: /metrics
    authorization:
      type: Bearer
      credentials_file: /etc/prometheus/metrics-token
    static_configs:
      - targets: ['api:3000']

  - job_name: prometheus
    static_configs:
      - targets: ['localhost:9090']
```

`observability/prometheus/prometheus.host.yml` (API fora do Compose): mesmo
conteúdo, com `targets: ['host.docker.internal:3000']` e `extra_hosts` no
serviço `prometheus`:

```yaml
    extra_hosts:
      - 'host.docker.internal:host-gateway'
```

`observability/prometheus/prometheus.ci.yml`: targets em `localhost:3000` e
`localhost:9090`; usado no workflow com `--network host`.

### 5.4 Provisionamento do Grafana

`observability/grafana/provisioning/datasources/prometheus.yml`:

```yaml
apiVersion: 1

datasources:
  - name: Prometheus
    type: prometheus
    access: proxy
    url: http://prometheus:9090
    isDefault: true
    editable: false
```

`observability/grafana/provisioning/dashboards/dashboards.yml`:

```yaml
apiVersion: 1

providers:
  - name: condo-app
    orgId: 1
    folder: Condo
    type: file
    disableDeletion: true
    options:
      path: /var/lib/grafana/dashboards
```

### 5.5 Dashboards

**`api-overview.json`** — painéis e queries:

| Painel | PromQL |
|---|---|
| Requisições/s por rota | `sum by (route) (rate(condo_api_http_requests_total[5m]))` |
| Erros 5xx (%) | `sum(rate(condo_api_http_requests_total{status_code=~"5.."}[5m])) / clamp_min(sum(rate(condo_api_http_requests_total[5m])), 0.000001)` |
| p95 por rota | `histogram_quantile(0.95, sum by (le, route) (rate(condo_api_http_request_duration_seconds_bucket[5m])))` |
| Em andamento | `condo_api_http_requests_in_flight` |
| Event loop lag p99 | `nodejs_eventloop_lag_p99_seconds` |
| CPU | `rate(process_cpu_seconds_total[5m])` |
| Memória residente | `process_resident_memory_bytes` |
| Target | `up{job="condo-api"}` |

**`k6-load-test.json`** — variável `testid` (`label_values(k6_http_reqs_total,
testid)`) e painéis:

| Painel | PromQL |
|---|---|
| VUs | `k6_vus{testid="$testid"}` |
| RPS | `sum(rate(k6_http_reqs_total{testid="$testid"}[1m]))` |
| Falhas | `k6_http_req_failed_rate{testid="$testid"}` |
| p50/p95/p99 | `k6_http_req_duration_p50/p95/p99{testid="$testid"}` |
| Checks | `k6_checks_rate{testid="$testid"}` |
| Iterações | `rate(k6_iterations_total{testid="$testid"}[1m])` |
| Tráfego | `rate(k6_data_received_total{...}[1m])` / `k6_data_sent_total` |

Alternativa: importar o dashboard oficial **19665 (k6 Prometheus)** e
commitar o JSON com atribuição, mantendo o próprio `api-overview.json`.

### 5.6 Geração do token e subida

```bash
export METRICS_TOKEN="$(openssl rand -hex 32)"
printf '%s' "$METRICS_TOKEN" > observability/prometheus/metrics-token
chmod 644 observability/prometheus/metrics-token

cp observability/.env.example observability/.env
# preencher GRAFANA_ADMIN_PASSWORD

docker compose -f docker-compose.yaml -f docker-compose.observability.yaml \
  up -d prometheus grafana
```

Para API no host (fora do Compose):

```bash
PROMETHEUS_CONFIG=./observability/prometheus/prometheus.host.yml \
docker compose -f docker-compose.yaml -f docker-compose.observability.yaml \
  up -d prometheus grafana
```

### 5.7 Verificação do PR2

- `http://localhost:9090/targets`: job `condo-api` `UP`.
- `http://localhost:3002`: datasource Prometheus e dashboards provisionados.
- `curl -H "Authorization: Bearer $METRICS_TOKEN" localhost:3000/metrics`.
- Alertas carregados em `http://localhost:9090/alerts` (após PR4).

---

## 6. PR3 — Suíte k6

### 6.1 Estrutura

```text
tests/load/k6/
├── lib/
│   ├── config.ts
│   ├── auth.ts
│   ├── http.ts
│   └── summary.ts
├── scenarios/
│   ├── smoke.ts
│   ├── load.ts
│   ├── stress.ts
│   └── soak.ts
├── tsconfig.json
└── README.md
```

Não colocar esses arquivos em `apps/api/test`: o `tsconfig` da API, o Jest e o
classificador de testes e2e não devem capturá-los.

### 6.2 `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022"],
    "types": ["k6"],
    "strict": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "skipLibCheck": true
  },
  "include": ["**/*.ts"]
}
```

> k6 não resolve aliases de `tsconfig`; imports locais devem incluir `.ts`
> (ex.: `import { loadConfig } from '../lib/config.ts'`).

### 6.3 `lib/config.ts`

```ts
export interface LoadConfig {
  baseUrl: string;
  email: string;
  password: string;
  testId: string;
  remoteWriteUrl: string;
}

export function loadConfig(): LoadConfig {
  const baseUrl = __ENV.BASE_URL ?? 'http://localhost:3000';
  const email = __ENV.LOAD_TEST_EMAIL;
  const password = __ENV.LOAD_TEST_PASSWORD;
  const testId = __ENV.TEST_ID;

  if (!email || !password) {
    throw new Error('Defina LOAD_TEST_EMAIL e LOAD_TEST_PASSWORD');
  }
  if (!testId) {
    throw new Error('Defina TEST_ID (gerado pelo scripts/run-k6.mjs)');
  }

  return {
    baseUrl,
    email,
    password,
    testId,
    remoteWriteUrl:
      __ENV.K6_PROMETHEUS_RW_SERVER_URL ??
      'http://localhost:9090/api/v1/write',
  };
}

export const commonThresholds = {
  http_req_failed: ['rate<0.01'],
  http_req_duration: ['p(95)<500'],
};
```

### 6.4 `lib/auth.ts`

Responsabilidades:

- `POST /auth/login` uma única vez em `setup()`;
- extrair `auth-token` e `auth-refresh-token` de `res.cookies`;
- devolver sessão serializável para as VUs;
- aplicar cookies no jar por VU.

```ts
import { check } from 'k6';
import http from 'k6/http';
import { loadConfig } from './config.ts';

export interface Session {
  accessToken: string;
  refreshToken?: string;
  condominiumId?: string;
  requestId?: string;
}

export function setup(): Session {
  const cfg = loadConfig();
  const login = http.post(
    `${cfg.baseUrl}/auth/login`,
    JSON.stringify({ email: cfg.email, password: cfg.password }),
    { headers: { 'Content-Type': 'application/json' }, tags: { endpoint: 'auth_login' } },
  );

  check(login, { 'login 200': (r) => r.status === 200 });

  const accessToken = login.cookies['auth-token']?.[0]?.value;
  const refreshToken = login.cookies['auth-refresh-token']?.[0]?.value;
  if (!accessToken) {
    throw new Error('Login não retornou cookie auth-token');
  }

  const condos = http.get(`${cfg.baseUrl}/users/me/condominiums`, {
    tags: { endpoint: 'me_condominiums' },
  });
  const condominiumId = condos.status === 200 ? condos.json<any[]>()?.[0]?.condominiumId : undefined;

  const requests = http.get(`${cfg.baseUrl}/request`, {
    tags: { endpoint: 'request_list' },
  });
  const requestId = requests.status === 200 ? requests.json<any[]>()?.[0]?.id : undefined;

  return { accessToken, refreshToken, condominiumId, requestId };
}

export function applySession(session: Session, baseUrl: string): void {
  const jar = http.cookieJar();
  jar.set(baseUrl, 'auth-token', session.accessToken);
  if (session.refreshToken) {
    jar.set(baseUrl, 'auth-refresh-token', session.refreshToken);
  }
}
```

> O login fica no `setup()` para evitar rate limit do GoTrue. Para soak acima de
> 1h, adicionar renovação com `POST /auth/refresh` antes da expiração do access
> token.

### 6.5 `lib/http.ts` e `lib/summary.ts`

- `http.ts`: wrappers `get(path, tags)`/`post(path, body, tags)` que aplicam
  `BASE_URL`, `tags: { endpoint }` e checks comuns.
- `summary.ts`: `handleSummary` gravando
  `artifacts/reports/k6/<TEST_ID>/summary.json`.

```ts
export function handleSummary(data: any) {
  const testId = __ENV.TEST_ID ?? 'local';
  const dir = __ENV.SUMMARY_DIR ?? `artifacts/reports/k6/${testId}`;
  return {
    [`${dir}/summary.json`]: JSON.stringify(data, null, 2),
  };
}
```

> Tipar `data` com o tipo de `handleSummary` do `@types/k6` na implementação; o
> wrapper cria o diretório de destino (`SUMMARY_DIR`) antes da execução.

### 6.6 Cenários

| Arquivo | Options | Fluxo |
|---|---|---|
| `smoke.ts` | 1 VU, 30s | `health/live`, `health/ready`, `users/me`, `condominium`, `request` |
| `load.ts` | rampa 0→50 VUs, 1m; patamar 10m; down 1m | 90% leituras; escrita só com `LOAD_TEST_WRITE=true` |
| `stress.ts` | rampa até 200 VUs | leitura; registrar ponto de saturação |
| `soak.ts` | 20 VUs, 2h | leitura; observar memória/pool |

`smoke.ts` (esqueleto):

```ts
import { check, sleep } from 'k6';
import http from 'k6/http';
import { applySession, setup as authSetup } from '../lib/auth.ts';
import type { Session } from '../lib/auth.ts';
import { commonThresholds, loadConfig } from '../lib/config.ts';

export const options = {
  vus: 1,
  duration: '30s',
  thresholds: {
    ...commonThresholds,
    checks: ['rate>0.99'],
    'http_req_duration{endpoint:health_ready}': ['p(95)<300'],
  },
};

export function setup(): Session {
  return authSetup();
}

export default function (session: Session) {
  const cfg = loadConfig();
  applySession(session, cfg.baseUrl);

  const endpoints: Array<[string, string]> = [
    ['health_live', '/health/live'],
    ['health_ready', '/health/ready'],
    ['users_me', '/users/me'],
    ['condominium_list', '/condominium'],
    ['request_list', '/request'],
  ];

  for (const [endpoint, path] of endpoints) {
    const res = http.get(`${cfg.baseUrl}${path}`, { tags: { endpoint } });
    check(res, { [`${endpoint} 2xx`]: (r) => r.status >= 200 && r.status < 300 });
  }

  sleep(1);
}
```

`load.ts` (esqueleto):

```ts
export const options = {
  scenarios: {
    read_load: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '1m', target: 50 },
        { duration: '10m', target: 50 },
        { duration: '1m', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800'],
    checks: ['rate>0.99'],
  },
};
```

No fluxo autenticado:

1. `GET /users/me`
2. `GET /condominium`
3. `GET /request`
4. `GET /request/:id` (se `session.requestId`)
5. `GET /condominium/:id/stats` (se `session.condominiumId`)
6. `sleep(0.5–1.5)` aleatório.

Escrita (`LOAD_TEST_WRITE=true`) usa `POST /request` com título/descrição
prefixados por `LOADTEST_<testid>` e `condominiumId` da sessão. Limpeza por SQL
com service role ou reset do banco de performance; nunca em produção.

### 6.7 `scripts/run-k6.mjs`

Responsabilidades:

- validar variáveis obrigatórias (`LOAD_TEST_EMAIL`, `LOAD_TEST_PASSWORD`);
- gerar `TEST_ID` (`<scenario>-<timestamp>-<random>`) se ausente;
- criar `artifacts/reports/k6/<TEST_ID>`;
- usar binário `k6` se existir; senão container `grafana/k6:2.4.0`;
- passar `BASE_URL`, `TEST_ID`, credenciais e `K6_PROMETHEUS_RW_*`;
- repassar `--out experimental-prometheus-rw --tag testid=<TEST_ID>`;
- preservar o exit code do k6 (gate de threshold).

Em Linux/CI, usar `--network host`. Em Docker Desktop, usar
`host.docker.internal` e `--add-host=host.docker.internal:host-gateway`.
Montar `tests/load/k6` como `/scripts:ro` e o diretório de reports como
`/reports`.

### 6.8 Scripts npm

```json
{
  "test:load:typecheck": "tsc -p tests/load/k6/tsconfig.json --noEmit",
  "test:load:smoke": "node scripts/run-k6.mjs smoke",
  "test:load": "node scripts/run-k6.mjs load",
  "test:load:stress": "node scripts/run-k6.mjs stress",
  "test:load:soak": "node scripts/run-k6.mjs soak",
  "observability:up": "docker compose -f docker-compose.yaml -f docker-compose.observability.yaml up -d prometheus grafana",
  "observability:down": "docker compose -f docker-compose.yaml -f docker-compose.observability.yaml down"
}
```

### 6.9 Verificação do PR3

```bash
npm run test:load:typecheck
npm run test:load:smoke
```

Esperado:

- smoke com thresholds verdes e exit code 0;
- `summary.json` em `artifacts/reports/k6/<testid>/`;
- séries `k6_*{testid="<testid>"}` no Prometheus;
- dashboard k6 com dados da execução.

---

## 7. PR4 — Baseline, alertas e CI

### 7.1 Baseline

Procedimento:

1. Subir ambiente de performance sem limites baixos de CPU/memória e com
   `THROTTLE_*` elevado.
2. Executar `smoke` 3 vezes; depois `load` 3 vezes com 10/30/50 VUs.
3. Registrar em `docs/operations/PERFORMANCE_BASELINE.md`: data, commit,
   infraestrutura, VUs, RPS, p50/p95/p99, taxa de erro, saturação, conexões do
   banco.
4. Ajustar thresholds do k6 com base no baseline (não usar valores fixos sem
   medição).

### 7.2 Alert rules

`observability/prometheus/rules/api-alerts.yml`:

```yaml
groups:
  - name: condo-api
    rules:
      - alert: CondoApiDown
        expr: up{job="condo-api"} == 0
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: 'API fora do ar'

      - alert: CondoApiHigh5xx
        expr: |
          sum(rate(condo_api_http_requests_total{status_code=~"5.."}[5m]))
          /
          clamp_min(sum(rate(condo_api_http_requests_total[5m])), 0.000001)
          > 0.02
        for: 5m
        labels:
          severity: warning

      - alert: CondoApiHighP95
        expr: |
          histogram_quantile(
            0.95,
            sum by (le) (rate(condo_api_http_request_duration_seconds_bucket[5m]))
          ) > 0.8
        for: 10m
        labels:
          severity: warning

      - alert: CondoApiEventLoopLag
        expr: nodejs_eventloop_lag_p99_seconds > 0.1
        for: 5m
        labels:
          severity: warning
```

### 7.3 Workflow `.github/workflows/performance.yml`

Disparadores: `workflow_dispatch` e `schedule` (nightly). Não rodar em todo PR.

Etapas:

1. `actions/checkout@v4` + `./.github/actions/setup`.
2. Subir Supabase local como no job `test` do `ci.yml` e exportar env
   (`DATABASE_URL`, `SUPABASE_*`, `E2E_ALLOW_LOCAL_DB=true`).
3. `npm run -w @condo-app/api prisma:generate` e `prisma:migrate`; seed.
4. Criar `observability/prometheus/metrics-token` a partir de
   `METRICS_TOKEN` (secret/gerado no job).
5. Buildar e iniciar a API em background:
   `npm run -w @condo-app/api build && npm run -w @condo-app/api start:prod &`
   com `PORT=3000`, `METRICS_ENABLED=true`, `THROTTLE_SHORT_LIMIT=1000000`,
   `THROTTLE_LONG_LIMIT=1000000`, `STORAGE_DRIVER=local`.
6. Aguardar `GET /health/live` com loop e timeout.
7. Iniciar Prometheus:
   `docker run -d --name prometheus --network host -v "$PWD/observability/prometheus/prometheus.ci.yml:/etc/prometheus/prometheus.yml:ro" -v "$PWD/observability/prometheus/metrics-token:/etc/prometheus/metrics-token:ro" prom/prometheus:v3.5.0 --config.file=/etc/prometheus/prometheus.yml --web.enable-remote-write-receiver`.
8. Executar k6 smoke (gate) e, em dispatch manual, load/stress:
   `docker run --rm --network host -v "$PWD/tests/load/k6:/scripts:ro" -v "$PWD/artifacts/reports/k6:/reports" ... grafana/k6:2.4.0 run -o experimental-prometheus-rw ...`.
9. Upload de `artifacts/reports/k6/` com `if: always()`.
10. O job falha se o k6 falhar thresholds (exit code).

Cuidados:

- Não usar credenciais de produção; criar usuários de carga efêmeros no seed do
  job.
- Ajustar timeout do job para o tempo do cenário + setup.
- Garantir permissão de escrita no diretório montado (container k6 pode rodar
  como usuário não-root; usar `--user` ou diretório com permissão adequada).
- Grafana não é necessário no CI.

### 7.4 Verificação do PR4

- `workflow_dispatch` com smoke verde e artifacts publicados.
- Execução forçada com threshold violado falha o job.
- `PERFORMANCE_BASELINE.md` preenchido.

---

## 8. PR5 — Runbook e documentação

Criar `docs/operations/LOAD_TESTING.md` com:

- pré-requisitos e versões;
- como gerar token e subir Prometheus/Grafana;
- como executar smoke/load/stress/soak;
- como interpretar dashboards e métricas;
- como limpar dados de escrita (`LOADTEST_<testid>`) no ambiente de
  performance;
- troubleshooting: `429`, pool de conexões, token inválido, k6 sem acesso ao
  Prometheus, permissões de volume;
- política: nunca rodar escrita em produção.

Atualizar:

- `docs/README.md` (índice de planos, ADR 0012 e runbook);
- `README.md` raiz (comandos `observability:up`, `test:load:smoke`);
- plano original com link para este documento de implementação.

---

## 9. Matriz de verificação

| Verificação | Comando | Esperado |
|---|---|---|
| Unitários da API | `npm run -w @condo-app/api test` | verdes |
| Typecheck API | `npm run -w @condo-app/api typecheck` | sem erros |
| Lint | `npm run lint` | sem erros |
| Typecheck k6 | `npm run test:load:typecheck` | sem erros |
| `/metrics` com token | `curl -H "Authorization: Bearer $METRICS_TOKEN" .../metrics` | 200 + séries |
| `/metrics` sem token | `curl .../metrics` | 401 |
| `/metrics` desabilitado | `METRICS_ENABLED=false` | 404 |
| Prometheus | `http://localhost:9090/targets` | `condo-api` UP |
| Grafana | `http://localhost:3002` | datasource + dashboards |
| Smoke k6 | `npm run test:load:smoke` | exit 0 + summary |
| Load k6 | `npm run test:load` | thresholds conforme baseline |
| CI | workflow manual/nightly | artifacts + gate |

## 10. Rollout e rollback

- **Rollout:** PR1 (métricas desabilitadas por padrão) → PR2 (stack isolada) →
  PR3 (smoke) → PR4 (CI/baseline) → PR5 (docs). Habilitar `METRICS_ENABLED=true`
  primeiro em homolog/performance; produção só após validação e com token.
- **Rollback:** `METRICS_ENABLED=false` desativa o endpoint sem remover código;
  `observability:down` derruba a stack; os PRs são independentes e podem ser
  revertidos isoladamente. Nenhum cenário de carga roda automaticamente em
  produção.

## 11. Riscos específicos da implementação

| Risco | Mitigação |
|---|---|
| Duplicar registro de métricas em testes | `Registry` por instância de `MetricsService` |
| Cardinalidade por rota | label `Controller.handler`, não URL |
| Token em arquivo versionado | `.gitignore` + geração por script/CI |
| Prometheus não alcança API no host | usar `prometheus.host.yml` + `host.docker.internal` |
| k6 não escreve no volume | criar diretório antes e ajustar `--user`/permissões |
| k6 v3 quebrar remote write | pin v2.x + tarefa de migração OTel |
| Thresholds irreais | baseline antes de fixar valores |
| Dados de escrita em ambiente errado | flag explícita, prefixo `LOADTEST_` e cleanup |
| `429` mascarar performance | `THROTTLE_*` alto no ambiente de performance |

## 12. Definição de pronto

- [ ] PR1–PR5 mergeados, cada um com seus testes verdes.
- [ ] `/metrics` interno, autenticado e documentado.
- [ ] Prometheus coletando API e k6; Grafana com dashboards provisionados.
- [ ] Smoke e load reproduzíveis via scripts npm.
- [ ] Baseline registrado e thresholds calibrados.
- [ ] Workflow de performance manual/nightly com gate e artifacts.
- [ ] Runbook publicado e índices atualizados.
- [ ] Nenhuma credencial, token ou dado de produção no repositório.
