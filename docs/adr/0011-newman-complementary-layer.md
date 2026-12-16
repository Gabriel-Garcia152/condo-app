# ADR-0011: Newman como Camada Complementar de Integração

**Status:** Accepted
**Date:** 2026-12-09
**Last reviewed:** 2026-12-09
**Deciders:** Dev team

---

## Context

Existem duas formas de exercitar a API de ponta a ponta:

- **Jest + Supertest**, in-process, com acesso ao app Nest e ao banco via helpers;
- **Newman**, executando a coleção Postman canônica (`docs/reference/api/condo-app.postman_collection.json`) contra a API rodando por HTTP em uma porta local.

A coleção Postman é também um artefato de documentação usado manualmente pelo time. A pergunta é se a automação deve usar uma, outra, ou ambas.

## Opções Avaliadas

### Opção A — Somente Jest + Supertest

- **Prós:** controle total, in-process, rápido.
- **Contras:** não valida a coleção Postman que o time usa; não exercita a API por HTTP como um cliente externo real.

### Opção B — Somente Newman

- **Prós:** reaproveita a coleção canônica; testa via HTTP real.
- **Contras:** menos controle sobre fixtures/cleanup por domínio; fluxo encadeado de CRUD é rígido; não substitui asserções ricas por operação.

### Opção C — Ambas as camadas, com o framework ingerindo o resultado do Newman

- Jest/Supertest cobre cenários por operação, contrato, TCL, fixtures e limpeza por prefixo;
- Newman executa a coleção canônica como **smoke de integração** (pasta `E2E CRUD (Newman)`, `Health` no smoke), sobe a API local, valida loopback, grava `apps/api/newman-report.xml` (JUnit) e um log estruturado;
- `adapters/newman-reporter.ts` e `cli/ingest-newman.ts` leem o JUnit e registram `newman.summary` no log unificado;
- `ReportManager` incorpora o resumo do Newman ao relatório (por `tier`).

- **Prós:** cobre o contrato real da coleção e o "cliente externo"; mantém a profundidade do Jest; um único relatório consolida as duas camadas; a coleção continua sendo documentação viva.
- **Contras:** duas ferramentas e dois runtimes; o runner Newman precisa preparar ambiente e limpar dados; sobreposição parcial de cobertura.

## Decision

**Escolhemos a Opção C: manter o Jest/Supertest como camada principal e o Newman como camada complementar de integração, com o resultado JUnit ingerido no mesmo relatório unificado.**

### Rationale

1. **Cobre dois ângulos.** O Jest valida o comportamento por operação (incluindo contrato/TCL); o Newman valida a coleção canônica por HTTP real, que é o que o time usa para testes manuais.
2. **Coleção como fonte de verdade.** Erros na coleção (ou divergências entre ela e a API) aparecem na automação.
3. **Consolidação.** O `newman.summary` entra no JSONL e no relatório, agrupado por criticidade, sem painel separado.
4. **Segurança e isolamento.** O runner exige `E2E_ALLOW_LOCAL_DB=true`, valida loopback de `DATABASE_URL`/`SUPABASE_URL`, usa `PORT=3100` e limpa dados por prefixo.

### Como o Newman é executado

- Runner programático em `apps/api/test/newman/run-newman.mjs` (devDependency `newman` na raiz).
- Sobe a API local, usa `STORAGE_DRIVER=local` e throttle relaxado; pasta default `E2E CRUD (Newman)`; aceita `NEWMAN_FOLDER`/`NEWMAN_TIER`/`NEWMAN_SPEED`.
- Gera `apps/api/newman-report.xml` (JUnit) e registra o resumo via `ingest-newman`, consumido por `cli/report.ts`.

## Consequences

### Positive

- A coleção Postman permanece exercitada e coerente com a API.
- O relatório unificado mostra Jest e Newman lado a lado, por tier.
- Cobertura de integração maior sem abandonar a profundidade do Jest.

### Negative

- Duas ferramentas e dois runtimes a manter; o ambiente do Newman precisa ser preparado e limpo.
- Há sobreposição parcial de cenários entre as camadas.
- O parser JUnit é específico para o formato do Newman.

### Neutral

- O Newman atual é `newman` (pacote npm). Uma eventual migração para o Postman CLI seria um PR separado (não é drop-in).
- O XML e o log geram evidência tanto no CI quanto localmente.

## References

- [`apps/api/test/newman/run-newman.mjs`](../../apps/api/test/newman/run-newman.mjs)
- [`packages/automation-framework/src/adapters/newman-reporter.ts`](../../packages/automation-framework/src/adapters/newman-reporter.ts)
- [`packages/automation-framework/src/cli/ingest-newman.ts`](../../packages/automation-framework/src/cli/ingest-newman.ts)
- [`docs/reference/api/condo-app.postman_collection.json`](../reference/api/condo-app.postman_collection.json)
- [ADR-0008: Logs estruturados e relatório unificado](0008-structured-logging-and-report.md)
- [ADR-0004: Framework de automação como pacote](0004-automation-framework-package.md)
