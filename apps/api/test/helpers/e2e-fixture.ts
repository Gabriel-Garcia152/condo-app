import request from 'supertest';
import { App } from 'supertest/types';
import { E2eAgent } from './e2e-app';
import { login } from './auth';
import { SEED_USERS } from '../e2e-env';
import { e2eCnpj, e2eEmail, e2eName, e2ePhone } from './e2e-data';

export const E2E_PASSWORD = 'SenhaE2e123';

export interface E2eFixture {
  admin: E2eAgent;
  syndic: E2eAgent;
  resident: E2eAgent;
  worker: E2eAgent;
  company: { id: string; name: string; cnpj: string };
  condominium: { id: string; name: string; cnpj: string };
  secondCondominium: { id: string; name: string; cnpj: string };
  users: {
    syndic: { id: string; email: string };
    resident: { id: string; email: string };
    worker: { id: string; email: string };
  };
}

export async function createE2eFixture(server: App): Promise<E2eFixture> {
  const admin = request.agent(server);
  await login(admin, SEED_USERS.admin);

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

  const company = { ...companyResponse.body, cnpj: companyCnpj };
  const condominium = { ...condominiumResponse.body, cnpj: condominiumCnpj };
  const secondCondominium = {
    ...secondCondominiumResponse.body,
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

  const syndic = request.agent(server);
  const resident = request.agent(server);
  const worker = request.agent(server);

  await login(syndic, syndicResponse.body.email, E2E_PASSWORD);
  await login(resident, residentResponse.body.email, E2E_PASSWORD);
  await login(worker, workerResponse.body.email, E2E_PASSWORD);

  return {
    admin,
    syndic,
    resident,
    worker,
    company,
    condominium,
    secondCondominium,
    users: {
      syndic: syndicResponse.body,
      resident: residentResponse.body,
      worker: workerResponse.body,
    },
  };
}
