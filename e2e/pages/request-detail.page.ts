import type { Locator, Page } from '@playwright/test';

/** Detalhe em /dashboard/requests/:id. */
export class RequestDetailPage {
  readonly history: Locator;
  readonly editButton: Locator;
  readonly deleteButton: Locator;
  readonly dialog: Locator;

  constructor(private readonly page: Page) {
    this.history = page.getByText('Histórico', { exact: true });
    this.editButton = page.getByRole('button', { name: 'Editar' });
    this.deleteButton = page.getByRole('button', {
      name: 'Excluir Solicitação',
    });
    this.dialog = page.getByRole('dialog');
  }

  async goto(id: string): Promise<void> {
    await this.page.goto(`/dashboard/requests/${id}`);
  }

  /** Botão de transição de status (ex.: "Aprovar Solicitação", "Recusar"). */
  action(label: string): Locator {
    return this.page.getByRole('button', { name: label, exact: true });
  }

  /** Selo de status no cabeçalho do card (ex.: "Aberto", "Pendente"). */
  status(label: string): Locator {
    return this.page.getByText(label, { exact: true }).first();
  }
}
