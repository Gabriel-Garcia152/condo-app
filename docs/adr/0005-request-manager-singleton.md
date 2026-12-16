# ADR-0005: RequestManager Singleton com Agentes Nomeados e Instrumentação

**Status:** Accepted
**Date:** 2026-12-09
**Last reviewed:** 2026-12-09
**Deciders:** Dev team

---

## Context

As suítes e2e precisam fazer requisições HTTP como **diferentes atores** (anônimo, admin, síndico, morador, prestador) mantendo **cookies independentes** por ator, e precisam registrar **evidência de cada requisição** (método, rota, status, content-type, campos enviados) para o relatório, o TCL e a validação de contrato.

Um `supertest.agent(server)` já mantém cookies por agente. O problema é orquestrar vários agentes, trocar o ator ativo, evitar registrar manualmente cada request e garantir que as asserções de status também virem evidência.

## Opções Avaliadas

### Opção A — `supertest` direto em cada teste

Cada teste cria seu `request.agent(server)` e faz as chamadas; o logging e a validação de contrato seriam manuais.

- **Prós:** sem abstração.
- **Contras:** repetição massiva; troca de ator propensa a erro; logs e contrato ficam a cargo de quem escreve o teste (e costumam ser esquecidos).

### Opção B — Funções utilitárias sem estado

Helpers como `loginAs(server, user)` retornando um agente por chamada.

- **Prós:** simples.
- **Contras:** cada chamada recria agente/sessão; sem noção de "ator ativo"; difícil acoplar logging e contrato de forma transparente.

### Opção C — Singleton com agentes nomeados e proxy de instrumentação

Um `RequestManager` único por processo registra agentes por nome (`request.registerAgent('admin', agent)`), expõe o ator ativo via `as(name)` e envolve o agente em um `Proxy` que:

1. loga `request` antes de cada método HTTP;
2. loga `response` ao resolver a promise (status, content-type, `durationMs`, campos), inclusive em erro (`outcome: failed`);
3. loga `assertion` quando `.expect(status)` é chamado;
4. dispara a validação de contrato (ADR-0006) e, em `enforce`, lança erro em violação.

- **Prós:** logging e contrato automáticos e uniformes; troca de ator por `as('admin')`; um único ponto de configuração; zero boilerplate nas specs.
- **Contras:** estado global (precisa de `reset()`/`configure()`); o `Proxy` é sensível a métodos do Supertest (precisa repassar corretamente `then` e os métodos encadeáveis).

## Decision

**Escolhemos a Opção C: um `RequestManager` Singleton com agentes nomeados e instrumentação via `Proxy`, configurado uma vez por suíte com `config`, `logger`, `context` e `contract`.**

### Rationale

1. **Transparência.** A spec continua escrevendo `suite.request.as('admin').get('/users/me').expect(200)`; logging, campos e contrato são coletados sem chamadas extras.
2. **Atores isolados.** Cada agente é um `supertest.agent`, então cookies de admin, síndico e morador não se misturam; `as()` apenas seleciona o ator e reutiliza o agente instrumentado em cache.
3. **Evidência para TCL.** `query`, `send`, `field` e `attach` alimentam `queryFields`, `bodyFields` e `requestContentType`, que o analisador TCL usa para provar cobertura de parâmetros/body (ADR-0008, TCL).
4. **Ponto único de configuração.** `configure()` define contrato e modo `warn|enforce`; `reset()` isola testes unitários do próprio framework.

### Diagrama de classes

```mermaid
classDiagram
  class RequestManager {
    -static instance?: RequestManager
    -agents: Map~string, HttpAgent~
    -instrumentedAgents: Map~string, HttpAgent~
    -activeAgent: string
    -contract?: ContractValidator
    -contractMode: warn|enforce
    +getInstance(config?): RequestManager
    +configure(config): RequestManager
    +reset()
    +registerAgent(name, agent): HttpAgent
    +as(name): HttpAgent
    +request(method, path, agent?): HttpTest
    -instrumentAgent(agent, name): HttpAgent
    -instrumentTest(test, ...): HttpTest
  }
  class HttpAgent {
    <<interface>>
    +get(path) HttpTest
    +post(path) HttpTest
    +put(path) HttpTest
    +patch(path) HttpTest
    +delete(path) HttpTest
  }
  class HttpTest {
    <<interface>>
    +query(params) HttpTest
    +send(data) HttpTest
    +field(name, value) HttpTest
    +attach(field, file) HttpTest
    +expect(...) HttpTest
    +then(onFulfilled, onRejected)
  }
  class ContractValidator
  RequestManager o-- HttpAgent : agentes registrados
  RequestManager --> ContractValidator : valida respostas
  RequestManager ..> HttpTest : instrumenta
```

### Fluxo instrumentado

```mermaid
sequenceDiagram
  participant Spec
  participant RM as RequestManager
  participant Agent as supertest.agent
  participant Log as Pino (JSONL)
  participant CV as ContractValidator
  Spec->>RM: as('admin').get('/users/me')
  RM->>Log: event=request {agent, http, correlationId}
  RM->>Agent: get('/users/me')
  Agent-->>RM: HttpTest
  Spec->>RM: .expect(200)
  RM->>Log: event=assertion {expectedStatus:200}
  Spec->>RM: await
  RM->>Agent: then()
  Agent-->>RM: HttpResponse
  RM->>CV: check(method, path, status, headers, body)
  RM->>Log: event=response {status, durationMs, ...}
  RM->>Log: event=contract {outcome, schemaValidated, violations}
  alt enforce e há violação
    RM-->>Spec: throw Error(contrato violado)
  else
    RM-->>Spec: HttpResponse
  end
```

## Consequences

### Positive

- Toda request gera evidência consistente (`request`, `response`, `assertion`, `contract`).
- Troca de ator é uma linha (`as('resident')`) e os cookies ficam isolados por agente.
- O contrato OpenAPI é verificado em toda chamada instrumentada, sem código na spec.

### Negative

- Estado global por processo exige `RequestManager.reset()` nos testes do próprio framework.
- O `Proxy` precisa tratar `then` de forma especial para logar somente após a resolução.
- `attach`/`field` marcam o request como `multipart/form-data`, o que é heurístico.

### Neutral

- O ator padrão é `anonymous`; `registerAgent` já retorna o agente instrumentado.
- `request(method, path, agent?)` é um atalho sobre `as(agent ?? activeAgent)[method](path)`.

## References

- [`packages/automation-framework/src/core/request-manager.ts`](../../packages/automation-framework/src/core/request-manager.ts)
- [`packages/automation-framework/src/core/request-manager.spec.ts`](../../packages/automation-framework/src/core/request-manager.spec.ts)
- [ADR-0006: Validação de contrato OpenAPI](0006-openapi-contract-validation.md)
- [ADR-0008: Logs estruturados e relatório unificado](0008-structured-logging-and-report.md)
