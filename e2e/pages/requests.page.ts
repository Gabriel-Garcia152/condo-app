import type { Locator, Page } from '@playwright/test';

/** Lista em /dashboard/requests. */
export class RequestsPage {
  readonly heading: Locator;
  /** Subtítulo com o nome do condomínio (carregado depois da lista). */
  readonly subtitle: Locator;
  readonly loading: Locator;
  readonly newRequest: Locator;
  readonly search: Locator;
  readonly areaFilter: Locator;
  readonly statusFilter: Locator;
  readonly emptyFiltered: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Solicitações' });
    this.subtitle = page.getByRole('main').getByRole('paragraph').first();
    this.loading = page.getByText('Carregando...');
    this.newRequest = page.getByRole('link', { name: 'Nova Solicitação' });
    this.search = page.getByPlaceholder(
      'Buscar por título, descrição ou autor...',
    );
    this.areaFilter = page.getByRole('combobox', {
      name: 'Filtrar por categoria',
    });
    this.statusFilter = page.getByRole('combobox', {
      name: 'Filtrar por status',
    });
    this.emptyFiltered = page.getByText(
      'Nenhuma solicitação encontrada com esses filtros.',
    );
  }

  async goto(): Promise<void> {
    await this.page.goto('/dashboard/requests');
  }

  /** Card da solicitação (o card inteiro é um link para o detalhe). */
  card(title: string): Locator {
    return this.page.getByRole('link').filter({ hasText: title });
  }

  async chooseFilter(filter: Locator, option: string): Promise<void> {
    await filter.click();
    await this.page.getByRole('option', { name: option, exact: true }).click();
  }
}
