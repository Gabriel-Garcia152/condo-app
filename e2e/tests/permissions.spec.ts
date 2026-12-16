import { test, expect } from '../fixtures/test';
import { storageStatePath, users, type Persona } from '../fixtures/users';

/** Itens do menu lateral por perfil (NAV_ITEMS em dashboard-shell.tsx). */
const menuByPersona: Record<
  Extract<Persona, 'resident' | 'syndic' | 'admin'>,
  { visible: string[]; hidden: string[] }
> = {
  resident: {
    visible: ['Solicitações', 'Meu Perfil'],
    hidden: ['Moradores', 'Estatísticas', 'Bloqueios', 'Administração'],
  },
  syndic: {
    visible: [
      'Solicitações',
      'Moradores',
      'Estatísticas',
      'Bloqueios',
      'Meu Perfil',
    ],
    hidden: ['Administração'],
  },
  admin: {
    visible: [
      'Solicitações',
      'Moradores',
      'Bloqueios',
      'Administração',
      'Meu Perfil',
    ],
    hidden: ['Estatísticas'],
  },
};

for (const [persona, menu] of Object.entries(menuByPersona)) {
  test.describe(`PERM-01 menu do perfil ${persona}`, () => {
    test.use({ storageState: storageStatePath(persona as Persona) });

    test(
      `PERM-01 ${persona} vê apenas os itens do seu papel`,
      { tag: ['@smoke', '@regression'] },
      async ({ page, shell }) => {
        await page.goto('/dashboard');
        await expect(
          shell.welcome(users[persona as Persona].name),
        ).toBeVisible();

        for (const label of menu.visible) {
          await expect(shell.navLink(label)).toBeVisible();
        }
        for (const label of menu.hidden) {
          await expect(shell.navLink(label)).toHaveCount(0);
        }
      },
    );
  });
}

test.describe('Acesso direto por URL', () => {
  test.use({ storageState: storageStatePath('resident') });

  test(
    'PERM-02 morador que abre /dashboard/admin vê acesso restrito',
    { tag: '@regression' },
    async ({ page }) => {
      await page.goto('/dashboard/admin');

      await expect(
        page.getByRole('heading', { name: 'Acesso restrito' }),
      ).toBeVisible();
      await expect(
        page.getByText('Apenas administradores do sistema podem acessar'),
      ).toBeVisible();
    },
  );
});
