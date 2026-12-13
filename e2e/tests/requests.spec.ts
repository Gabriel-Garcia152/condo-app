import { test, expect } from '../fixtures/test';
import { storageStatePath } from '../fixtures/users';

test.describe('Solicitações do morador', () => {
  test.use({ storageState: storageStatePath('resident') });

  test(
    'REQ-01 morador cria solicitação e ela persiste após recarregar',
    { tag: ['@smoke', '@regression'] },
    async ({ page, requestsPage, requestForm, testData }) => {
      const title = testData.uniqueTitle('criacao');

      await requestsPage.goto();
      await requestsPage.newRequest.click();
      await expect(page).toHaveURL(/\/dashboard\/requests\/new$/);

      await requestForm.fill({
        title,
        description: 'Vazamento na pia da área comum (teste E2E).',
        area: 'Elétrica',
      });
      const created = page.waitForResponse(
        (r) =>
          r.url().endsWith('/api/request') && r.request().method() === 'POST',
      );
      await requestForm.submit.click();
      const response = await created;
      expect(response.status()).toBe(201);
      testData.trackRequest(((await response.json()) as { id: string }).id);

      await expect(page).toHaveURL(/\/dashboard\/requests$/);
      const card = requestsPage.card(title);
      await expect(card).toBeVisible();
      await expect(card).toContainText('Aberto');
      await expect(card).toContainText('Elétrica');

      await page.reload();
      await expect(requestsPage.card(title)).toBeVisible();
    },
  );

  test(
    'REQ-02 campos obrigatórios vazios não enviam a solicitação',
    { tag: '@regression' },
    async ({ page, requestForm }) => {
      const posts: string[] = [];
      page.on('request', (r) => {
        if (r.method() === 'POST' && r.url().endsWith('/api/request')) {
          posts.push(r.url());
        }
      });

      await requestForm.goto();
      await requestForm.submit.click();

      await expect(requestForm.title).toHaveJSProperty(
        'validity.valueMissing',
        true,
      );
      await expect(requestForm.description).toHaveJSProperty(
        'validity.valueMissing',
        true,
      );
      await expect(page).toHaveURL(/\/dashboard\/requests\/new$/);
      expect(posts).toHaveLength(0);
    },
  );

  test(
    'REQ-03 erro 500 da API aparece no formulário e mantém os dados',
    { tag: '@regression' },
    async ({ page, requestForm, testData }) => {
      // Mock só para este cenário (difícil de reproduzir com o back real).
      // O corpo imita o formato do AllExceptionsFilter da API.
      await page.route('**/api/request', async (route) => {
        if (route.request().method() !== 'POST') return route.fallback();
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 500,
            message: 'Erro interno do servidor',
            path: '/request',
          }),
        });
      });
      const title = testData.uniqueTitle('erro-500');

      await requestForm.goto();
      await requestForm.fill({ title, description: 'Teste de erro da API.' });
      await requestForm.submit.click();

      await expect(page.getByText('Erro interno do servidor')).toBeVisible();
      await expect(page).toHaveURL(/\/dashboard\/requests\/new$/);
      await expect(requestForm.title).toHaveValue(title);
    },
  );

  test(
    'REQ-10 busca e filtros de área e status',
    { tag: '@regression' },
    async ({ requestsPage, testData }) => {
      // Criada pela API com área Hidráulica e status Aberto.
      const request = await testData.createRequest('filtros');

      await requestsPage.goto();
      await requestsPage.search.fill(request.title);
      await expect(requestsPage.card(request.title)).toBeVisible();

      await requestsPage.chooseFilter(requestsPage.areaFilter, 'Elétrica');
      await expect(requestsPage.emptyFiltered).toBeVisible();

      await requestsPage.chooseFilter(requestsPage.areaFilter, 'Hidráulica');
      await expect(requestsPage.card(request.title)).toBeVisible();

      await requestsPage.chooseFilter(requestsPage.statusFilter, 'Pendente');
      await expect(requestsPage.emptyFiltered).toBeVisible();

      await requestsPage.chooseFilter(requestsPage.statusFilter, 'Aberto');
      await expect(requestsPage.card(request.title)).toBeVisible();
    },
  );
});
