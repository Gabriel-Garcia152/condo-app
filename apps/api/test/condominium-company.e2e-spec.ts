import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types';
import { createE2eApp } from './helpers/e2e-app';
import { cleanupE2eData, getE2eContext } from './helpers/e2e-context';
import { assertSeedData } from './helpers/auth';
import { createE2eFixture, E2eFixture } from './helpers/e2e-fixture';
import { e2eCnpj, e2eName } from './helpers/e2e-data';

describe('Condominium and Company (e2e)', () => {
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

  it('lista, busca e atualiza empresas', async () => {
    const companies = await fixture.admin
      .get('/companies')
      .query({ search: fixture.company.name })
      .expect(200);
    expect(
      companies.body.map((company: { id: string }) => company.id),
    ).toContain(fixture.company.id);

    const updated = await fixture.admin
      .patch(`/companies/${fixture.company.id}`)
      .send({ name: e2eName('Empresa Atualizada') })
      .expect(200);
    expect(updated.body.name).toContain('Empresa Atualizada');
  });

  it('lista, busca, detalha e atualiza condomínios', async () => {
    const found = await fixture.admin
      .get('/condominium')
      .query({ search: fixture.condominium.name })
      .expect(200);
    expect(found.body.map((condo: { id: string }) => condo.id)).toContain(
      fixture.condominium.id,
    );

    const publicView = await fixture.admin
      .get(`/condominium/${fixture.condominium.id}`)
      .expect(200);
    expect(publicView.body).toMatchObject({
      id: fixture.condominium.id,
      name: fixture.condominium.name,
    });

    const details = await fixture.syndic
      .get(`/condominium/${fixture.condominium.id}/details`)
      .expect(200);
    expect(details.body.cnpj).toBe(fixture.condominium.cnpj);

    const members = await fixture.syndic
      .get(`/condominium/${fixture.condominium.id}/members`)
      .expect(200);
    expect(
      members.body.map((member: { email: string }) => member.email),
    ).toEqual(
      expect.arrayContaining([
        fixture.users.syndic.email,
        fixture.users.resident.email,
      ]),
    );

    const stats = await fixture.syndic
      .get(`/condominium/${fixture.condominium.id}/stats`)
      .expect(200);
    expect(stats.body.requests.total).toBe(0);
    expect(stats.body.users.total).toBeGreaterThanOrEqual(2);

    const updated = await fixture.syndic
      .patch(`/condominium/${fixture.condominium.id}`)
      .send({ address: 'Rua E2E Atualizada, 300 - São Paulo/SP' })
      .expect(200);
    expect(updated.body.address).toContain('Atualizada');
  });

  it('solicita entrada e aprova o vínculo pelo admin', async () => {
    const joined = await fixture.resident
      .post(`/condominium/${fixture.secondCondominium.id}/join`)
      .expect(201);
    expect(joined.body.status).toBe('PENDING');

    const pending = await fixture.admin
      .get(`/condominium/${fixture.secondCondominium.id}/members`)
      .query({ status: 'PENDING' })
      .expect(200);
    expect(
      pending.body.map((member: { email: string }) => member.email),
    ).toContain(fixture.users.resident.email);

    const approved = await fixture.admin
      .patch(`/users/${fixture.users.resident.id}/access`)
      .send({
        status: 'APPROVED',
        condominiumId: fixture.secondCondominium.id,
        role: 'RESIDENT',
      })
      .expect(200);
    expect(approved.body.condominiumId).toBe(fixture.condominium.id);
  });

  it('cria e remove um condomínio descartável', async () => {
    const created = await fixture.admin
      .post('/condominium')
      .send({
        name: e2eName('Condomínio Descartável'),
        cnpj: e2eCnpj(),
        address: 'Rua E2E, 999 - São Paulo/SP',
      })
      .expect(201);

    await fixture.admin.delete(`/condominium/${created.body.id}`).expect(204);
    await fixture.admin.get(`/condominium/${created.body.id}`).expect(404);
  });

  it('aplica RBAC nas rotas administrativas', async () => {
    await fixture.resident
      .post('/condominium')
      .send({
        name: e2eName('Sem Permissão'),
        cnpj: e2eCnpj(),
        address: 'Rua E2E, 1 - São Paulo/SP',
      })
      .expect(403);

    await fixture.syndic.get('/companies').expect(403);
    await fixture.resident
      .get(`/condominium/${fixture.condominium.id}/details`)
      .expect(403);
    await fixture.resident
      .get(`/condominium/${fixture.condominium.id}/stats`)
      .expect(403);
  });
});
