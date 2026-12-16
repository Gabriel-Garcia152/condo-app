import { test, expect } from '../fixtures/test';
import { seedPassword } from '../fixtures/env';
import { seedCondominium, storageStatePath, users } from '../fixtures/users';

test.describe('Login e sessão', () => {
  test(
    'AUTH-01 login válido leva ao painel',
    { tag: ['@smoke', '@regression'] },
    async ({ page, loginPage, shell }) => {
      await loginPage.goto();
      await loginPage.login(users.resident.email, seedPassword());

      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(shell.welcome(users.resident.name)).toBeVisible();
    },
  );

  test(
    'AUTH-02 senha incorreta mostra a mensagem de erro da API',
    { tag: ['@smoke', '@regression'] },
    async ({ page, loginPage }) => {
      await loginPage.goto();
      await loginPage.login(users.resident.email, 'senha-incorreta-e2e');

      await expect(loginPage.error).toBeVisible();
      await expect(page).toHaveURL(/\/login$/);
    },
  );

  test(
    'AUTH-03 rota protegida sem sessão redireciona para o login',
    { tag: ['@smoke', '@regression'] },
    async ({ page, loginPage }) => {
      await page.goto('/dashboard/requests');

      await expect(page).toHaveURL(
        /\/login\?redirect=%2Fdashboard%2Frequests$/,
      );
      await expect(loginPage.submit).toBeVisible();
    },
  );

  test(
    'AUTH-05 logout encerra a sessão e bloqueia o painel',
    { tag: ['@smoke', '@regression'] },
    async ({ page, loginPage, shell }) => {
      // Login próprio: o logout revoga a sessão no GoTrue, então não pode
      // usar o storageState compartilhado com os outros testes.
      await loginPage.goto();
      await loginPage.login(users.resident.email, seedPassword());
      await expect(shell.welcome(users.resident.name)).toBeVisible();

      await shell.logoutButton.click();

      await expect(page).toHaveURL(/\/login$/);
      await expect(loginPage.submit).toBeVisible();

      await page.goto('/dashboard');
      await expect(page).toHaveURL(/\/login\?redirect=%2Fdashboard$/);
    },
  );
});

test.describe('Sessão existente', () => {
  test.use({ storageState: storageStatePath('resident') });

  test(
    'AUTH-04 usuário logado que abre /login vai para o painel',
    { tag: '@regression' },
    async ({ page, shell }) => {
      await page.goto('/login');

      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(shell.welcome(users.resident.name)).toBeVisible();
    },
  );

  test(
    'AUTH-06 sessão expirada: 401 sem refresh possível volta ao login',
    { tag: '@regression' },
    async ({ page, context, requestsPage }) => {
      await requestsPage.goto();
      // Espera as chamadas iniciais da tela terminarem (lista + nome do
      // condomínio). Sem isso, uma delas pode receber o 401 antes da ação do
      // teste e o redirecionamento acontece no meio do clique (instável).
      await expect(requestsPage.subtitle).toHaveText(seedCondominium);
      await expect(requestsPage.loading).toBeHidden();

      // Simula a expiração: o navegador perde os cookies de sessão (só neste
      // contexto; o arquivo de storageState não muda). A próxima chamada à API
      // recebe 401, o interceptor do axios tenta /auth/refresh, falha e
      // redireciona para /login.
      await context.clearCookies();
      const refresh = page.waitForResponse('**/api/auth/refresh');
      await requestsPage.chooseFilter(requestsPage.statusFilter, 'Aberto');

      expect((await refresh).status()).toBe(401);
      await expect(page).toHaveURL(/\/login$/);
    },
  );
});
