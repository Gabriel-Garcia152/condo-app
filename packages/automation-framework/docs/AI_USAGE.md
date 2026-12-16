# Uso de IA no Framework de Automação

Este documento registra **onde, como e com qual prompt** a IA foi usada na construção do framework, além do processo de revisão que valida o resultado. O objetivo é tornar o uso de IA auditável e rastreável, em vez de depender de um arquivo temporário não versionado.

## Escopo

- **Uso registrado:** geração assistida dos datasets de teste (`auth-login-cases.json` e `request-validation.csv`).
- **Fora de escopo:** o framework **não chama IA em runtime nem no CI**; o código, as specs e os ADRs foram revisados por humanos.
- A IA atua como **proposta** de casos; o schema, a revisão humana e a execução dos testes são o gate de aceite (ver [ADR-0007](../../../docs/adr/0007-declarative-datasets.md)).

## Ferramenta

Assistente GenAI integrado ao **opencode** (modelo `opencode/big-pickle`), usado durante a implementação do framework.

## Procedimento

```mermaid
flowchart LR
  CONTRATO["Contrato DatasetCase + schema<br/>endpoints e status esperados"] --> PROMPT["Prompt GenAI"]
  PROMPT --> SAIDA["JSON / CSV com variações"]
  SAIDA --> REVISAO["Revisão: duplicidade, status e variáveis ctx"]
  REVISAO --> VALIDACAO["npm run test:datasets"]
  VALIDACAO --> USO["DataProvider.resolve() nas specs"]
  USO --> E2E["npm run test:e2e"]
```

1. Forneci ao modelo o contrato `DatasetCase`, os dois schemas e os endpoints/statuses já implementados pela API, além da convenção `{{ctx.*}}`.
2. Solicitei explicitamente casos positivos e negativos para ampliar a cobertura além do que havia sido escrito manualmente.
3. Revisei a saída, conferindo IDs únicos, statuses permitidos, escapes de aspas no CSV e uso correto das variáveis de contexto.
4. Salvei em `src/data/datasets/auth-login-cases.json` e `src/data/datasets/request-validation.csv`.
5. Validei com `npm run test:datasets` e executei os casos no e2e via `DataProvider.resolve()`.

## Prompt utilizado

```text
Você é um engenheiro de QA. Gere conjuntos de dados de teste para a API deste
monorepo seguindo rigorosamente o contrato DatasetCase:
{ id, description, endpoint, method, input, expected: { status, assertions } }.

Regras:
1. Use schemas existentes: auth-login.schema.json (statuses 200, 400, 401, 403)
   e request-validation.schema.json (statuses 400, 401, 403, 422).
2. Cubra o caminho feliz e variações críticas/negativas: credenciais válidas,
   senha errada, payload sem senha, e-mail inexistente, área fora do catálogo,
   título vazio e condomínio ausente.
3. Substitua valores voláteis por variáveis de contexto {{ctx.adminEmail}},
   {{ctx.seedPassword}}, {{ctx.runId}} e {{ctx.condominiumId}}.
4. Entregue auth-login-cases.json como array JSON e request-validation.csv com
   colunas id,description,endpoint,method,input_json,expected_status,assertions_json.
5. Não repita IDs, não invente endpoints e mantenha descriptions em português.
```

## Revisão e critérios de aceite

A saída da IA só é aceita se:

- **Passar no schema** (`DataProvider.validate`): campos obrigatórios, `id` único, `expected.status` em `allowedStatuses` e `inputFields` presentes.
- **Usar variáveis de contexto** para dados voláteis, em vez de valores fixos.
- **Ter `expected.status` conferido** contra o comportamento real da API (não confiar cegamente na sugestão).
- **Não conter dados pessoais reais nem segredos.**
- **Ser determinística** e com `id`s descritivos.
- **Passar nos testes**: `npm run test:datasets` e a spec correspondente no e2e.

`expected.assertions` é documentação do caso; não é avaliado automaticamente. A verificação efetiva é feita pela spec (status e, quando aplicável, corpo).

## Artefatos e rastreabilidade

| Item | Onde |
|------|------|
| Datasets gerados | `src/data/datasets/auth-login-cases.json`, `src/data/datasets/request-validation.csv` |
| Schemas usados no gate | `src/data/schemas/*.schema.json` |
| Validação | `npm run test:datasets` / `dataset:validate` |
| Execução | `apps/api/test/auth.regression.e2e-spec.ts`, `apps/api/test/request-flow.regression.e2e-spec.ts` |
| Evidência no relatório | evento `validation.dataset` no JSONL e resumo TCL |

## Limitações

- A IA não é executada em tempo de teste; os datasets são estáticos e versionados.
- Reexecutar o prompt pode gerar casos diferentes; por isso a saída aceita é congelada no repositório e revisada.
- O modelo não conhece o estado do banco/seed em runtime; casos que dependem de IDs usam `{{ctx.*}}`.

## Referências

- [GENAI_DATASETS.md](GENAI_DATASETS.md) — formato, validação e uso dos datasets.
- [ADR-0007: Datasets declarativos](../../../docs/adr/0007-declarative-datasets.md)
- [ARCHITECTURE.md](ARCHITECTURE.md)
