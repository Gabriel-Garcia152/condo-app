import {
  SoftAssertions,
  createSoftAssertions,
  expectBodyMatch,
  expectStatus,
} from './assertions';
import type { HttpResponse } from '../core/request-manager';
import { TestContext } from '../core/test-context';
import type { AutomationConfig } from '../config/config.loader';
import pino, { type Logger } from 'pino';

const baseConfig: AutomationConfig = {
  apiRoot: '/repo/apps/api',
  repoRoot: '/repo',
  runId: 'soft-run',
  workerId: '1',
  prefix: 'E2E-soft-',
  emailPrefix: 'e2e-soft-',
  artifactDir: '/tmp/artifacts',
  logDir: '/tmp/artifacts/logs',
  reportDir: '/tmp/artifacts/reports',
  logLevel: 'silent',
  failFast: false,
};

const sampleResponse = (
  status = 200,
  body: Record<string, unknown> = { ok: true, role: 'RESIDENT' },
): HttpResponse => ({
  status,
  headers: {},
  body,
});

describe('assertions & SoftAssertions', () => {
  it('valida expectStatus e expectBodyMatch no modo rígido', () => {
    const res = sampleResponse(201, { id: 'req-1', status: 'OPEN' });

    expect(() => expectStatus(res, 201)).not.toThrow();
    expect(() => expectBodyMatch(res, { id: 'req-1' })).not.toThrow();
    expect(() => expectStatus(res, 200)).toThrow(
      /Status esperado 200, recebido 201/,
    );
    expect(() => expectBodyMatch(res, { status: 'CLOSED' })).toThrow(
      /Campo "status" diverge do esperado/,
    );
  });

  it('acumula múltiplas falhas no modo suave sem interromper o fluxo', () => {
    const soft = new SoftAssertions();
    const res = sampleResponse(400, { status: 'ERROR', count: 0 });

    const first = soft.expectStatus(res, 200, 'status 200');
    const second = soft.expectBodyMatch(
      res,
      { status: 'OK' },
      'body status OK',
    );
    const third = soft.check('count positivo', () => {
      expect(res.body.count).toBeGreaterThan(0);
    });
    const fourth = soft.check('header object presente', () => {
      expect(res.headers).toBeDefined();
    });

    expect(first).toBe(false);
    expect(second).toBe(false);
    expect(third).toBe(false);
    expect(fourth).toBe(true);
    expect(soft.hasFailures()).toBe(true);
    expect(soft.getResults()).toHaveLength(4);
    expect(soft.getFailures()).toHaveLength(3);

    expect(() => soft.assertAll()).toThrow(
      /Soft assertions falharam \(3\):[\s\S]*\[status 200\][\s\S]*\[body status OK\][\s\S]*\[count positivo\]/,
    );
  });

  it('suporta checagens assíncronas e não lança quando todas passam', async () => {
    const logger = pino({ level: 'silent' });
    const ctx = new TestContext(baseConfig, 'SoftSuite');
    const soft = createSoftAssertions(logger, ctx);

    const passed = await soft.checkAsync('async ok', async () => {
      await Promise.resolve();
      expect(1 + 1).toBe(2);
    });

    expect(passed).toBe(true);
    expect(soft.hasFailures()).toBe(false);
    expect(() => soft.assertAll()).not.toThrow();
  });

  it('registra eventos assertion no logger durante execuções soft', () => {
    const info = jest.fn();
    const fakeLogger = { info } as unknown as Logger;
    const ctx = new TestContext(baseConfig, 'SoftSuite');
    ctx.beginTest('valida payload');

    const soft = createSoftAssertions(fakeLogger, ctx);
    soft.check('ok', () => undefined);
    soft.check('falha', () => {
      throw new Error('campo ausente');
    });

    expect(info).toHaveBeenCalledTimes(2);
    expect(info).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        event: 'assertion',
        mode: 'soft',
        name: 'ok',
        outcome: 'passed',
        testCase: 'valida payload',
      }),
      'assertion',
    );
    expect(info).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        event: 'assertion',
        mode: 'soft',
        name: 'falha',
        outcome: 'failed',
        error: 'campo ausente',
      }),
      'assertion',
    );
  });
});
