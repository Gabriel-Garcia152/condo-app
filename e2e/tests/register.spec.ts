import { randomUUID } from 'crypto';
import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures/test';

/** Senha descartável que atende à regra da API (maiúscula, minúscula, número, 8+). */
function throwawayPassword(): string {
  return `E2e${randomUUID().slice(0, 8)}x9`;
}

function registerForm(page: Page) {
  return {
    name: page.getByLabel('Nome Completo'),
    email: page.getByLabel('E-mail'),
    password: page.getByLabel('Senha', { exact: true }),
    confirm: page.getByLabel('Confirmar Senha'),
    submit: page.getByRole('button', { name: 'Cadastrar' }),
  };
}

test.describe('Cadastro', () => {
  test(
    'AUTH-07 senhas diferentes bloqueiam o envio',
    { tag: '@regression' },
    async ({ page, testData }) => {
      const sent: string[] = [];
      page.on('request', (r) => {
        if (r.url().includes('/api/auth/register')) sent.push(r.url());
      });

      await page.goto('/register');
      const form = registerForm(page);
      await form.name.fill('Usuário E2E');
      await form.email.fill(testData.uniqueEmail('senha-diferente'));
      await form.password.fill(throwawayPassword());
      await form.confirm.fill(throwawayPassword());
      await form.submit.click();

      await expect(page.getByText('As senhas não coincidem.')).toBeVisible();
      await expect(page).toHaveURL(/\/register$/);
      expect(sent).toHaveLength(0);
    },
  );

  test(
    'AUTH-08 cadastro válido pede confirmação por e-mail',
    { tag: '@regression' },
    async ({ page, testData }) => {
      const email = testData.uniqueEmail('cadastro');
      testData.trackUserEmail(email);
      const password = throwawayPassword();

      await page.goto('/register');
      const form = registerForm(page);
      await form.name.fill('Usuário E2E');
      await form.email.fill(email);
      await form.password.fill(password);
      await form.confirm.fill(password);
      await form.submit.click();

      await expect(
        page.getByText('Verifique seu e-mail', { exact: true }),
      ).toBeVisible();
      await expect(page.getByText(email, { exact: true })).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Reenviar e-mail de confirmação' }),
      ).toBeVisible();
    },
  );
});
