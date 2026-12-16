import { test, expect } from '../fixtures/test';
import { storageStatePath, users } from '../fixtures/users';

/**
 * Usa o prestador "pintor" de propósito: nenhum outro teste verifica o nome
 * dele, então trocar o nome aqui não interfere nos testes em paralelo.
 */
test.describe('Perfil do usuário', () => {
  test.use({ storageState: storageStatePath('painter') });

  test.afterEach(async ({ testData }) => {
    // Devolve o nome original do seed, mesmo se o teste falhar no meio.
    const api = await testData.apiAs('painter');
    const response = await api.patch('users/me', {
      data: { name: users.painter.name },
    });
    expect(response.ok(), 'PATCH /users/me (restaura nome)').toBeTruthy();
  });

  test(
    'PROF-01 editar o nome mostra sucesso e persiste após recarregar',
    { tag: '@regression' },
    async ({ page, shell, testData }) => {
      const newName = testData.uniqueTitle('Pintor');

      // Navegação pelo menu (como o usuário faz).
      await page.goto('/dashboard');
      await shell.navLink('Meu Perfil').click();
      const nameInput = page.getByLabel('Nome', { exact: true });
      await expect(nameInput).toHaveValue(users.painter.name);

      await nameInput.fill(newName);
      await page.getByRole('button', { name: 'Salvar alterações' }).click();

      await expect(
        page.getByText('Perfil atualizado com sucesso.'),
      ).toBeVisible();
      await expect(page.getByRole('complementary')).toContainText(newName);

      await page.reload();
      await expect(page.getByRole('complementary')).toContainText(newName);
    },
  );

  test(
    'PROF-02 abrir /dashboard/profile direto mostra o nome atual no campo',
    { tag: '@regression' },
    async ({ page }) => {
      // BUG-01 (docs/testes-e2e.md): o campo "Nome" é inicializado com
      // useState(user?.name) antes de o usuário carregar. Ao abrir a página
      // pela URL (ou recarregar), o campo fica vazio e o botão Salvar fica
      // desabilitado. Remover test.fail() quando o bug for corrigido.
      test.fail(true, 'BUG-01: campo Nome vazio ao abrir o perfil pela URL');

      await page.goto('/dashboard/profile');

      await expect(page.getByLabel('Nome', { exact: true })).toHaveValue(
        users.painter.name,
        { timeout: 5_000 },
      );
    },
  );
});
