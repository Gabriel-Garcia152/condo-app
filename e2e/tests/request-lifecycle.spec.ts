import { test, expect } from '../fixtures/test';
import { storageStatePath } from '../fixtures/users';

/**
 * Cada teste cria a própria solicitação OPEN pela API (como morador) e a
 * fixture `testData` a apaga no final. Assim os testes não dependem de ordem
 * nem de dados deixados por outro teste.
 */

test.describe('Detalhe da solicitação (morador)', () => {
  test.use({ storageState: storageStatePath('resident') });

  test(
    'REQ-04 detalhe mostra título, descrição e status',
    { tag: '@regression' },
    async ({ page, requestDetail, testData }) => {
      const request = await testData.createRequest('detalhe');

      await requestDetail.goto(request.id);

      await expect(page.getByText(request.title)).toBeVisible();
      await expect(page.getByText(request.description)).toBeVisible();
      await expect(requestDetail.status('Aberto')).toBeVisible();
    },
  );

  test(
    'REQ-08 morador não vê ações de status nem exclusão',
    { tag: '@regression' },
    async ({ page, requestDetail, testData }) => {
      const request = await testData.createRequest('sem-acoes');

      await requestDetail.goto(request.id);
      await expect(page.getByText(request.title)).toBeVisible();

      await expect(requestDetail.editButton).toBeVisible();
      await expect(requestDetail.action('Aprovar Solicitação')).toHaveCount(0);
      await expect(requestDetail.action('Recusar')).toHaveCount(0);
      await expect(requestDetail.deleteButton).toHaveCount(0);
    },
  );

  test(
    'REQ-05 dono edita a própria solicitação e a edição persiste',
    { tag: '@regression' },
    async ({ page, requestDetail, testData }) => {
      const request = await testData.createRequest('edicao');
      const newTitle = testData.uniqueTitle('editada');

      await requestDetail.goto(request.id);
      await requestDetail.editButton.click();
      await expect(requestDetail.dialog).toBeVisible();
      await requestDetail.dialog.getByLabel('Título').fill(newTitle);
      await requestDetail.dialog
        .getByRole('button', { name: 'Salvar' })
        .click();

      await expect(requestDetail.dialog).toBeHidden();
      await expect(page.getByText(newTitle)).toBeVisible();

      await page.reload();
      await expect(page.getByText(newTitle)).toBeVisible();
      await expect(page.getByText(request.title)).toHaveCount(0);
    },
  );
});

test.describe('Máquina de status (síndico)', () => {
  test.use({ storageState: storageStatePath('syndic') });

  test(
    'REQ-06 síndico aprova solicitação aberta',
    { tag: ['@smoke', '@regression'] },
    async ({ page, requestDetail, testData }) => {
      const request = await testData.createRequest('aprovacao');

      await requestDetail.goto(request.id);
      await expect(requestDetail.status('Aberto')).toBeVisible();
      await requestDetail.action('Aprovar Solicitação').click();

      await expect(requestDetail.status('Pendente')).toBeVisible();
      await expect(requestDetail.history).toBeVisible();
      await expect(page.getByText('Aberto → Pendente')).toBeVisible();
      await expect(requestDetail.action('Aprovar Solicitação')).toHaveCount(0);
    },
  );

  test(
    'REQ-07 síndico recusa solicitação aberta',
    { tag: '@regression' },
    async ({ page, requestDetail, testData }) => {
      const request = await testData.createRequest('recusa');

      await requestDetail.goto(request.id);
      await requestDetail.action('Recusar').click();

      await expect(requestDetail.status('Cancelada')).toBeVisible();
      await expect(page.getByText('Aberto → Cancelada')).toBeVisible();
    },
  );

  test(
    'REQ-09 síndico exclui solicitação após confirmar no diálogo',
    { tag: '@regression' },
    async ({ page, requestDetail, requestsPage, testData }) => {
      const request = await testData.createRequest('exclusao');

      await requestDetail.goto(request.id);
      await requestDetail.deleteButton.click();
      await expect(requestDetail.dialog).toContainText(
        'Tem certeza que deseja excluir esta solicitação?',
      );
      await requestDetail.dialog
        .getByRole('button', { name: 'Excluir', exact: true })
        .click();

      await expect(page).toHaveURL(/\/dashboard\/requests$/);
      await expect(requestsPage.heading).toBeVisible();
      await requestsPage.search.fill(request.title);
      await expect(requestsPage.emptyFiltered).toBeVisible();
    },
  );
});
