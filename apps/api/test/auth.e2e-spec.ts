import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types';
import { createE2eApp } from './helpers/e2e-app';
import {
  cleanupE2eData,
  getE2eContext,
  E2eContext,
} from './helpers/e2e-context';
import { assertSeedData, login, logout } from './helpers/auth';
import { SEED_PASSWORD, SEED_USERS } from './e2e-env';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let server: App;
  let context: E2eContext;

  beforeAll(async () => {
    ({ app, server } = await createE2eApp());
    context = getE2eContext(app);
    await assertSeedData(context.prisma);
  });

  afterAll(async () => {
    await cleanupE2eData(context);
    await app.close();
  });

  it('faz login dos usuários do seed e retorna o usuário atual', async () => {
    for (const email of [
      SEED_USERS.admin,
      SEED_USERS.syndic,
      SEED_USERS.resident,
    ]) {
      const agent = request.agent(server);
      const response = await login(agent, email);

      expect(response.headers['set-cookie']).toBeDefined();
      expect(response.body.user).toMatchObject({ email });

      const me = await agent.get('/users/me').expect(200);
      expect(me.body.email).toBe(email);
      await logout(agent);
    }
  });

  it('renova a sessão pelo cookie de refresh', async () => {
    const agent = request.agent(server);
    await login(agent, SEED_USERS.resident);

    const refreshed = await agent.post('/auth/refresh').expect(200);
    expect(refreshed.body.user.email).toBe(SEED_USERS.resident);

    await agent.get('/users/me').expect(200);
  });

  it('encerra a sessão e limpa os cookies', async () => {
    const agent = request.agent(server);
    await login(agent, SEED_USERS.resident);
    await logout(agent);

    await agent.get('/users/me').expect(401);
    await agent.post('/auth/refresh').expect(401);
  });

  it('rejeita credenciais inválidas e payload inválido', async () => {
    await request(server)
      .post('/auth/login')
      .send({ email: SEED_USERS.admin, password: 'SenhaErrada123' })
      .expect(401);

    await request(server)
      .post('/auth/login')
      .send({ email: SEED_USERS.admin })
      .expect(400);
  });

  it('protege rotas autenticadas e aplica RBAC', async () => {
    await request(server).get('/users/me').expect(401);

    const resident = request.agent(server);
    await login(resident, SEED_USERS.resident, SEED_PASSWORD);
    await resident.get('/users').expect(403);

    const admin = request.agent(server);
    await login(admin, SEED_USERS.admin);
    await admin.get('/users').expect(200);
    await logout(admin);
  });
});
