import { test as setup, expect } from '@playwright/test';
import { seedPassword } from '../fixtures/env';
import { storageStatePath, users, type Persona } from '../fixtures/users';
import { LoginPage } from '../pages/login.page';

/**
 * Projeto "setup": faz login pela interface uma vez por perfil e grava os
 * cookies de sessão em e2e/.auth/<perfil>.json (ignorado pelo git). Os demais
 * testes reaproveitam esse estado com `test.use({ storageState })`.
 */
const personas: Persona[] = ['resident', 'syndic', 'admin', 'painter'];

for (const persona of personas) {
  setup(`autentica ${persona}`, async ({ page }) => {
    const { email, name } = users[persona];
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(email, seedPassword());

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(`Bem-vindo, ${name}`)).toBeVisible();

    await page.context().storageState({ path: storageStatePath(persona) });
  });
}
