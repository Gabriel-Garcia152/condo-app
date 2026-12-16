import type { Locator, Page } from '@playwright/test';

/** Layout comum do painel: menu lateral, saudação e botão Sair. */
export class DashboardShell {
  readonly nav: Locator;
  readonly logoutButton: Locator;

  constructor(private readonly page: Page) {
    this.nav = page.getByRole('navigation');
    this.logoutButton = page.getByRole('button', { name: 'Sair' });
  }

  welcome(name: string): Locator {
    return this.page.getByText(`Bem-vindo, ${name}`);
  }

  navLink(label: string): Locator {
    return this.nav.getByRole('link', { name: label, exact: true });
  }
}
