import { e2eCnpj, e2eName } from './helpers/e2e-data';
import { setupE2eSuite } from './framework';

describe('Condominium and Company (e2e)', () => {
  const suite = setupE2eSuite('Condominium and Company', {
    fixture: true,
    tier: 'regression',
    speed: 'slow',
  });
  const fx = () => suite.fixture;

  it('lista, busca e atualiza empresas', async () => {
    const companies = await fx()
      .admin.get('/companies')
      .query({ search: fx().company.name })
      .expect(200);
    expect(
      companies.body.map((company: { id: string }) => company.id),
    ).toContain(fx().company.id);

    const updated = await fx()
      .admin.patch(`/companies/${fx().company.id}`)
      .send({ name: e2eName('Empresa Atualizada') })
      .expect(200);
    expect(updated.body.name).toContain('Empresa Atualizada');
  });

  it('lista, busca, detalha e atualiza condomínios', async () => {
    const found = await fx()
      .admin.get('/condominium')
      .query({ search: fx().condominium.name })
      .expect(200);
    expect(found.body.map((condo: { id: string }) => condo.id)).toContain(
      fx().condominium.id,
    );

    const publicView = await fx()
      .admin.get(`/condominium/${fx().condominium.id}`)
      .expect(200);
    expect(publicView.body).toMatchObject({
      id: fx().condominium.id,
      name: fx().condominium.name,
    });

    const details = await fx()
      .syndic.get(`/condominium/${fx().condominium.id}/details`)
      .expect(200);
    expect(details.body.cnpj).toBe(fx().condominium.cnpj);

    const members = await fx()
      .syndic.get(`/condominium/${fx().condominium.id}/members`)
      .expect(200);
    expect(
      members.body.map((member: { email: string }) => member.email),
    ).toEqual(
      expect.arrayContaining([
        fx().users.syndic.email,
        fx().users.resident.email,
      ]),
    );

    const stats = await fx()
      .syndic.get(`/condominium/${fx().condominium.id}/stats`)
      .expect(200);
    expect(stats.body.requests.total).toBe(0);
    expect(stats.body.users.total).toBeGreaterThanOrEqual(2);

    const updated = await fx()
      .syndic.patch(`/condominium/${fx().condominium.id}`)
      .send({ address: 'Rua E2E Atualizada, 300 - São Paulo/SP' })
      .expect(200);
    expect(updated.body.address).toContain('Atualizada');
  });

  it('solicita entrada e aprova o vínculo pelo admin', async () => {
    const joined = await fx()
      .resident.post(`/condominium/${fx().secondCondominium.id}/join`)
      .expect(201);
    expect(joined.body.status).toBe('PENDING');

    const pending = await fx()
      .admin.get(`/condominium/${fx().secondCondominium.id}/members`)
      .query({ status: 'PENDING' })
      .expect(200);
    expect(
      pending.body.map((member: { email: string }) => member.email),
    ).toContain(fx().users.resident.email);

    const approved = await fx()
      .admin.patch(`/users/${fx().users.resident.id}/access`)
      .send({
        status: 'APPROVED',
        condominiumId: fx().secondCondominium.id,
        role: 'RESIDENT',
      })
      .expect(200);
    expect(approved.body.condominiumId).toBe(fx().condominium.id);
  });

  it('cria e remove um condomínio descartável', async () => {
    const created = await fx()
      .admin.post('/condominium')
      .send({
        name: e2eName('Condomínio Descartável'),
        cnpj: e2eCnpj(),
        address: 'Rua E2E, 999 - São Paulo/SP',
      })
      .expect(201);

    const condominiumId = created.body.id as string;
    await fx().admin.delete(`/condominium/${condominiumId}`).expect(204);
    await fx().admin.get(`/condominium/${condominiumId}`).expect(404);
  });

  it('aplica RBAC nas rotas administrativas', async () => {
    await fx()
      .resident.post('/condominium')
      .send({
        name: e2eName('Sem Permissão'),
        cnpj: e2eCnpj(),
        address: 'Rua E2E, 1 - São Paulo/SP',
      })
      .expect(403);

    await fx().syndic.get('/companies').expect(403);
    await fx()
      .resident.get(`/condominium/${fx().condominium.id}/details`)
      .expect(403);
    await fx()
      .resident.get(`/condominium/${fx().condominium.id}/stats`)
      .expect(403);
  });
});
