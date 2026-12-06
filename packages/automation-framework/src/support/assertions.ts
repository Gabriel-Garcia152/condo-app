import type { Logger } from 'pino';
import { logEvent } from '../core/logger';
import type { HttpResponse } from '../core/request-manager';
import type { TestContext } from '../core/test-context';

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

export interface SoftCheckResult {
  name: string;
  passed: boolean;
  error?: string;
}

export interface SoftAssertionFailure {
  name: string;
  message: string;
}

/**
 * Acumulador de verificações suaves (soft assertions): executa múltiplas
 * checagens registrando falhas sem interromper o teste até `assertAll()`.
 */
export class SoftAssertions {
  private readonly results: SoftCheckResult[] = [];
  private readonly failures: SoftAssertionFailure[] = [];

  constructor(
    private readonly logger?: Logger,
    private readonly context?: TestContext,
  ) {}

  check(name: string, assertion: () => void): boolean {
    try {
      assertion();
      this.recordPass(name);
      return true;
    } catch (error) {
      this.recordFail(name, error);
      return false;
    }
  }

  async checkAsync(
    name: string,
    assertion: () => Promise<void>,
  ): Promise<boolean> {
    try {
      await assertion();
      this.recordPass(name);
      return true;
    } catch (error) {
      this.recordFail(name, error);
      return false;
    }
  }

  expectStatus(
    response: HttpResponse,
    status: number,
    label?: string,
  ): boolean {
    return this.check(label ?? `status === ${status}`, () => {
      expectStatus(response, status);
    });
  }

  expectBodyMatch(
    response: HttpResponse,
    expected: Record<string, unknown>,
    label?: string,
  ): boolean {
    return this.check(label ?? 'body match', () => {
      expectBodyMatch(response, expected);
    });
  }

  hasFailures(): boolean {
    return this.failures.length > 0;
  }

  getFailures(): readonly SoftAssertionFailure[] {
    return [...this.failures];
  }

  getResults(): readonly SoftCheckResult[] {
    return [...this.results];
  }

  assertAll(): void {
    if (this.failures.length === 0) {
      return;
    }
    const details = this.failures
      .map(
        (failure, index) =>
          `${index + 1}. [${failure.name}] ${failure.message}`,
      )
      .join('\n');
    throw new Error(
      `Soft assertions falharam (${this.failures.length}):\n${details}`,
    );
  }

  private recordPass(name: string): void {
    this.results.push({ name, passed: true });
    if (this.logger) {
      logEvent(this.logger, 'assertion', {
        mode: 'soft',
        name,
        outcome: 'passed',
        testCase: this.context?.testCase ?? 'setup',
        correlationId: this.context?.correlationId,
      });
    }
  }

  private recordFail(name: string, error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    this.results.push({ name, passed: false, error: message });
    this.failures.push({ name, message });
    if (this.logger) {
      logEvent(this.logger, 'assertion', {
        mode: 'soft',
        name,
        outcome: 'failed',
        error: message,
        testCase: this.context?.testCase ?? 'setup',
        correlationId: this.context?.correlationId,
      });
    }
  }
}

export function createSoftAssertions(
  logger?: Logger,
  context?: TestContext,
): SoftAssertions {
  return new SoftAssertions(logger, context);
}
