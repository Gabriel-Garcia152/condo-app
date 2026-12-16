import {
  test as base,
  expect,
  request as playwrightRequest,
  type APIRequestContext,
} from '@playwright/test';
import { randomUUID } from 'crypto';
import { env, runId } from './env';
import { storageStatePath, type Persona } from './users';
import { LoginPage } from '../pages/login.page';
import { DashboardShell } from '../pages/dashboard-shell.page';
import { RequestsPage } from '../pages/requests.page';
import { RequestFormPage } from '../pages/request-form.page';
import { RequestDetailPage } from '../pages/request-detail.page';

export interface CreatedRequest {
  id: string;
  title: string;
  description: string;
}

/**
 * Dados de teste criados pela própria API da aplicação (atrás do proxy
 * /api do front), autenticada com o storageState do perfil. Tudo que é
 * criado é registrado e apagado no teardown do teste, como PLATFORM_ADMIN.
 */
export interface TestData {
  /** Texto único desta execução, com o prefixo `E2E-<runId>-`. */
  uniqueTitle(label: string): string;
  /** E-mail único desta execução, com o prefixo `e2e-<runId>-`. */
  uniqueEmail(label: string): string;
  /** Cria uma solicitação OPEN como morador, via API. */
  createRequest(label: string): Promise<CreatedRequest>;
  /** Registra uma solicitação criada pela interface para limpeza. */
  trackRequest(id: string): void;
  /** Registra um e-mail cadastrado pela interface para limpeza. */
  trackUserEmail(email: string): void;
  /** Contexto HTTP autenticado como o perfil informado. */
  apiAs(persona: Persona): Promise<APIRequestContext>;
}

interface Fixtures {
  loginPage: LoginPage;
  shell: DashboardShell;
  requestsPage: RequestsPage;
  requestForm: RequestFormPage;
  requestDetail: RequestDetailPage;
  testData: TestData;
}

function shortId(): string {
  return randomUUID().slice(0, 8);
}

export const test = base.extend<Fixtures>({
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  shell: async ({ page }, use) => use(new DashboardShell(page)),
  requestsPage: async ({ page }, use) => use(new RequestsPage(page)),
  requestForm: async ({ page }, use) => use(new RequestFormPage(page)),
  requestDetail: async ({ page }, use) => use(new RequestDetailPage(page)),

  // O Playwright exige o objeto de fixtures como 1º parâmetro, mesmo vazio.
  // eslint-disable-next-line no-empty-pattern
  testData: async ({}, use) => {
    const contexts = new Map<Persona, APIRequestContext>();
    const requestIds = new Set<string>();
    const userEmails = new Set<string>();

    const apiAs = async (persona: Persona) => {
      let ctx = contexts.get(persona);
      if (!ctx) {
        ctx = await playwrightRequest.newContext({
          baseURL: `${env.baseUrl}/api/`,
          storageState: storageStatePath(persona),
        });
        contexts.set(persona, ctx);
      }
      return ctx;
    };

    const data: TestData = {
      uniqueTitle: (label) => `E2E-${runId}-${label}-${shortId()}`,
      uniqueEmail: (label) => `e2e-${runId}-${label}-${shortId()}@example.com`,
      apiAs,
      trackRequest: (id) => requestIds.add(id),
      trackUserEmail: (email) => userEmails.add(email.toLowerCase()),
      async createRequest(label) {
        const resident = await apiAs('resident');
        const meResponse = await resident.get('users/me');
        expect(meResponse.ok(), 'GET /users/me como morador').toBeTruthy();
        const me = (await meResponse.json()) as { condominiumId: string };

        const title = data.uniqueTitle(label);
        const description = `Criada pelo teste E2E (${label}).`;
        const response = await resident.post('request', {
          data: {
            title,
            description,
            area: 'HYDRAULIC',
            condominiumId: me.condominiumId,
          },
        });
        expect(response.status(), 'POST /request como morador').toBe(201);
        const { id } = (await response.json()) as { id: string };
        requestIds.add(id);
        return { id, title, description };
      },
    };

    await use(data);

    // Limpeza: apaga só o que este teste criou. 404 significa que o próprio
    // teste já excluiu (ex.: teste de exclusão).
    const admin = await apiAs('admin');
    for (const id of requestIds) {
      const response = await admin.delete(`request/${id}`);
      if (![204, 404].includes(response.status())) {
        console.warn(`Limpeza: DELETE /request/${id} -> ${response.status()}`);
      }
    }
    if (userEmails.size > 0) {
      const response = await admin.get('users');
      const list = response.ok()
        ? ((await response.json()) as { id: string; email: string }[])
        : [];
      for (const user of list) {
        if (userEmails.has(user.email.toLowerCase())) {
          await admin.delete(`users/${user.id}`);
        }
      }
    }
    for (const ctx of contexts.values()) {
      await ctx.dispose();
    }
  },
});

export { expect };
