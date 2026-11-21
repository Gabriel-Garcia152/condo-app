import { createDefaultDataProvider } from '@condo-app/automation-framework';
import { login, logout } from './helpers/auth';
import { SEED_PASSWORD, SEED_USERS } from './e2e-env';
import { setupE2eSuite } from './framework';

describe('Auth (e2e)', () => {
  const suite = setupE2eSuite('Auth');
  const anonymous = () => suite.request.as('anonymous');

  it('faz login dos usuários do seed e retorna o usuário atual', async () => {
    for (const [index, email] of [
      SEED_USERS.admin,
      SEED_USERS.syndic,
      SEED_USERS.resident,
    ].entries()) {
      const agent = suite.newAgent(`auth-seed-${index}`);
      const response = await login(agent, email);

      expect(response.headers['set-cookie']).toBeDefined();
      expect(response.body.user).toMatchObject({ email });

      const me = await agent.get('/users/me').expect(200);
      expect(me.body.email).toBe(email);
      await logout(agent);
    }
  });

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

  it('protege rotas autenticadas e aplica RBAC', async () => {
    await anonymous().get('/users/me').expect(401);

    const resident = suite.newAgent('auth-rbac-resident');
    await login(resident, SEED_USERS.resident, SEED_PASSWORD);
    await resident.get('/users').expect(403);

    const admin = suite.newAgent('auth-rbac-admin');
    await login(admin, SEED_USERS.admin);
    await admin.get('/users').expect(200);
    await logout(admin);
  });
});
