import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types';
import { createE2eApp } from './helpers/e2e-app';
import { cleanupE2eData, getE2eContext } from './helpers/e2e-context';
import { assertSeedData } from './helpers/auth';
import { createE2eFixture, E2eFixture } from './helpers/e2e-fixture';
import { e2eName } from './helpers/e2e-data';
import { E2E_PNG } from './helpers/e2e-file';

describe('Request flow (e2e)', () => {
  let app: INestApplication<App>;
  let server: App;
  let fixture: E2eFixture;
  let context: ReturnType<typeof getE2eContext>;
  let requestId = '';
  let firstBudgetId = '';
  let secondBudgetId = '';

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

  it('abre, atualiza, lista e busca a solicitação', async () => {
    const created = await fixture.resident
      .post('/request')
      .send({
        title: e2eName('Solicitação'),
        description: 'Serviço de alvenaria para teste e2e',
        area: 'MASONRY',
        condominiumId: fixture.condominium.id,
      })
      .expect(201);

    requestId = created.body.id;
    expect(created.body).toMatchObject({
      status: 'OPEN',
      requesterId: fixture.users.resident.id,
      condominiumId: fixture.condominium.id,
    });

    const updated = await fixture.resident
      .patch(`/request/${requestId}`)
      .send({
        title: e2eName('Solicitação Atualizada'),
        description: 'Descrição atualizada no teste e2e',
      })
      .expect(200);
    expect(updated.body.title).toContain('Atualizada');

    const mine = await fixture.resident
      .get('/request')
      .query({ mine: true })
      .expect(200);
    expect(mine.body.map((item: { id: string }) => item.id)).toContain(
      requestId,
    );

    const byCondo = await fixture.admin
      .get('/request')
      .query({ condominiumId: fixture.condominium.id })
      .expect(200);
    expect(byCondo.body.map((item: { id: string }) => item.id)).toContain(
      requestId,
    );

    await fixture.syndic.get(`/request/${requestId}`).expect(200);
  });

  it('faz upload, lista, baixa e remove anexos', async () => {
    for (let index = 0; index < 2; index += 1) {
      const uploaded = await fixture.resident
        .post('/attachments')
        .field('requestId', requestId)
        .field('type', 'ISSUE_EVIDENCE')
        .attach('file', E2E_PNG, {
          filename: `evidencia-${index}.png`,
          contentType: 'image/png',
        })
        .expect(201);

      expect(uploaded.body).toMatchObject({
        requestId,
        type: 'ISSUE_EVIDENCE',
        mimeType: 'image/png',
      });

      const listed = await fixture.resident
        .get(`/attachments/by-request/${requestId}`)
        .expect(200);
      expect(listed.body.map((item: { id: string }) => item.id)).toContain(
        uploaded.body.id,
      );

      const content = await fixture.resident
        .get(`/attachments/${uploaded.body.id}/content`)
        .redirects(0)
        .expect(302);
      expect(content.headers.location).toContain('/uploads/');

      await fixture.resident
        .delete(`/attachments/${uploaded.body.id}`)
        .expect(204);
    }

    const remaining = await fixture.resident
      .get(`/attachments/by-request/${requestId}`)
      .expect(200);
    expect(remaining.body).toHaveLength(0);
  });

  it('transiciona para triagem e recebe orçamentos', async () => {
    await fixture.resident
      .patch(`/request/${requestId}/status`)
      .send({ status: 'PENDING' })
      .expect(403);

    const pending = await fixture.syndic
      .patch(`/request/${requestId}/status`)
      .send({ status: 'PENDING', comment: 'Encaminhado para cotação' })
      .expect(200);
    expect(pending.body.status).toBe('PENDING');

    await fixture.worker.get(`/request/${requestId}`).expect(200);

    const first = await fixture.worker
      .post(`/request/${requestId}/budgets`)
      .send({
        price: 450,
        estimatedDays: 3,
        startDate: '2026-12-01',
        description: 'Mão de obra e material básico',
      })
      .expect(201);
    firstBudgetId = first.body.id;
    expect(first.body).toMatchObject({ status: 'SUBMITTED', price: 450 });

    const budgeting = await fixture.worker
      .get(`/request/${requestId}`)
      .expect(200);
    expect(budgeting.body.status).toBe('BUDGETING');

    const budgets = await fixture.worker
      .get(`/request/${requestId}/budgets`)
      .expect(200);
    expect(budgets.body).toHaveLength(1);

    const updated = await fixture.worker
      .patch(`/budgets/${firstBudgetId}`)
      .send({ price: 475, estimatedDays: 4 })
      .expect(200);
    expect(updated.body.price).toBe(475);

    await fixture.worker.delete(`/budgets/${firstBudgetId}`).expect(204);
    await fixture.worker
      .get(`/request/${requestId}/budgets`)
      .expect(200)
      .expect((response) => {
        expect(response.body).toHaveLength(0);
      });

    const second = await fixture.worker
      .post(`/request/${requestId}/budgets`)
      .send({
        price: 480,
        estimatedDays: 2,
        description: 'Proposta definitiva do teste e2e',
      })
      .expect(201);
    secondBudgetId = second.body.id;

    await fixture.worker
      .post(`/request/${requestId}/budgets`)
      .send({
        price: 500,
        estimatedDays: 2,
        description: 'Proposta duplicada',
      })
      .expect(409);

    const syndicView = await fixture.syndic
      .get(`/request/${requestId}/budgets`)
      .expect(200);
    expect(syndicView.body).toHaveLength(1);

    const residentBeforeApproval = await fixture.resident
      .get(`/request/${requestId}/budgets`)
      .expect(200);
    expect(residentBeforeApproval.body).toHaveLength(0);

    await fixture.syndic
      .post(`/request/${requestId}/budgets/${secondBudgetId}/approve`)
      .expect(200);

    const approvedRequest = await fixture.resident
      .get(`/request/${requestId}`)
      .expect(200);
    expect(approvedRequest.body).toMatchObject({
      status: 'APPROVED',
      assignedWorkerId: fixture.users.worker.id,
    });

    const residentAfterApproval = await fixture.resident
      .get(`/request/${requestId}/budgets`)
      .expect(200);
    expect(residentAfterApproval.body).toHaveLength(1);
    expect(residentAfterApproval.body[0].status).toBe('APPROVED');
  });

  it('executa o serviço, avalia e consulta a avaliação', async () => {
    await fixture.resident
      .patch(`/request/${requestId}/status`)
      .send({ status: 'COMPLETED' })
      .expect(403);

    await fixture.worker
      .patch(`/request/${requestId}/status`)
      .send({ status: 'IN_PROGRESS' })
      .expect(200);
    await fixture.worker
      .patch(`/request/${requestId}/status`)
      .send({ status: 'VALIDATING' })
      .expect(200);

    const completed = await fixture.syndic
      .patch(`/request/${requestId}/status`)
      .send({ status: 'COMPLETED', comment: 'Serviço concluído' })
      .expect(200);
    expect(completed.body.status).toBe('COMPLETED');

    await fixture.worker
      .post(`/request/${requestId}/rating`)
      .send({ score: 5 })
      .expect(403);

    const rating = await fixture.resident
      .post(`/request/${requestId}/rating`)
      .send({ score: 5, comment: 'Serviço excelente' })
      .expect(201);
    expect(rating.body).toMatchObject({
      requestId,
      score: 5,
      workerId: fixture.users.worker.id,
    });

    await fixture.resident
      .post(`/request/${requestId}/rating`)
      .send({ score: 4 })
      .expect(409);

    const residentView = await fixture.resident
      .get(`/request/${requestId}/rating`)
      .expect(200);
    expect(residentView.body.score).toBe(5);

    const workerView = await fixture.worker
      .get(`/request/${requestId}/rating`)
      .expect(200);
    expect(workerView.body.score).toBe(5);
  });

  it('gerencia bloqueios de prestador e empresa', async () => {
    const targets = await fixture.syndic
      .get(`/condominium/${fixture.condominium.id}/restrictions/targets`)
      .expect(200);
    expect(
      targets.body.workers.map((worker: { id: string }) => worker.id),
    ).toContain(fixture.users.worker.id);
    expect(
      targets.body.companies.map((company: { id: string }) => company.id),
    ).toContain(fixture.company.id);

    const workerRestriction = await fixture.syndic
      .post(`/condominium/${fixture.condominium.id}/restrictions`)
      .send({
        workerId: fixture.users.worker.id,
        reason: e2eName('Bloqueio do prestador'),
      })
      .expect(201);

    const workerBlocked = await fixture.worker
      .get(`/request/${requestId}`)
      .expect(403);
    expect(workerBlocked.body.message).toContain('bloqueado');

    const companyRestriction = await fixture.syndic
      .post(`/condominium/${fixture.condominium.id}/restrictions`)
      .send({
        companyId: fixture.company.id,
        reason: e2eName('Bloqueio da empresa'),
      })
      .expect(201);

    const listed = await fixture.syndic
      .get(`/condominium/${fixture.condominium.id}/restrictions`)
      .expect(200);
    expect(listed.body).toHaveLength(2);

    await fixture.syndic
      .delete(
        `/condominium/${fixture.condominium.id}/restrictions/${workerRestriction.body.id}`,
      )
      .expect(204);

    await fixture.worker.get(`/request/${requestId}`).expect(403);

    await fixture.syndic
      .delete(
        `/condominium/${fixture.condominium.id}/restrictions/${companyRestriction.body.id}`,
      )
      .expect(204);

    await fixture.worker.get(`/request/${requestId}`).expect(200);
    await fixture.resident
      .get(`/condominium/${fixture.condominium.id}/restrictions`)
      .expect(403);
  });

  it('remove a solicitação e seus dados dependentes', async () => {
    await fixture.resident.delete(`/request/${requestId}`).expect(403);
    await fixture.syndic.delete(`/request/${requestId}`).expect(204);
    await fixture.syndic.get(`/request/${requestId}`).expect(404);
    await fixture.worker.get(`/request/${requestId}/budgets`).expect(404);
  });
});
