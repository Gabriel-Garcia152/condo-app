import { DataProvider } from './data-provider';
import { TestContext } from '../core/test-context';
import type { AutomationConfig } from '../config/config.loader';

const config: AutomationConfig = {
  apiRoot: '/repo/apps/api',
  repoRoot: '/repo',
  runId: 'data-run',
  workerId: '1',
  prefix: 'E2E-data-',
  emailPrefix: 'e2e-data-',
  artifactDir: '/tmp/artifacts',
  logDir: '/tmp/artifacts/logs',
  reportDir: '/tmp/artifacts/reports',
  logLevel: 'silent',
  failFast: false,
};

describe('DataProvider', () => {
  const provider = new DataProvider(__dirname);

  it('carrega e valida datasets JSON', () => {
    const schema = provider.loadSchema('schemas/auth-login.schema.json');
    const cases = provider.load('datasets/auth-login-cases.json');

    expect(cases.length).toBeGreaterThan(0);
    expect(provider.validate(cases, schema)).toEqual([]);
  });

  it('carrega datasets CSV com campos JSON escapados', () => {
    const schema = provider.loadSchema(
      'schemas/request-validation.schema.json',
    );
    const cases = provider.load('datasets/request-validation.csv');

    expect(cases.length).toBeGreaterThan(3);
    expect(cases.map((testCase) => testCase.id)).toEqual(
      expect.arrayContaining(['area-invalida', 'campo-extra']),
    );
    expect(provider.validate(cases, schema)).toEqual([]);
    expect(cases[0].expected.status).toBe(400);
    expect(cases[0].input.area).toBe('UNKNOWN');
  });

  it('resolve variáveis de contexto nos datasets', () => {
    const context = new TestContext(config, 'Data');
    context.set('adminEmail', 'admin@condo.app');
    context.set('runId', config.runId);
    const cases = provider.load('datasets/auth-login-cases.json');

    const [resolved] = provider.resolve(cases, context);

    expect(resolved.input.email).toBe('admin@condo.app');
    expect(cases[0].input.email).toBe('{{ctx.adminEmail}}');
  });
});
