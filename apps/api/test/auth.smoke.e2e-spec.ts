import { login, logout } from './helpers/auth';
import { SEED_PASSWORD, SEED_USERS } from './e2e-env';
import { setupE2eSuite } from './framework';

describe('Auth (e2e)', () => {
  const suite = setupE2eSuite('Auth', { tier: 'smoke', speed: 'fast' });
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
