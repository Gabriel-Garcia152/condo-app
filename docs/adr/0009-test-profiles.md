# ADR-0009: Perfis de Execução (`tier`/`speed`) e Classificação por Sufixo

**Status:** Accepted
**Date:** 2026-12-09
**Last reviewed:** 2026-12-09
**Deciders:** Dev team

---

## Context

A suíte cresceu e nem todo cenário precisa rodar em todo momento. O time precisa de recortes:

- **smoke** para feedback rápido em mudanças críticas (health, auth/RBAC, Newman `Health`);
- **regression** para a cobertura completa antes de entregar;
- **extended** para cenários mais amplos;
- e uma noção de **tempo** (`fast`/`slow`) para montar combinações de execução.

Sem uma convenção, cada comando filtra por nome de arquivo de forma ad hoc e o relatório não consegue agrupar resultados por criticidade.

## Opções Avaliadas

### Opção A — Um único comando, sem classificação

Rodar tudo sempre.

- **Prós:** simples.
- **Contras:** feedback lento; impossível rodar um subconjunto confiável; relatório sem recorte.

### Opção B — Anotação/tag em runtime

Marcar testes com metadados e filtrar por tag no runner.

- **Prós:** flexível.
- **Contras:** exige suporte do runner; fácil esquecer a tag; não combina com a convenção de nomes de arquivo do Jest.

### Opção C — Perfil (`tier`/`speed`) + convenção de sufixo no nome do arquivo

- `TestProfile` define `tier: smoke|regression|extended` e `speed: fast|slow` (default `regression`/`slow`);
- `TestContext` carrega o perfil; o logger inclui `tier` e `speed` em cada evento;
- arquivos e2e usam sufixo `.smoke.e2e-spec.ts` ou `.regression.e2e-spec.ts`;
- `npm run test:classify` valida a convenção;
- o `ReportManager` agrupa resultados por `tier` (a partir do nome do arquivo) e o Newman declara `folder`/`tier`/`speed`.

- **Prós:** visível no nome do arquivo; funciona com o `testPathPattern` do Jest; o relatório agrupa por criticidade sem configuração extra; o perfil viaja nos logs.
- **Contras:** renomear arquivos é necessário para reclassificar; o `tier` do Jest é inferido pelo nome (heurística).

## Decision

**Escolhemos a Opção C: taxonomia explícita `tier`/`speed`, propagada pelo contexto e pelos logs, com classificação dos arquivos e2e por sufixo validada no CI.**

### Rationale

1. **Recortes confiáveis.** `smoke`, `regression:fast`, `regression:slow` e `regression` mapeiam para combinações claras.
2. **Rastreabilidade.** Cada evento de log carrega `tier` e `speed`, então o relatório consegue atribuir Jest e Newman ao mesmo recorte.
3. **Convenção verificável.** O sufixo é checado por `test:classify`, evitando arquivos "sem categoria".
4. **Sem dependência de runner especial.** O filtro usa o padrão de caminho do Jest já existente.

## Consequences

### Positive

- Feedback rápido com `npm run test:smoke` e cobertura completa com `npm run test:regression`.
- O relatório mostra resultados por criticidade (`jestByTier`/`tiers`).
- O perfil é explícito no `setupE2eSuite({ tier, speed })`.

### Negative

- A classificação do Jest é inferida pelo nome do arquivo (`smoke` vs. resto), não por metadado.
- Renomear/reclassificar exige atualizar o sufixo e os comandos.

### Neutral

- `extended` existe na taxonomia, mas os comandos atuais usam sobretudo `smoke` e `regression`.
- O Newman informa `folder`, `tier` e `speed` ao registrar `newman.summary`.

## References

- [`packages/automation-framework/src/core/test-profile.ts`](../../packages/automation-framework/src/core/test-profile.ts)
- [`packages/automation-framework/src/core/test-context.ts`](../../packages/automation-framework/src/core/test-context.ts)
- [`packages/automation-framework/src/core/test-profile.spec.ts`](../../packages/automation-framework/src/core/test-profile.spec.ts)
- [`README.md`](../../README.md#testes)
- [ADR-0008: Logs estruturados e relatório unificado](0008-structured-logging-and-report.md)
