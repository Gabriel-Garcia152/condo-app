import type {
  HttpAgent,
  RequestManager,
} from '@condo-app/automation-framework';
import request from 'supertest';
import type { App } from 'supertest/types';
import { login } from './auth';
import { e2eCnpj, e2eEmail, e2eName, e2ePhone } from './e2e-data';

export const E2E_PASSWORD = 'SenhaE2e123';

function body<T>(response: { body: unknown }): T {
  return response.body as T;
}

export interface E2eFixture {
  admin: HttpAgent;
  syndic: HttpAgent;
  resident: HttpAgent;
  worker: HttpAgent;
  company: { id: string; name: string; cnpj: string };
  condominium: { id: string; name: string; cnpj: string };
  secondCondominium: { id: string; name: string; cnpj: string };
  users: {
    syndic: { id: string; email: string };
    resident: { id: string; email: string };
    worker: { id: string; email: string };
  };
}

export async function createE2eFixture(
  server: App,
  manager: RequestManager,
): Promise<E2eFixture> {
  const admin = manager.registerAgent('admin', request.agent(server));
  await login(admin, 'admin@condo.app');

  const companyCnpj = e2eCnpj();
  const companyResponse = await admin
    .post('/companies')
    .send({ name: e2eName('Empresa'), cnpj: companyCnpj })
    .expect(201);

  const condominiumCnpj = e2eCnpj();
  const condominiumResponse = await admin
    .post('/condominium')
    .send({
      name: e2eName('Condomínio'),
      cnpj: condominiumCnpj,
      address: 'Rua E2E, 100 - São Paulo/SP',
    })
    .expect(201);

  const secondCondominiumCnpj = e2eCnpj();
  const secondCondominiumResponse = await admin
    .post('/condominium')
    .send({
      name: e2eName('Condomínio Secundário'),
      cnpj: secondCondominiumCnpj,
      address: 'Rua E2E, 200 - São Paulo/SP',
    })
    .expect(201);

  const company = {
    ...body<{ id: string; name: string }>(companyResponse),
    cnpj: companyCnpj,
  };
  const condominium = {
    ...body<{ id: string; name: string }>(condominiumResponse),
    cnpj: condominiumCnpj,
  };
  const secondCondominium = {
    ...body<{ id: string; name: string }>(secondCondominiumResponse),
    cnpj: secondCondominiumCnpj,
  };

  const syndicResponse = await admin
    .post('/users')
    .send({
      name: e2eName('Síndico'),
      email: e2eEmail('sindico'),
      password: E2E_PASSWORD,
      role: 'SYNDIC',
      condominiumId: condominium.id,
      phone: e2ePhone(),
    })
    .expect(201);

  const residentResponse = await admin
    .post('/users')
    .send({
      name: e2eName('Morador'),
      email: e2eEmail('morador'),
      password: E2E_PASSWORD,
      role: 'RESIDENT',
      condominiumId: condominium.id,
    })
    .expect(201);

  const workerResponse = await admin
    .post('/users')
    .send({
      name: e2eName('Prestador'),
      email: e2eEmail('prestador'),
      password: E2E_PASSWORD,
      platformRole: 'WORKER',
      companyId: company.id,
      trade: 'MASONRY',
      phone: e2ePhone(),
    })
    .expect(201);

  const syndic = manager.registerAgent('syndic', request.agent(server));
  const resident = manager.registerAgent('resident', request.agent(server));
  const worker = manager.registerAgent('worker', request.agent(server));

  const syndicUser = body<{ id: string; email: string }>(syndicResponse);
  const residentUser = body<{ id: string; email: string }>(residentResponse);
  const workerUser = body<{ id: string; email: string }>(workerResponse);

  await login(syndic, syndicUser.email, E2E_PASSWORD);
  await login(resident, residentUser.email, E2E_PASSWORD);
  await login(worker, workerUser.email, E2E_PASSWORD);

  return {
    admin,
    syndic,
    resident,
    worker,
    company,
    condominium,
    secondCondominium,
    users: {
      syndic: syndicUser,
      resident: residentUser,
      worker: workerUser,
    },
  };
}
