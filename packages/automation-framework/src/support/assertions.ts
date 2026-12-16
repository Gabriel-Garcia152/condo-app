import type { HttpResponse } from '../core/request-manager';

export function expectStatus(response: HttpResponse, status: number): void {
  if (response.status !== status) {
    throw new Error(`Status esperado ${status}, recebido ${response.status}`);
  }
}

export function expectBodyMatch(
  response: HttpResponse,
  expected: Record<string, unknown>,
): void {
  const body: unknown = response.body;
  if (typeof body !== 'object' || body === null) {
    throw new Error('Corpo da resposta não é um objeto');
  }
  for (const [key, value] of Object.entries(expected)) {
    if ((body as Record<string, unknown>)[key] !== value) {
      throw new Error(`Campo "${key}" diverge do esperado`);
    }
  }
}
