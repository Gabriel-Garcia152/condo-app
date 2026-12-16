# ADR-0006: Validação de Contrato OpenAPI em Modo `enforce`

**Status:** Accepted
**Date:** 2026-12-09
**Last reviewed:** 2026-12-09
**Deciders:** Dev team

---

## Context

Os testes e2e verificam status e alguns campos, mas isso não garante que a resposta **respeite o contrato** documentado no OpenAPI (tipos, campos obrigatórios, enums, `content-type` e formato). Sem essa checagem, a API pode divergir do documento sem que a suíte perceba, e o frontend/shared-types quebram em produção.

O framework já possui o documento OpenAPI via `createE2eApp()` (`openApiDocument`), gerado pelo Swagger do NestJS.

## Opções Avaliadas

### Opção A — Sem validação de contrato

Confiar apenas em asserções de status/campos escritas à mão.

- **Prós:** simples e rápido.
- **Contras:** o contrato não é verificado; divergências passam; cobertura TCL de contrato/schema não é comprovável.

### Opção B — Biblioteca externa de validação OpenAPI

Adotar um validador genérico (ex.: `ajv` + `@apidevtools/swagger-parser`, ou um middleware de validação de request/response).

- **Prós:** cobertura ampla da especificação.
- **Contras:** dependência pesada para o subconjunto que usamos; necessidade de resolver `$ref`/dialeto; a maioria é focada em validar *requests*, não *responses* de teste; mais configuração no runner.

### Opção C — Validador interno focado no subconjunto usado

Implementar `ContractValidator` no pacote, com:

- resolução de paths com prioridade para rotas literais sobre parametrizadas;
- busca de resposta por status exato, `NXX` e `default`;
- checagem de `content-type` esperado;
- validação de schema com `$ref`, `allOf`, `oneOf`/`anyOf`, `type`, `enum`, `nullable`, `required`, `properties`, `additionalProperties`, `items` e limites (`minLength`/`maxLength`/`minimum`/`maximum`);
- modo `warn` (só loga) e `enforce` (falha o teste).

- **Prós:** sem dependências novas; foco em *responses*; mensagens em português com caminho (`$.campo`); integra-se ao `RequestManager` (ADR-0005); permite `findJsonResponsesWithoutSchema()` para impedir respostas JSON sem schema no documento.
- **Contras:** cobre um subconjunto do OpenAPI; precisa ser mantido quando o documento usar novos recursos.

## Decision

**Escolhemos a Opção C: validador interno, integrado ao `RequestManager`, rodando em `enforce` nas suítes e2e e com checagem prévia de que toda resposta JSON do OpenAPI possui schema.**

### Rationale

1. **Aderência ao alvo.** Validamos respostas reais de teste, não requests de produção; um validador enxuto resolve o caso sem dependências.
2. **Falha cedo e clara.** Em `enforce`, uma operação ausente do contrato ou uma violação de schema lança erro com a operação e a lista de violações, em vez de deixar passar silenciosamente.
3. **Qualidade do próprio contrato.** `findJsonResponsesWithoutSchema()` é executado no `beforeAll`; se o OpenAPI declarar `application/json` sem `schema`, a suíte não inicia — evita "validação vazia".
4. **Base para o TCL.** Os eventos `contract` (com `schemaValidated`, `expectedContentType` e `outcome`) são a evidência usada pelo analisador TCL para os níveis TCL3/TCL6 (ADR-0008).

### Modos

| Modo | Comportamento |
|------|---------------|
| `warn` | Registra o evento `contract` e segue; default do `RequestManager` |
| `enforce` | Lança erro quando a operação não está no contrato ou há violação; usado por `setupE2eSuite` |

## Consequences

### Positive

- Divergências entre resposta e OpenAPI falham o e2e com mensagem acionável.
- Respostas JSON sem schema são bloqueadas antes da execução.
- Cobertura de contrato/schema é mensurável e entra no relatório unificado.

### Negative

- O validador cobre apenas o subconjunto documentado; recursos novos do OpenAPI exigem extensão.
- `enforce` pode expor contratos incompletos já existentes, exigindo correção do Swagger.

### Neutral

- `ContractCheck` carrega `operation`, `status`, `expectedContentType`, `actualContentType`, `schemaValidated` e `violations`.
- A validação de corpo só ocorre quando o `content-type` real é `application/json` (ou `+json`).

## References

- [`packages/automation-framework/src/core/contract-validator.ts`](../../packages/automation-framework/src/core/contract-validator.ts)
- [`packages/automation-framework/src/core/contract-validator.spec.ts`](../../packages/automation-framework/src/core/contract-validator.spec.ts)
- [ADR-0005: RequestManager Singleton](0005-request-manager-singleton.md)
- [`plans/TCL_COVERAGE_CHECKLIST.md`](../plans/TCL_COVERAGE_CHECKLIST.md)
