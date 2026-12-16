import {
  createDefaultDataProvider,
  logEvent,
} from '@condo-app/automation-framework';
import { e2eName } from './helpers/e2e-data';
import { E2E_PNG } from './helpers/e2e-file';
import { setupE2eSuite } from './framework';

describe('Request flow (e2e)', () => {
  const suite = setupE2eSuite('Request flow', {
    fixture: true,
    tier: 'regression',
    speed: 'slow',
  });
  const fx = () => suite.fixture;
  const path = (template: string) => suite.ctx.resolve(template);
  const requestId = () => suite.ctx.get<string>('requestId') ?? '';
  const ids: Record<string, string> = {};

  function remember(key: string, value: string): void {
    ids[key] = value;
    suite.ctx.set(key, value);
  }

  beforeEach(() => {
    for (const [key, value] of Object.entries(ids)) {
      suite.ctx.set(key, value);
    }
    suite.ctx.set('condominiumId', fx().condominium.id);
  });

  it('abre, atualiza, lista e busca a solicitação', async () => {
    const created = await fx()
      .resident.post('/request')
      .send({
        title: e2eName('Solicitação'),
        description: 'Serviço de alvenaria para teste e2e',
        area: 'MASONRY',
        condominiumId: fx().condominium.id,
      })
      .expect(201);

    remember('requestId', created.body.id);
    expect(created.body).toMatchObject({
      status: 'OPEN',
      requesterId: fx().users.resident.id,
      condominiumId: fx().condominium.id,
    });

    const updated = await fx()
      .resident.patch(path('/request/{{ctx.requestId}}'))
      .send({
        title: e2eName('Solicitação Atualizada'),
        description: 'Descrição atualizada no teste e2e',
      })
      .expect(200);
    expect(updated.body.title).toContain('Atualizada');

    const mine = await fx()
      .resident.get('/request')
      .query({ mine: true })
      .expect(200);
    expect(mine.body.map((item: { id: string }) => item.id)).toContain(
      requestId(),
    );

    const byCondo = await fx()
      .admin.get('/request')
      .query({ condominiumId: fx().condominium.id })
      .expect(200);
    expect(byCondo.body.map((item: { id: string }) => item.id)).toContain(
      requestId(),
    );

    await fx().syndic.get(path('/request/{{ctx.requestId}}')).expect(200);
  });

  it('faz upload, lista, baixa e remove anexos', async () => {
    for (let index = 0; index < 2; index += 1) {
      const uploaded = await fx()
        .resident.post('/attachments')
        .field('requestId', requestId())
        .field('type', 'ISSUE_EVIDENCE')
        .attach('file', E2E_PNG, {
          filename: `evidencia-${index}.png`,
          contentType: 'image/png',
        })
        .expect(201);

      expect(uploaded.body).toMatchObject({
        requestId: requestId(),
        type: 'ISSUE_EVIDENCE',
        mimeType: 'image/png',
      });

      const listed = await fx()
        .resident.get(path('/attachments/by-request/{{ctx.requestId}}'))
        .expect(200);
      expect(listed.body.map((item: { id: string }) => item.id)).toContain(
        uploaded.body.id,
      );

      const content = await fx()
        .resident.get(`/attachments/${uploaded.body.id}/content`)
        .redirects(0)
        .expect(302);
      expect(content.headers.location).toContain('/uploads/');

      await fx()
        .resident.delete(`/attachments/${uploaded.body.id}`)
        .expect(204);
    }

    const remaining = await fx()
      .resident.get(path('/attachments/by-request/{{ctx.requestId}}'))
      .expect(200);
    expect(remaining.body).toHaveLength(0);
  });

  it('transiciona para triagem e recebe orçamentos', async () => {
    await fx()
      .resident.patch(path('/request/{{ctx.requestId}}/status'))
      .send({ status: 'PENDING' })
      .expect(403);

    const pending = await fx()
      .syndic.patch(path('/request/{{ctx.requestId}}/status'))
      .send({ status: 'PENDING', comment: 'Encaminhado para cotação' })
      .expect(200);
    expect(pending.body.status).toBe('PENDING');

    await fx().worker.get(path('/request/{{ctx.requestId}}')).expect(200);

    const first = await fx()
      .worker.post(path('/request/{{ctx.requestId}}/budgets'))
      .send({
        price: 450,
        estimatedDays: 3,
        startDate: '2026-12-01',
        description: 'Mão de obra e material básico',
      })
      .expect(201);
    remember('firstBudgetId', first.body.id);
    expect(first.body).toMatchObject({ status: 'SUBMITTED', price: 450 });

    const budgeting = await fx()
      .worker.get(path('/request/{{ctx.requestId}}'))
      .expect(200);
    expect(budgeting.body.status).toBe('BUDGETING');

    const budgets = await fx()
      .worker.get(path('/request/{{ctx.requestId}}/budgets'))
      .expect(200);
    expect(budgets.body).toHaveLength(1);

    const updated = await fx()
      .worker.patch(path('/budgets/{{ctx.firstBudgetId}}'))
      .send({ price: 475, estimatedDays: 4 })
      .expect(200);
    expect(updated.body.price).toBe(475);

    await fx()
      .worker.delete(path('/budgets/{{ctx.firstBudgetId}}'))
      .expect(204);
    await fx()
      .worker.get(path('/request/{{ctx.requestId}}/budgets'))
      .expect(200)
      .expect((response) => {
        expect(response.body).toHaveLength(0);
      });

    const second = await fx()
      .worker.post(path('/request/{{ctx.requestId}}/budgets'))
      .send({
        price: 480,
        estimatedDays: 2,
        description: 'Proposta definitiva do teste e2e',
      })
      .expect(201);
    remember('secondBudgetId', second.body.id);

    await fx()
      .worker.post(path('/request/{{ctx.requestId}}/budgets'))
      .send({
        price: 500,
        estimatedDays: 2,
        description: 'Proposta duplicada',
      })
      .expect(409);

    const syndicView = await fx()
      .syndic.get(path('/request/{{ctx.requestId}}/budgets'))
      .expect(200);
    expect(syndicView.body).toHaveLength(1);

    const residentBeforeApproval = await fx()
      .resident.get(path('/request/{{ctx.requestId}}/budgets'))
      .expect(200);
    expect(residentBeforeApproval.body).toHaveLength(0);

    await fx()
      .syndic.post(
        path(
          '/request/{{ctx.requestId}}/budgets/{{ctx.secondBudgetId}}/approve',
        ),
      )
      .expect(200);

    const approvedRequest = await fx()
      .resident.get(path('/request/{{ctx.requestId}}'))
      .expect(200);
    expect(approvedRequest.body).toMatchObject({
      status: 'APPROVED',
      assignedWorkerId: fx().users.worker.id,
    });

    const residentAfterApproval = await fx()
      .resident.get(path('/request/{{ctx.requestId}}/budgets'))
      .expect(200);
    expect(residentAfterApproval.body).toHaveLength(1);
    expect(residentAfterApproval.body[0].status).toBe('APPROVED');
  });

  it('executa o serviço, avalia e consulta a avaliação', async () => {
    await fx()
      .resident.patch(path('/request/{{ctx.requestId}}/status'))
      .send({ status: 'COMPLETED' })
      .expect(403);

    await fx()
      .worker.patch(path('/request/{{ctx.requestId}}/status'))
      .send({ status: 'IN_PROGRESS' })
      .expect(200);
    await fx()
      .worker.patch(path('/request/{{ctx.requestId}}/status'))
      .send({ status: 'VALIDATING' })
      .expect(200);

    const completed = await fx()
      .syndic.patch(path('/request/{{ctx.requestId}}/status'))
      .send({ status: 'COMPLETED', comment: 'Serviço concluído' })
      .expect(200);
    expect(completed.body.status).toBe('COMPLETED');

    await fx()
      .worker.post(path('/request/{{ctx.requestId}}/rating'))
      .send({ score: 5 })
      .expect(403);

    const rating = await fx()
      .resident.post(path('/request/{{ctx.requestId}}/rating'))
      .send({ score: 5, comment: 'Serviço excelente' })
      .expect(201);
    expect(rating.body).toMatchObject({
      requestId: requestId(),
      score: 5,
      workerId: fx().users.worker.id,
    });

    await fx()
      .resident.post(path('/request/{{ctx.requestId}}/rating'))
      .send({ score: 4 })
      .expect(409);

    const residentView = await fx()
      .resident.get(path('/request/{{ctx.requestId}}/rating'))
      .expect(200);
    expect(residentView.body.score).toBe(5);

    const workerView = await fx()
      .worker.get(path('/request/{{ctx.requestId}}/rating'))
      .expect(200);
    expect(workerView.body.score).toBe(5);
  });

  it('gerencia bloqueios de prestador e empresa', async () => {
    const targets = await fx()
      .syndic.get(
        path('/condominium/{{ctx.condominiumId}}/restrictions/targets'),
      )
      .expect(200);
    expect(
      targets.body.workers.map((worker: { id: string }) => worker.id),
    ).toContain(fx().users.worker.id);
    expect(
      targets.body.companies.map((company: { id: string }) => company.id),
    ).toContain(fx().company.id);

    const workerRestriction = await fx()
      .syndic.post(path('/condominium/{{ctx.condominiumId}}/restrictions'))
      .send({
        workerId: fx().users.worker.id,
        reason: e2eName('Bloqueio do prestador'),
      })
      .expect(201);
    remember('workerRestrictionId', workerRestriction.body.id);

    const workerBlocked = await fx()
      .worker.get(path('/request/{{ctx.requestId}}'))
      .expect(403);
    expect(workerBlocked.body.message).toContain('bloqueado');

    const companyRestriction = await fx()
      .syndic.post(path('/condominium/{{ctx.condominiumId}}/restrictions'))
      .send({
        companyId: fx().company.id,
        reason: e2eName('Bloqueio da empresa'),
      })
      .expect(201);
    remember('companyRestrictionId', companyRestriction.body.id);

    const listed = await fx()
      .syndic.get(path('/condominium/{{ctx.condominiumId}}/restrictions'))
      .expect(200);
    expect(listed.body).toHaveLength(2);

    await fx()
      .syndic.delete(
        path(
          '/condominium/{{ctx.condominiumId}}/restrictions/{{ctx.workerRestrictionId}}',
        ),
      )
      .expect(204);

    await fx().worker.get(path('/request/{{ctx.requestId}}')).expect(403);

    await fx()
      .syndic.delete(
        path(
          '/condominium/{{ctx.condominiumId}}/restrictions/{{ctx.companyRestrictionId}}',
        ),
      )
      .expect(204);

    await fx().worker.get(path('/request/{{ctx.requestId}}')).expect(200);
    await fx()
      .resident.get(path('/condominium/{{ctx.condominiumId}}/restrictions'))
      .expect(403);
  });

  it('executa o dataset de validação de requisições', async () => {
    const provider = createDefaultDataProvider();
    const schema = provider.loadSchema(
      'schemas/request-validation.schema.json',
    );
    const cases = provider.resolve(
      provider.load('datasets/request-validation.csv'),
      suite.ctx,
    );

    expect(provider.validate(cases, schema)).toEqual([]);
    expect(cases.length).toBeGreaterThan(0);
    logEvent(suite.logger, 'validation.dataset', {
      testCase: suite.ctx.testCase,
      tier: suite.profile.tier,
      speed: suite.profile.speed,
      dataset: 'request-validation.csv',
      cases: cases.length,
    });

    for (const testCase of cases) {
      const response = await fx()
        .resident[testCase.method.toLowerCase() as 'post'](testCase.endpoint)
        .send(testCase.input)
        .expect(testCase.expected.status);
      expect(response.status).toBe(testCase.expected.status);
    }
  });

  it('remove a solicitação e seus dados dependentes', async () => {
    await fx().resident.delete(path('/request/{{ctx.requestId}}')).expect(403);
    await fx().syndic.delete(path('/request/{{ctx.requestId}}')).expect(204);
    await fx().syndic.get(path('/request/{{ctx.requestId}}')).expect(404);
    await fx()
      .worker.get(path('/request/{{ctx.requestId}}/budgets'))
      .expect(404);
  });
});
