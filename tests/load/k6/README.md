# Load tests (k6)

Suíte de carga da API. Os cenários usam o binário local `k6` quando disponível
ou o container `grafana/k6:2.4.0`.

## Pré-requisitos

- API rodando e acessível em `BASE_URL` (padrão `http://localhost:3000`).
- Usuário de carga válido com e-mail confirmado e vínculo ativo.
- Prometheus com remote write receiver para `experimental-prometheus-rw`
  (`docker-compose.observability.yaml`).
- `LOAD_TEST_EMAIL` e `LOAD_TEST_PASSWORD` exportados.

Nunca use credenciais de produção. Cenários de escrita são opt-in e exigem
ambiente de performance dedicado.

## Execução

```bash
export LOAD_TEST_EMAIL='sindico@condo.app'
export LOAD_TEST_PASSWORD='SenhaSegura123'

npm run test:load:typecheck
npm run test:load:smoke
npm run test:load
npm run test:load:stress
npm run test:load:soak
```

Variáveis úteis:

| Variável                      | Efeito                                            |
| ----------------------------- | ------------------------------------------------- |
| `BASE_URL`                    | URL da API                                        |
| `TEST_ID`                     | ID da execução; gerado automaticamente se ausente |
| `LOAD_TEST_WRITE=true`        | Habilita escrita no cenário `load`                |
| `LOAD_TEST_VUS`               | VUs no patamar do cenário `load` (1–200; padrão 50) |
| `K6_NO_PROMETHEUS=true`       | Não envia métricas ao Prometheus                  |
| `K6_PROMETHEUS_RW_SERVER_URL` | URL de remote write                               |
| `K6_IMAGE`                    | Imagem k6 alternativa                             |
| `K6_DOCKER_NETWORK`           | `host` ou `default` no Docker                     |
| `K6_BIN`                      | Caminho para um binário k6 específico             |

Cada execução grava `artifacts/reports/k6/<testid>/summary.json` e envia as
séries `k6_*{testid="<testid>"}` ao Prometheus.

## Segurança

- `load` só escreve com `LOAD_TEST_WRITE=true`, usando títulos
  `LOADTEST_<testid>-...`.
- `stress` e `soak` são somente leitura.
- Nunca rode cenários de escrita contra produção.
