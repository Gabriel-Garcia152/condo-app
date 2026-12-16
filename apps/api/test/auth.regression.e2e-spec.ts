import { createDefaultDataProvider } from '@condo-app/automation-framework';
import { login, logout } from './helpers/auth';
import { SEED_USERS } from './e2e-env';
import { setupE2eSuite } from './framework';

describe('Auth regression (e2e)', () => {
  const suite = setupE2eSuite('Auth regression', {
    tier: 'regression',
    speed: 'fast',
  });
  const anonymous = () => suite.request.as('anonymous');

  it('renova a sessão pelo cookie de refresh', async () => {
    const agent = suite.newAgent('auth-refresh');
    await login(agent, SEED_USERS.resident);

    const refreshed = await agent.post('/auth/refresh').expect(200);
    expect(refreshed.body.user.email).toBe(SEED_USERS.resident);

    await agent.get('/users/me').expect(200);
  });

  it('encerra a sessão e limpa os cookies', async () => {
    const agent = suite.newAgent('auth-logout');
    await login(agent, SEED_USERS.resident);
    await logout(agent);

    await agent.get('/users/me').expect(401);
    await agent.post('/auth/refresh').expect(401);
  });

  it('rejeita credenciais inválidas usando dataset validado', async () => {
    const provider = createDefaultDataProvider();
    const schema = provider.loadSchema('schemas/auth-login.schema.json');
    const cases = provider
      .resolve(provider.load('datasets/auth-login-cases.json'), suite.ctx)
      .filter((testCase) => testCase.id !== 'login-valido-admin');

    expect(provider.validate(cases, schema)).toEqual([]);
    expect(cases.length).toBeGreaterThan(0);

    for (const testCase of cases) {
      const response = await anonymous()
        .post(testCase.endpoint)
        .send(testCase.input)
        .expect(testCase.expected.status);
      expect(response.status).toBe(testCase.expected.status);
    }
  });
});
