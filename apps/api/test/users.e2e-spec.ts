import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types';
import { createE2eApp } from './helpers/e2e-app';
import { cleanupE2eData, getE2eContext } from './helpers/e2e-context';
import { assertSeedData } from './helpers/auth';
import {
  createE2eFixture,
  E2eFixture,
  E2E_PASSWORD,
} from './helpers/e2e-fixture';
import { e2eEmail, e2eName, e2ePhone } from './helpers/e2e-data';

describe('Users (e2e)', () => {
  let app: INestApplication<App>;
  let server: App;
  let fixture: E2eFixture;
  let context: ReturnType<typeof getE2eContext>;

  beforeAll(async () => {
    ({ app, server } = await createE2eApp());
    context = getE2eContext(app);
    await assertSeedData(context.prisma);
    fixture = await createE2eFixture(server);
  });

  afterAll(async () => {
    await cleanupE2eData(context);
    await app.close();
  });

  it('cria, lista e busca usuários', async () => {
    const users = await fixture.admin
      .get('/users')
      .query({ condominiumId: fixture.condominium.id })
      .expect(200);

    const emails = users.body.map((user: { email: string }) => user.email);
    expect(emails).toEqual(
      expect.arrayContaining([
        fixture.users.syndic.email,
        fixture.users.resident.email,
      ]),
    );

    const resident = await fixture.admin
      .get(`/users/${fixture.users.resident.id}`)
      .expect(200);
    expect(resident.body).toMatchObject({
      id: fixture.users.resident.id,
      email: fixture.users.resident.email,
      role: 'RESIDENT',
    });

    await fixture.admin.get('/users/prospects').expect(200);
  });

  it('atualiza usuário e o próprio perfil', async () => {
    const updated = await fixture.admin
      .patch(`/users/${fixture.users.resident.id}`)
      .send({ name: e2eName('Morador Atualizado'), phone: e2ePhone() })
      .expect(200);

    expect(updated.body.name).toContain('Morador Atualizado');
    expect(updated.body.phone).toBeTruthy();

    const me = await fixture.resident
      .patch('/users/me')
      .send({ name: e2eName('Meu Perfil') })
      .expect(200);
    expect(me.body.name).toContain('Meu Perfil');
  });

  it('gerencia vínculos, acesso e condomínio ativo', async () => {
    await fixture.admin
      .post(`/users/${fixture.users.resident.id}/memberships`)
      .send({
        condominiumId: fixture.secondCondominium.id,
        role: 'RESIDENT',
      })
      .expect(201);

    const memberships = await fixture.resident
      .get('/users/me/condominiums')
      .expect(200);
    expect(memberships.body).toHaveLength(2);

    const switched = await fixture.resident
      .patch('/users/me/active-condominium')
      .send({ condominiumId: fixture.secondCondominium.id })
      .expect(200);
    expect(switched.body.condominiumId).toBe(fixture.secondCondominium.id);

    await fixture.resident
      .patch('/users/me/active-condominium')
      .send({ condominiumId: fixture.condominium.id })
      .expect(200);

    const rejected = await fixture.admin
      .patch(`/users/${fixture.users.resident.id}/access`)
      .send({
        status: 'REJECTED',
        condominiumId: fixture.secondCondominium.id,
      })
      .expect(200);
    expect(rejected.body.condominiumId).toBe(fixture.condominium.id);

    const approved = await fixture.admin
      .patch(`/users/${fixture.users.resident.id}/access`)
      .send({
        status: 'APPROVED',
        condominiumId: fixture.secondCondominium.id,
        role: 'RESIDENT',
      })
      .expect(200);
    expect(approved.body.condominiumId).toBe(fixture.condominium.id);

    await fixture.admin
      .delete(
        `/users/${fixture.users.resident.id}/memberships/${fixture.secondCondominium.id}`,
      )
      .expect(204);

    const afterRemove = await fixture.resident
      .get('/users/me/condominiums')
      .expect(200);
    expect(afterRemove.body).toHaveLength(1);
  });

  it('remove um usuário criado durante o teste', async () => {
    const created = await fixture.admin
      .post('/users')
      .send({
        name: e2eName('Descartável'),
        email: e2eEmail('descartavel'),
        password: E2E_PASSWORD,
        role: 'RESIDENT',
        condominiumId: fixture.condominium.id,
      })
      .expect(201);

    await fixture.admin.delete(`/users/${created.body.id}`).expect(204);
    await fixture.admin.get(`/users/${created.body.id}`).expect(404);
  });

  it('aplica RBAC nas rotas de administração', async () => {
    await fixture.resident.get('/users').expect(403);
    await fixture.syndic.get('/companies').expect(403);
    await request(server).get('/users/me').expect(401);
  });
});
