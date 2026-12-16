import { randomUUID } from 'crypto';
import type { Page } from '@playwright/test';
import { test, expect, type TestData } from '../fixtures/test';
import { LoginPage } from '../pages/login.page';

/**
 * Requisito "Morador: entrar em um condomínio e aguardar aprovação".
 *
 * Cada teste prepara o próprio usuário pela API (como admin) em vez de usar
 * pendente@ do seed: um banco local usado em testes manuais pode ter esse
 * usuário aprovado, e a API não permite voltar um vínculo para PENDING.
 */
async function loginAsUserWithoutCondominium(
  page: Page,
  testData: TestData,
): Promise<void> {
  const admin = await testData.apiAs('admin');
  const resident = await testData.apiAs('resident');
  const me = (await (await resident.get('users/me')).json()) as {
    condominiumId: string;
  };
  const email = testData.uniqueEmail('entrada');
  const password = `E2e${randomUUID().slice(0, 8)}x9`;
  testData.trackUserEmail(email);

  // O admin só cria usuário já vinculado; remover o vínculo deixa o usuário
  // sem condomínio, como alguém recém-cadastrado.
  const created = await admin.post('users', {
    data: {
      name: 'Morador Entrada E2E',
      email,
      password,
      condominiumId: me.condominiumId,
    },
  });
  expect(created.status(), 'POST /users como admin').toBe(201);
  const { id } = (await created.json()) as { id: string };
  const removed = await admin.delete(
    `users/${id}/memberships/${me.condominiumId}`,
  );
  expect(removed.status(), 'remove o vínculo criado').toBe(204);

  const loginPage = new LoginPage(page);
  await loginPage.goto();
  await loginPage.login(email, password);
  await expect(page.getByText('Bem-vindo ao Condo Garcia')).toBeVisible();
}

async function requestEntryToVillaVerde(page: Page): Promise<void> {
  await page.getByLabel('Condomínio').fill('Villa Verde');
  await page.getByRole('button', { name: /Residencial Villa Verde/ }).click();
  await page.getByRole('button', { name: 'Solicitar entrada' }).click();
}

test.describe('Pedido de entrada em condomínio', () => {
  test(
    'MEM-01 morador sem condomínio pede entrada e fica em análise',
    { tag: '@regression' },
    async ({ page, testData }) => {
      await loginAsUserWithoutCondominium(page, testData);

      await requestEntryToVillaVerde(page);

      await expect(page.getByText('Entrada em análise')).toBeVisible();
      await expect(
        page.getByRole('link', { name: /Nova Solicitação/ }),
      ).toHaveCount(0);
    },
  );

  test(
    'MEM-02 pedido de entrada continua em análise após recarregar',
    { tag: '@regression' },
    async ({ page, testData }) => {
      // BUG-02 (docs/testes-e2e.md): após POST /condominium/:id/join
      // (resposta {status: PENDING}), GET /users/me continua devolvendo
      // membershipStatus null e memberships []. Ao recarregar (ou no polling
      // de 30s do próprio painel) o morador volta a ver o formulário de busca,
      // como se o pedido não existisse. Remover test.fail() quando corrigido.
      test.fail(true, 'BUG-02: pedido PENDING some ao recarregar o painel');

      await loginAsUserWithoutCondominium(page, testData);
      await requestEntryToVillaVerde(page);
      await expect(page.getByText('Entrada em análise')).toBeVisible();

      await page.reload();

      await expect(page.getByText('Entrada em análise')).toBeVisible({
        timeout: 5_000,
      });
    },
  );
});
