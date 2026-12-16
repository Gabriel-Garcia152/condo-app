import { test as teardown, expect, request } from '@playwright/test';
import { env, runId } from '../fixtures/env';
import { storageStatePath } from '../fixtures/users';

/**
 * Projeto "cleanup" (teardown do projeto "setup"): roda uma vez, depois de
 * todos os testes. Cada teste já apaga o que criou; isto é a rede de
 * segurança para um teste que falhou antes de registrar o que criou.
 *
 * Remove apenas solicitações cujo título começa com `E2E-<runId>-`, ou seja,
 * só os dados desta execução.
 */
teardown('remove solicitações desta execução', async () => {
  const prefix = `E2E-${runId}-`;
  const admin = await request.newContext({
    baseURL: `${env.baseUrl}/api/`,
    storageState: storageStatePath('admin'),
  });

  const response = await admin.get('request');
  expect(response.ok(), 'GET /request como admin').toBeTruthy();
  const leftovers = (
    (await response.json()) as { id: string; title: string }[]
  ).filter((r) => r.title.startsWith(prefix));

  for (const { id } of leftovers) {
    const deleted = await admin.delete(`request/${id}`);
    expect([204, 404]).toContain(deleted.status());
  }
  console.log(
    `Limpeza final: ${leftovers.length} solicitação(ões) de ${prefix}`,
  );
  await admin.dispose();
});
