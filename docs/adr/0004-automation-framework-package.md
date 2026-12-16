# ADR-0004: Extração do Framework de Automação como Pacote Reutilizável

**Status:** Accepted
**Date:** 2026-12-09
**Last reviewed:** 2026-12-09
**Deciders:** Dev team

---

## Context

As suítes e2e da API (`apps/api/test/*.e2e-spec.ts`) acumularam infraestrutura repetida em cada arquivo:

- criação do app Nest e do servidor Supertest (`createE2eApp`);
- registro de agentes autenticados (`anonymous`, `admin`, `syndic`, `resident`, `worker`);
- contexto por caso, geração de dados únicos e limpeza por prefixo;
- verificação de seed e instalação de fixtures;
- logging das requisições e das asserções;
- validação das respostas contra o contrato OpenAPI.

Sem um ponto único, cada nova suíte repetia `beforeAll`/`beforeEach`/`afterEach`/`afterAll`, corria o risco de esquecer a limpeza e divergia no formato dos logs. O relatório unificado também precisava de uma fonte estável de eventos.

### Decisões anteriores relacionadas

- **ADR-0001/0003** — o e2e roda contra o **Supabase local real** (Postgres + GoTrue), então a infraestrutura precisa preparar e isolar o ambiente.
- A coleção Postman/Newman já existia como camada de integração independente (ver ADR-0011).

## Opções Avaliadas

### Opção A — Manter helpers dentro de `apps/api/test`

Continuar com funções soltas em `apps/api/test/helpers` e `apps/api/test/framework` sem publicá-las como pacote.

- **Prós:** nenhuma cerimônia de pacote; imports relativos.
- **Contras:** acoplamento ao app da API; impossível reutilizar em outras suítes ou em outros workspaces; sem build/typecheck isolado; a API do framework não é explícita.

### Opção B — Extrair para `packages/automation-framework`

Criar o workspace `@condo-app/automation-framework`, com código-fonte em `src/`, build em `dist/` e API pública via `src/index.ts`. As suítes da API passam a importar do pacote (`setupE2eSuite` continua em `apps/api/test/framework` porque depende do app Nest, mas toda a infraestrutura genérica migra para o pacote).

- **Prós:** API explícita e versionável; testes próprios com Jest (6 suítes/17 casos); typecheck e lint isolados; reutilizável por futuras suítes (web, jobs); separa "infraestrutura de teste" de "app sob teste".
- **Contras:** mais um pacote no monorepo; exige passo de `build` antes do e2e; imports mudam para `@condo-app/automation-framework`.

### Opção C — Adotar um framework de terceiros

Usar uma solução pronta (ex.: Playwright Test, Pact, um runner de contrato) para toda a automação.

- **Prós:** funcionalidades prontas de relatório, fixtures e retries.
- **Contras:** não cobre o alvo real (Supertest contra Nest in-process); introduziria um runtime de browser ou um broker de contrato sem necessidade; perde-se a integração já existente com o relatório, TCL e a limpeza por prefixo do domínio.

## Decision

**Escolhemos a Opção B: extrair a infraestrutura genérica para o pacote `@condo-app/automation-framework`, mantendo o adaptador específico do app (`setupE2eSuite`) em `apps/api/test/framework`.**

### Rationale

1. **Uma única implementação de setup/teardown.** O pacote concentra config, logger, contexto, `RequestManager`, contrato, datasets, cleanup e relatório; a suíte só descreve o cenário.
2. **Fronteira clara entre infraestrutura e aplicação.** `setupE2eSuite` cria o app Nest e injeta os agentes; o restante é agnóstico ao domínio e pode ser reutilizado.
3. **Qualidade verificável.** O pacote tem suíte própria e scripts `build`/`typecheck`/`lint`, então quebras na infraestrutura aparecem antes das suítes de aplicação.
4. **API pública estável.** `src/index.ts` exporta apenas o que as suítes devem usar, permitindo evoluir internals sem quebrar consumidores.

### Por que não as outras opções

| Opção | Motivo da Rejeição |
|-------|-------------------|
| **A (helpers no app)** | Duplicação e acoplamento; sem contrato de API nem testes isolados |
| **C (framework de terceiros)** | Não adere ao alvo real (Nest in-process) e descartaria relatório/TCL/limpeza já construídos |

## Consequences

### Positive

- Novas suítes e2e escrevem apenas o cenário; setup, logs, contrato e limpeza vêm do framework.
- `npm test -w @condo-app/automation-framework` valida a infraestrutura em isolamento.
- O pacote é a fonte única dos eventos consumidos pelo relatório unificado (ADR-0008).

### Negative

- O e2e depende de `build` do framework antes de rodar (`npm run test:e2e` já encadeia esse passo).
- Mudanças na API pública exigem atualizar os consumidores (`apps/api/test/framework`).
- Mais um `tsconfig`/`jest.config` para manter.

### Neutral

- A dependência é interna ao monorepo (`@condo-app/automation-framework`) e não é publicada.
- `setupE2eSuite` permanece no app porque conhece `createE2eApp`, seed, fixture e helpers de contexto da API.

## Implementation Notes

- Workspace: `packages/automation-framework` (`main: ./dist/index.js`, `types: ./dist/index.d.ts`).
- `build` compila com `tsc` e copia `src/data/datasets` e `src/data/schemas` para `dist/data`.
- API pública em `src/index.ts` (config, logger, contrato, `RequestManager`, contexto, perfil, relatório, TCL, support, datasets, geradores, fixtures, Newman).
- Consumidor: `apps/api/test/framework/index.ts` (`setupE2eSuite`) importa do pacote.

## References

- [`packages/automation-framework/src/index.ts`](../../packages/automation-framework/src/index.ts)
- [`packages/automation-framework/package.json`](../../packages/automation-framework/package.json)
- [`apps/api/test/framework/index.ts`](../../apps/api/test/framework/index.ts)
- [ADR-0008: Logs estruturados e relatório unificado](0008-structured-logging-and-report.md)
- [ADR-0011: Newman como camada complementar](0011-newman-complementary-layer.md)
