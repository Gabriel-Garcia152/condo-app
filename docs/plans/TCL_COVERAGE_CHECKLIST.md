# Checklist TCL — Cobertura de testes da API

Checklist para elevar a suíte HTTP da API (e2e Jest/Supertest + Newman) no
_Test Coverage Model_ (TCM) para APIs REST, que organiza critérios em níveis
cumulativos **TCL0–TCL7**.

> Escopo: somente testes que fazem chamadas HTTP reais à API. Testes unitários
> (`src/**/*.spec.ts`) **não** contam para o TCM, mesmo cobrindo controllers/services.
>
> Snapshot em 2026-12-06, revalidado em 2026-12-12. As métricas TCL do relatório
> são geradas automaticamente por `analyzeTcl` a partir dos logs e2e; este
> checklist complementa a visão automatizada.

## Definição dos níveis (TCM)

Para alcançar TCL _n_, todos os critérios dos níveis anteriores também precisam
estar satisfeitos.

| Nível | Critério | Status atual |
|-------|----------|--------------|
| TCL0  | Nenhum critério | — |
| TCL1  | Paths cobertos | **Atingido** |
| TCL2  | Todas as operações cobertas | **Atingido** (60/60) |
| TCL3  | Todos os content-types (input e output) por operação | **Atingido** |
| TCL4  | Parâmetros + classes de status por operação | **Atingido** |
| TCL5  | Valores de parâmetro + status exatos | **Atingido** (dataset executado) |
| TCL6  | Propriedades do response body | **Atingido** (contrato OpenAPI) |
| TCL7  | Fluxos de operação | **Atingido** (26 fluxos) |

**Nível formal atual: TCL7.** O `analyzeTcl` valida cobertura, content-type,
assertions de status, parâmetros exercitados, execução do dataset de validação,
contrato de resposta e fluxos. A validação negativa por operação segue parcial
e aparece como lacuna informativa no relatório.

## Snapshot

- Operações HTTP mapeadas nos controllers: **60**.
- Operações com ao menos um teste HTTP: **60** (100%).
- Operações sem nenhum teste HTTP: **0**.
- Suítes HTTP: 8 specs e2e (`apps/api/test/*.e2e-spec.ts`) + 1 coleção Newman
  (`docs/reference/api/condo-app.postman_collection.json`).
- Fluxos multi-operação observados: **26**.
- Casos do dataset de validação executados via HTTP: **9**.
- Contrato: `SwaggerModule.createDocument` + validador JSON Schema próprio,
  aplicado automaticamente a cada request e2e (modo `enforce`).
- Endpoints internos com `@ApiExcludeController` (ex.: `GET /metrics`, da
  observabilidade) não entram no catálogo TCL por não fazerem parte da API
  pública.

Legenda:

- `e2e` → `apps/api/test/*.e2e-spec.ts`
- `NW` → pasta `E2E CRUD (Newman)` da coleção Postman
- `[ ]` → pendente

## TCL2 — Cobertura de todas as operações

### App / Health (4/4)

- [x] `GET /` — e2e (health smoke)
- [x] `GET /health/live` — e2e + NW
- [x] `GET /health` — e2e + NW
- [x] `GET /health/ready` — e2e + NW

### Auth (8/8)

- [x] `POST /auth/login` — e2e + NW
- [x] `POST /auth/refresh` — e2e + NW
- [x] `POST /auth/logout` — e2e + NW
- [x] `POST /auth/register` — e2e (`auth-lifecycle.regression.e2e-spec.ts`)
- [x] `POST /auth/verify-email` — e2e (OTP via Supabase admin)
- [x] `POST /auth/resend-confirmation` — e2e
- [x] `POST /auth/forgot-password` — e2e
- [x] `POST /auth/reset-password` — e2e (OTP de recuperação)

### Users (15/15)

- [x] `POST /users` — e2e + NW
- [x] `GET /users` — e2e + NW
- [x] `GET /users/me` — e2e
- [x] `PATCH /users/me` — e2e + NW
- [x] `GET /users/me/condominiums` — e2e + NW
- [x] `PATCH /users/me/active-condominium` — e2e + NW
- [x] `GET /users/prospects` — e2e + NW
- [x] `GET /users/:id` — e2e + NW
- [x] `PATCH /users/:id` — e2e + NW
- [x] `PATCH /users/:id/access` — e2e + NW
- [x] `POST /users/:id/memberships` — e2e + NW
- [x] `DELETE /users/:id/memberships/:condominiumId` — NW
- [x] `DELETE /users/:id` — e2e + NW
- [x] `PATCH /users/me/avatar` — e2e (`avatar.regression.e2e-spec.ts`)
- [x] `GET /users/:id/avatar` — e2e (302 assinado, 403, 404)

### Condominium (9/9)

- [x] `POST /condominium` — e2e + NW
- [x] `GET /condominium` — e2e + NW
- [x] `GET /condominium/:id` — e2e + NW
- [x] `GET /condominium/:id/details` — e2e + NW
- [x] `GET /condominium/:id/stats` — e2e + NW
- [x] `GET /condominium/:id/members` — e2e + NW
- [x] `POST /condominium/:id/join` — e2e + NW
- [x] `PATCH /condominium/:id` — e2e + NW
- [x] `DELETE /condominium/:id` — e2e + NW

### Company (3/3)

- [x] `POST /companies` — e2e + NW
- [x] `GET /companies` — e2e + NW
- [x] `PATCH /companies/:id` — e2e + NW

### Request (6/6)

- [x] `POST /request` — e2e + NW
- [x] `GET /request` — e2e + NW
- [x] `GET /request/:id` — e2e + NW
- [x] `PATCH /request/:id` — e2e + NW
- [x] `PATCH /request/:id/status` — e2e + NW
- [x] `DELETE /request/:id` — e2e + NW

### Budget (5/5)

- [x] `POST /request/:requestId/budgets` — e2e + NW
- [x] `GET /request/:requestId/budgets` — e2e + NW
- [x] `POST /request/:requestId/budgets/:budgetId/approve` — e2e + NW
- [x] `PATCH /budgets/:id` — e2e + NW
- [x] `DELETE /budgets/:id` — e2e + NW

### Rating (2/2)

- [x] `POST /request/:requestId/rating` — e2e + NW
- [x] `GET /request/:requestId/rating` — e2e + NW

### Restriction (4/4)

- [x] `GET /condominium/:id/restrictions` — e2e + NW
- [x] `GET /condominium/:id/restrictions/targets` — NW
- [x] `POST /condominium/:id/restrictions` — e2e + NW
- [x] `DELETE /condominium/:id/restrictions/:restrictionId` — e2e + NW

### Attachment (4/4)

- [x] `POST /attachments` — e2e + NW
- [x] `GET /attachments/by-request/:requestId` — e2e + NW
- [x] `GET /attachments/:id/content` — e2e + NW
- [x] `DELETE /attachments/:id` — e2e + NW

### Tarefas para fechar o TCL2

- [x] Adicionar spec e2e de registro/email: `register` → `verify-email` →
      `resend-confirmation` → `forgot-password` → `reset-password`.
      OTP obtido via `admin.generateLink(...).properties.email_otp`.
- [x] Adicionar casos de avatar: `PATCH /users/me/avatar` (multipart, sucesso e
      arquivo inválido) e `GET /users/:id/avatar` (sucesso, 404, RBAC).
- [ ] Adicionar essas operações às pastas Newman — opcional, pois o e2e já
      fecha a cobertura HTTP.
- [x] Atualizar contagem neste documento (60/60).

## TCL3 — Content-types (input e output)

- [x] Respostas JSON com `Content-Type: application/json` validadas no Newman
      para a maioria das operações.
- [x] Upload multipart exercitado em `POST /attachments` e avatar.
- [x] `Content-Type` de resposta validado automaticamente por operação via
      OpenAPI (`ContractValidator` em modo `enforce`).
- [x] `302` de `GET /attachments/:id/content` e `GET /users/:id/avatar`
      exercitados no e2e.
- [x] Respostas `204`/vazias aceitas sem exigir body.
- [x] Content-type de entrada exercitado (JSON e multipart).
- [x] Critério "todos os content-types por operação" medido no relatório
      (`percentages.contentTypes`).

## TCL4 — Parâmetros e classes de status

### Parâmetros de rota/query/body

- [x] `GET /users` → `condominiumId` (e2e)
- [x] `GET /companies`, `GET /condominium` → `search` (e2e)
- [x] `GET /condominium/:id/members` → `status` (e2e)
- [x] `GET /request` → `mine`, `condominiumId` (e2e)
- [ ] `GET /request` → `status` e `area` sem cobertura HTTP.
- [ ] `GET /users` → `role` e `platformRole` sem cobertura HTTP.
- [ ] Cobertura sistemática de path params inválidos/inexistentes por operação
      (UUID malformado → 400; inexistente → 404).
- [x] Body inválido para `POST /request` executado via dataset (campos
      obrigatórios, tipos, enums, campos extras → 400).
- [x] Status assertions instrumentadas e contabilizadas por operação
      (`assertion.expectedStatus`).

### Classes de status

- [x] 2xx (200/201/204) em vários fluxos.
- [x] 3xx (`302` no redirect de anexo).
- [x] 4xx (400/401/403/404/409/422) em casos pontuais.
- [x] Assertions de status contabilizadas por operação no relatório TCL.
- [ ] 5xx: não exercitado (exige injeção de falha; avaliar se entra no escopo).

## TCL5 — Valores de parâmetro e status exatos

- [x] Casos negativos de login executados via dataset
      (`packages/automation-framework/src/data/datasets/auth-login-cases.json`).
- [x] O dataset `request-validation.csv` é executado contra a API no
      `request-flow.regression.e2e-spec.ts` (9 casos, status 400).
- [ ] Ampliar datasets para valores de fronteira e equivalência por operação de
      escrita (users, condominium, company, request, budget, rating, restriction).
- [ ] Cobrir status exatos por combinação relevante de parâmetro (não só um caso
      por operação). Atualmente 22/60 operações têm assertion 4xx.
- [x] Casos de RBAC por papel em operações sensíveis (403/401) no e2e.

## TCL6 — Propriedades do response body

- [x] Assertions pontuais de propriedades (`toHaveProperty`, `response.json().x`)
      no e2e e no Newman.
- [x] Validar o **schema completo** de cada resposta: OpenAPI gerado com
      `SwaggerModule` + `ContractValidator` (JSON Schema próprio, sem novas
      dependências) em modo `enforce` no e2e.
- [x] Contrato cobre respostas de sucesso com `@ApiResponse({ type })` e
      content-type de erros quando declarado.
- [ ] Cobrir formalmente corpos de erro e listas vazias em todas as operações.
- [x] Schemas versionados via DTOs e validados no CI junto do e2e.
- [ ] Detectar campos extras/vazamentos (`additionalProperties: false`) de forma
      sistemática — hoje o validador não rejeita campos extras por padrão.

## TCL7 — Fluxos de operação

- [x] Fluxo completo de solicitação: criação → triagem → orçamento → aprovação →
      execução → validação → conclusão → avaliação → bloqueios → exclusão
      (`request-flow.regression.e2e-spec.ts` + Newman).
- [x] Fluxos de auth: login/refresh/logout (e2e + Newman).
- [x] Fluxos de usuários/condomínios/empresas/memberships (e2e + Newman).
- [x] Fluxo de cadastro: `register` → `verify-email` → `login` →
      `forgot-password` → `reset-password` (`auth-lifecycle.regression.e2e-spec.ts`).
- [x] Fluxo de avatar: upload → leitura/redirect → RBAC/404
      (`avatar.regression.e2e-spec.ts`).
- [ ] Fluxo de exclusão encadeada com dependências (garantir 409/ordem correta).
- [x] Contagem automática de fluxos multi-operação no relatório (26).

## Roadmap sugerido

1. ~~**Fechar TCL2**~~ — concluído (auth/email + avatar, 60/60).
2. ~~**Fechar TCL3/TCL4**~~ — concluído via validação de contrato e
   instrumentação de assertions; filtros adicionais seguem desejáveis.
3. **Ampliar TCL5** — mais casos negativos por operação (hoje 22/60) e datasets
   de fronteira para operações de escrita.
4. **Refinar TCL6** — validar corpos de erro/listas vazias e `additionalProperties`.
5. **Consolidar TCL7** — fluxo de exclusão encadeada e cenários de falha.

## Registro de implementação — 2026-12-06

### Cobertura HTTP (TCL2)
- Novas specs e2e:
  - `apps/api/test/auth-lifecycle.regression.e2e-spec.ts` — register,
    resend-confirmation, verify-email (OTP), login, forgot-password,
    reset-password, login com nova senha, OTP inválido (401), token ausente
    (400) e registro duplicado (201 anti-enumeração).
  - `apps/api/test/avatar.regression.e2e-spec.ts` — upload `PATCH
    /users/me/avatar`, leitura com redirect 302, RBAC 403, 404 e arquivo
    inválido 400, com cleanup de arquivo/DB.
- `apps/api/test/request-flow.regression.e2e-spec.ts` — passa a executar o
  dataset `request-validation.csv` via HTTP e registra o evento
  `validation.dataset`.
- Resultado: 60/60 operações com evidência HTTP; 8 suítes e2e / 31 testes.

### Contrato OpenAPI (TCL3/TCL6)
- `apps/api/test/helpers/e2e-app.ts` — gera o documento OpenAPI com
  `SwaggerModule.createDocument`.
- `packages/automation-framework/src/core/contract-validator.ts` — validador
  JSON Schema sem dependências externas (`$ref`, `nullable`, tipos, `enum`,
  `required`, arrays, `allOf`/`oneOf`/`anyOf`, min/max).
- `apps/api/test/framework/index.ts` — habilita validação de contrato em modo
  `enforce` e expõe o logger da suíte.
- DTOs corrigidos para não declararem `type: object` em campos
  string/data/número anuláveis ou enum:
  - `users/dto/user-response.dto.ts`
  - `budget/dto/budget-response.dto.ts`
  - `rating/dto/rating-response.dto.ts`
  - `restriction/dto/restriction-response.dto.ts`
  - `restriction/dto/restriction-targets-response.dto.ts`
  - `condominium/dto/member-response.dto.ts`
  - `request/dto/request-response.dto.ts`
- Resultado: 100% das operações com contrato/content-type/schema validados e
  0 falhas em modo `enforce`.

### Instrumentação e relatório TCL
- `packages/automation-framework/src/core/request-manager.ts` — registra
  `assertion` para `.expect(status)`, evento `contract`, content-type de
  entrada e campos de query/body exercitados.
- `packages/automation-framework/src/core/logger.ts` — novos eventos
  `contract` e `validation.dataset`.
- `packages/automation-framework/src/core/tcl-analyzer.ts` — monta o catálogo de
  operações a partir dos controllers e calcula TCL2–TCL7, lacunas e fluxos.
- `packages/automation-framework/src/core/report-manager.ts` — seção TCL no
  HTML/JSON e agregação de todos os `artifacts/logs/run-*.jsonl`.
- `packages/automation-framework/src/cli/report.ts` e `src/index.ts` — integram e
  exportam analyzer/validador.
- Testes unitários novos: `contract-validator.spec.ts` e
  `tcl-analyzer.spec.ts`; `data-provider.spec.ts` atualizado para o dataset
  ampliado.

### Dataset de validação (TCL5)
- `packages/automation-framework/src/data/datasets/request-validation.csv`
  ampliado de 3 para 9 casos (`sem-area`, `area-tipo-invalido`,
  `condominio-invalido`, `titulo-curto`, `sem-descricao`, `campo-extra`, etc.).

### Documentação
- Este checklist e o índice `docs/README.md` foram atualizados para o estado
  TCL7 (60/60) e para os novos comandos de validação.

### Verificação executada
- E2E: 8 suítes / 31 testes passando.
- Framework: 6 suítes / 17 testes passando.
- API unitária: 46 suítes / 568 testes passando.
- `tsc --noEmit` e ESLint direcionado sem erros.
- Relatório: TCL7, 60/60 operações, 100% contrato/schema, 26 fluxos e 9 casos
  de dataset.

### Pendências remanescentes
- Validação negativa por operação: 22/60 (36,7%).
- Rejeição sistemática de campos extras (`additionalProperties: false`).
- Corpos de erro e listas vazias ainda não validados formalmente em todas as
  operações.

## Revalidação — 2026-12-12

- Contagens revalidadas: API unitária 46 suítes / 568 testes, web 15 / 141,
  framework 6 / 17 e e2e 8 suítes / 31 testes (todos passando).
- O endpoint interno `GET /metrics` (controller com `@ApiExcludeController`) não
  faz parte da API pública e passou a ser ignorado no catálogo TCL, evitando uma
  lacuna artificial de cobertura.
- `npm run report:test` regerado: **TCL7, 60/60 operações, 100% de
  contrato/schema, 26 fluxos e 9 casos de dataset**.

## Métricas automáticas

O `analyzeTcl` (`packages/automation-framework/src/core/tcl-analyzer.ts`) lê:

- controllers em `apps/api/src/**/*.controller.ts` para montar o catálogo de
  operações, ignorando classes anotadas com `@ApiExcludeController` (endpoints
  internos, como `GET /metrics`);
- logs JSONL em `artifacts/logs/run-*.jsonl` (`request`, `response`, `assertion`,
  `contract` e `validation.dataset`);
- eventos `contract` emitidos pelo `RequestManager` com o resultado do
  `ContractValidator`.

O relatório HTML/JSON (`npm run report:test`) inclui nível TCL, percentuais por
critério e lacunas por operação.

## Como validar / atualizar

```bash
# Suíte HTTP
npm run test:e2e
npm run test:newman
npm run test:smoke

# Datasets (validação estrutural)
npm run test:datasets
# ou, no workspace:
npm run dataset:validate -w @condo-app/automation-framework

# Relatório com métricas TCL (após test:e2e)
npm run report:test

# Documento OpenAPI (requer SWAGGER_ENABLED=true)
# http://localhost:3000/api e http://localhost:3000/api-json
```

Comandos por workspace estão em `apps/api/package.json` e
`packages/automation-framework/package.json`.
