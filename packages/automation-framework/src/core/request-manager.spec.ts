import pino from 'pino';
import {
  RequestManager,
  type HttpAgent,
  type HttpTest,
} from './request-manager';
import { TestContext } from './test-context';
import type { AutomationConfig } from '../config/config.loader';

const config: AutomationConfig = {
  apiRoot: '/repo/apps/api',
  repoRoot: '/repo',
  runId: 'unit-run',
  workerId: '1',
  prefix: 'E2E-unit-',
  emailPrefix: 'e2e-unit-',
  artifactDir: '/tmp/artifacts',
  logDir: '/tmp/artifacts/logs',
  reportDir: '/tmp/artifacts/reports',
  logLevel: 'silent',
  failFast: false,
};

function fakeTest(): HttpTest {
  const response = { status: 200, headers: {}, body: { ok: true } };
  const test = {
    status: response.status,
    headers: response.headers,
    body: response.body,
    query: () => test,
    send: () => test,
    field: () => test,
    attach: () => test,
    redirects: () => test,
    expect: () => test,
    then: (
      onFulfilled?: (value: typeof response) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) => Promise.resolve(response).then(onFulfilled, onRejected),
  };
  return test as unknown as HttpTest;
}

describe('RequestManager', () => {
  const logger = pino({ level: 'silent' });

  beforeEach(() => {
    RequestManager.reset();
  });

  it('mantém uma única instância e reutiliza agentes registrados', () => {
    const context = new TestContext(config, 'Unit');
    const manager = RequestManager.configure({ config, logger, context });
    const agent = {
      get: () => fakeTest(),
      post: () => fakeTest(),
      put: () => fakeTest(),
      patch: () => fakeTest(),
      delete: () => fakeTest(),
    } as HttpAgent;

    manager.registerAgent('anonymous', agent);

    expect(RequestManager.getInstance()).toBe(manager);
    expect(manager.as('anonymous')).toBe(manager.as('anonymous'));
    expect(() => manager.as('inexistente')).toThrow(/não registrado/);
  });

  it('encamina requisições pelo agente ativo', async () => {
    const context = new TestContext(config, 'Unit');
    const get = jest.fn(() => fakeTest());
    const manager = RequestManager.configure({ config, logger, context });
    manager.registerAgent('resident', {
      get,
      post: () => fakeTest(),
      put: () => fakeTest(),
      patch: () => fakeTest(),
      delete: () => fakeTest(),
    });

    const response = await manager.as('resident').get('/users/me').expect(200);

    expect(get).toHaveBeenCalledWith('/users/me');
    expect(response.status).toBe(200);
  });
});
