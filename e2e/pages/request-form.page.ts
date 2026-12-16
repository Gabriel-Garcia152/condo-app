import type { Locator, Page } from '@playwright/test';

export interface RequestData {
  title: string;
  description: string;
  /** Rótulo exibido no select "Área" (ex.: "Elétrica"). */
  area?: string;
}

/** Formulário em /dashboard/requests/new. */
export class RequestFormPage {
  readonly title: Locator;
  readonly description: Locator;
  readonly area: Locator;
  readonly submit: Locator;
  readonly error: Locator;

  constructor(private readonly page: Page) {
    this.title = page.getByLabel('Título');
    this.description = page.getByLabel('Descrição');
    this.area = page.getByLabel('Área');
    this.submit = page.getByRole('button', { name: 'Criar Solicitação' });
    this.error = page.getByText(/Dados inválidos|Ocorreu um erro inesperado/);
  }

  async goto(): Promise<void> {
    await this.page.goto('/dashboard/requests/new');
  }

  async fill(data: RequestData): Promise<void> {
    await this.title.fill(data.title);
    await this.description.fill(data.description);
    if (data.area) {
      await this.area.selectOption({ label: data.area });
    }
  }
}
