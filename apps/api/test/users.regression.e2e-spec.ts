import { E2E_PASSWORD } from './helpers/e2e-fixture';
import { e2eEmail, e2eName, e2ePhone } from './helpers/e2e-data';
import { setupE2eSuite } from './framework';

describe('Users (e2e)', () => {
  const suite = setupE2eSuite('Users', {
    fixture: true,
    tier: 'regression',
    speed: 'slow',
  });
  const fx = () => suite.fixture;
  const anonymous = () => suite.request.as('anonymous');

  it('cria, lista e busca usuários', async () => {
    const users = await fx()
      .admin.get('/users')
      .query({ condominiumId: fx().condominium.id })
      .expect(200);

    const emails = users.body.map((user: { email: string }) => user.email);
    expect(emails).toEqual(
      expect.arrayContaining([
        fx().users.syndic.email,
        fx().users.resident.email,
      ]),
    );

    const resident = await fx()
      .admin.get(`/users/${fx().users.resident.id}`)
      .expect(200);
    expect(resident.body).toMatchObject({
      id: fx().users.resident.id,
      email: fx().users.resident.email,
      role: 'RESIDENT',
    });

    await fx().admin.get('/users/prospects').expect(200);
  });

  it('atualiza usuário e o próprio perfil', async () => {
    const updated = await fx()
      .admin.patch(`/users/${fx().users.resident.id}`)
      .send({ name: e2eName('Morador Atualizado'), phone: e2ePhone() })
      .expect(200);

    expect(updated.body.name).toContain('Morador Atualizado');
    expect(updated.body.phone).toBeTruthy();

    const me = await fx()
      .resident.patch('/users/me')
      .send({ name: e2eName('Meu Perfil') })
      .expect(200);
    expect(me.body.name).toContain('Meu Perfil');
  });

  it('gerencia vínculos, acesso e condomínio ativo', async () => {
    await fx()
      .admin.post(`/users/${fx().users.resident.id}/memberships`)
      .send({
        condominiumId: fx().secondCondominium.id,
        role: 'RESIDENT',
      })
      .expect(201);

    const memberships = await fx()
      .resident.get('/users/me/condominiums')
      .expect(200);
    expect(memberships.body).toHaveLength(2);

    const switched = await fx()
      .resident.patch('/users/me/active-condominium')
      .send({ condominiumId: fx().secondCondominium.id })
      .expect(200);
    expect(switched.body.condominiumId).toBe(fx().secondCondominium.id);

    await fx()
      .resident.patch('/users/me/active-condominium')
      .send({ condominiumId: fx().condominium.id })
      .expect(200);

    const rejected = await fx()
      .admin.patch(`/users/${fx().users.resident.id}/access`)
      .send({
        status: 'REJECTED',
        condominiumId: fx().secondCondominium.id,
      })
      .expect(200);
    expect(rejected.body.condominiumId).toBe(fx().condominium.id);

    const approved = await fx()
      .admin.patch(`/users/${fx().users.resident.id}/access`)
      .send({
        status: 'APPROVED',
        condominiumId: fx().secondCondominium.id,
        role: 'RESIDENT',
      })
      .expect(200);
    expect(approved.body.condominiumId).toBe(fx().condominium.id);

    await fx()
      .admin.delete(
        `/users/${fx().users.resident.id}/memberships/${fx().secondCondominium.id}`,
      )
      .expect(204);

    const afterRemove = await fx()
      .resident.get('/users/me/condominiums')
      .expect(200);
    expect(afterRemove.body).toHaveLength(1);
  });

  it('remove um usuário criado durante o teste', async () => {
    const created = await fx()
      .admin.post('/users')
      .send({
        name: e2eName('Descartável'),
        email: e2eEmail('descartavel'),
        password: E2E_PASSWORD,
        role: 'RESIDENT',
        condominiumId: fx().condominium.id,
      })
      .expect(201);

    const userId = created.body.id as string;
    await fx().admin.delete(`/users/${userId}`).expect(204);
    await fx().admin.get(`/users/${userId}`).expect(404);
  });

  it('aplica RBAC nas rotas de administração', async () => {
    await fx().resident.get('/users').expect(403);
    await fx().syndic.get('/companies').expect(403);
    await anonymous().get('/users/me').expect(401);
  });
});
