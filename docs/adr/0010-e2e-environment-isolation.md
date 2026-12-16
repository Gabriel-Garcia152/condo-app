# ADR-0010: Isolamento de Ambiente e Limpeza Segura no e2e

**Status:** Accepted
**Date:** 2026-12-09
**Last reviewed:** 2026-12-09
**Deciders:** Dev team

---

## Context

O e2e roda contra o **Supabase local real** (Postgres + GoTrue), sem mock de banco, para exercitar autenticação e persistência de verdade. Isso traz dois riscos:

1. **Apontar para dados remotos/produção** por engano (`.env` trocado) e apagar dados reais na limpeza;
2. **Colisão e sujeira** entre execuções concorrentes, deixando registros órfãos no banco local.

## Opções Avaliadas

### Opção A — Mockar banco e auth

Usar repositórios em memória e um fake de autenticação.

- **Prós:** rápido e isolado.
- **Contras:** não exercita Prisma/GoTrue reais; perde o valor do e2e de integração; divergências de SQL/trigger não aparecem.

### Opção B — Banco remoto compartilhado

Rodar contra o Supabase de produção/homologação.

- **Prós:** ambiente "real".
- **Contras:** perigoso (dados reais), lento, não determinístico e sem isolamento.

### Opção C — Supabase local real com travas e limpeza por prefixo

- `assertAutomationEnvironment()` exige `E2E_ALLOW_LOCAL_DB=true` e valida que `DATABASE_URL` e `SUPABASE_URL` apontam para **loopback** (`localhost`, `127.0.0.1`, `::1`) e que `SUPABASE_URL` usa `http:`;
- overrides de teste fixam `PORT`, `STORAGE_DRIVER=local`, `SWAGGER_ENABLED=false`, CORS e limites de throttle relaxados;
- `runId` único por execução gera `E2E_PREFIX`/`E2E_EMAIL_PREFIX` (`E2E-<runId>-`, `e2e-<runId>-`);
- geradores (`e2eName`, `e2eEmail`, `e2eCnpj`, `e2ePhone`, `e2eId`) usam esses prefixos;
- `CleanupRegistry` executa tarefas em **LIFO** e loga cada uma;
- `afterAll` remove dados por prefixo (`cleanupE2eData`) e o runner Newman também limpa por prefixo.

- **Prós:** integração real; seguro contra ambiente remoto; isolamento entre execuções; limpeza determinística.
- **Contras:** exige Supabase local no ar; prefixos e limpeza precisam ser respeitados por novos recursos.

## Decision

**Escolhemos a Opção C: e2e contra Supabase local real, com travas de loopback, prefixos únicos por execução e limpeza LIFO por prefixo.**

### Rationale

1. **Segurança primeiro.** As travas impedem execução contra host remoto e exigem opt-in explícito (`E2E_ALLOW_LOCAL_DB=true`).
2. **Integração de verdade.** Auth (GoTrue), Prisma, triggers e storage local são exercitados como em desenvolvimento.
3. **Isolamento por execução.** O `runId` único evita colisão entre runs e permite limpar apenas o que a execução criou.
4. **Limpeza confiável.** Tarefas em LIFO respeitam dependências (ex.: apagar filho antes do pai); falhas de cleanup são logadas sem interromper as demais.

## Consequences

### Positive

- Execuções concorrentes não colidem graças aos prefixos.
- É impossível rodar o e2e apontando para um banco remoto sem burlar as travas.
- A limpeza remove apenas dados da execução, preservando seed e dados de outras runs.

### Negative

- Requer Supabase local (Postgres + GoTrue) e migrations/seed aplicados.
- Recursos novos precisam usar os geradores/prefixos para continuarem limpáveis.
- `cleanupE2eData` depende do conhecimento das relações para apagar na ordem certa.

### Neutral

- O throttle é relaxado nos testes para não gerar `429` espúrios.
- O storage usa driver local em `./uploads`, com `LOCAL_PUBLIC_URL` apontando para o loopback.

## References

- [`packages/automation-framework/src/config/config.loader.ts`](../../packages/automation-framework/src/config/config.loader.ts)
- [`packages/automation-framework/src/support/cleanup-registry.ts`](../../packages/automation-framework/src/support/cleanup-registry.ts)
- [`packages/automation-framework/src/support/preconditions.ts`](../../packages/automation-framework/src/support/preconditions.ts)
- [`packages/automation-framework/src/data/generators.ts`](../../packages/automation-framework/src/data/generators.ts)
- [`apps/api/test/setup-e2e.ts`](../../apps/api/test/setup-e2e.ts)
- [`README.md`](../../README.md#e2e-de-integração-supabase-local)
