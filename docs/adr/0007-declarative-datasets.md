# ADR-0007: Datasets Declarativos JSON/CSV com Validação por Schema

**Status:** Accepted
**Date:** 2026-12-09
**Last reviewed:** 2026-12-09
**Deciders:** Dev team

---

## Context

Casos de validação (entradas inválidas, limites e combinações de campos) são numerosos e repetitivos. Escrevê-los como código dentro de cada spec gera duplicação, dificulta revisão e mistura dados com lógica de teste. Ao mesmo tempo, parte desses casos pode ser proposta com apoio de IA, o que exige um formato declarativo e verificável antes do uso.

## Opções Avaliadas

### Opção A — Casos inline nos testes

Manter arrays de objetos dentro das specs.

- **Prós:** tudo em um lugar; sem arquivos extras.
- **Contras:** dados e lógica acoplados; sem validação estrutural; revisão e expansão custosas; impossível reaproveitar entre camadas.

### Opção B — Biblioteca de dados/faker externa

Usar uma biblioteca de dados de teste (ex.: faker) para gerar casos em runtime.

- **Prós:** geração rápida e variada.
- **Contras:** casos não são revisáveis nem determinísticos por padrão; difícil garantir `id`/status esperados; nenhuma garantia de que os casos cobrem os limites desejados.

### Opção C — Datasets declarativos JSON/CSV + schema próprio

Armazenar casos em `src/data/datasets/*.json|*.csv`, descrevê-los com `src/data/schemas/*.schema.json` e validá-los antes do uso via `DataProvider`:

- `load()` lê JSON ou CSV (CSV com `input_json`, `expected_status`, `assertions_json` e aspas escapadas);
- `loadSchema()` lê o schema;
- `validate()` checa campos obrigatórios, `id` duplicado, status permitidos e campos de `input` obrigatórios;
- `resolve()` substitui `{{ctx.chave}}` por valores do `TestContext`.

- **Prós:** dados revisáveis e versionados; validação antes da execução (`npm run test:datasets`); suporte a CSV para casos em massa; casos gerados por IA passam pelo mesmo schema; variáveis de contexto evitam dados fixos.
- **Contras:** formato próprio a manter; CSV exige colunas JSON embutidas.

## Decision

**Escolhemos a Opção C: datasets declarativos em JSON/CSV, validados por schema antes do uso e resolvidos com variáveis de contexto, inclusive para casos propostos com apoio de IA.**

### Rationale

1. **Separar dados de lógica.** A spec importa o dataset e itera; o caso é revisável isoladamente.
2. **Validação como gate.** `DataProvider.validate()` e o CLI `dataset:validate` impedem datasets inconsistentes (campo ausente, `id` duplicado, status não permitido) de chegarem ao teste.
3. **Determinismo com dados únicos.** `{{ctx.runId}}`, `{{ctx.prefix}}`, `{{ctx.emailPrefix}}`, `{{ctx.adminEmail}}` e `{{ctx.seedPassword}}` permitem casos reutilizáveis sem colidir entre execuções.
4. **IA com verificação.** Casos gerados por IA são apenas *propostas*; só entram se passarem pelo schema e pela revisão, mantendo a suíte auditável.

## Consequences

### Positive

- Casos de validação negativa (TCL5) e de borda ficam versionados e fáceis de expandir.
- CSV viabiliza muitos casos sem inflar o código.
- O mesmo `DataProvider` é usado por specs e pelo CLI de validação.

### Negative

- É preciso manter o formato do dataset e dos schemas.
- CSV exige JSON escapado nas colunas, o que é menos legível que JSON puro.

### Neutral

- `createDefaultDataProvider()` aponta para os arquivos compilados em `dist/data`.
- Os datasets atuais: `auth-login-cases.json` e `request-validation.csv` (ver `docs/GENAI_DATASETS.md`).

## References

- [`packages/automation-framework/src/data/data-provider.ts`](../../packages/automation-framework/src/data/data-provider.ts)
- [`packages/automation-framework/src/data/data-provider.spec.ts`](../../packages/automation-framework/src/data/data-provider.spec.ts)
- [`packages/automation-framework/src/cli/validate-datasets.ts`](../../packages/automation-framework/src/cli/validate-datasets.ts)
- [`packages/automation-framework/docs/GENAI_DATASETS.md`](../../packages/automation-framework/docs/GENAI_DATASETS.md)
- [`packages/automation-framework/docs/AI_USAGE.md`](../../packages/automation-framework/docs/AI_USAGE.md)
- [ADR-0008: Logs estruturados e relatório unificado](0008-structured-logging-and-report.md)
