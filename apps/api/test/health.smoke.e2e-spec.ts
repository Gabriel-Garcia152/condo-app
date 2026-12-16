import { setupE2eSuite } from './framework';

describe('Health (e2e)', () => {
  const suite = setupE2eSuite('Health', {
    seed: false,
    tier: 'smoke',
    speed: 'fast',
  });
  const anonymous = () => suite.request.as('anonymous');

  it('GET / responde com Hello World', async () => {
    const response = await anonymous().get('/').expect(200);
    expect(response.text).toBe('Hello World!');
  });

  it('GET /health/live retorna ok', async () => {
    const response = await anonymous().get('/health/live').expect(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.timestamp).toEqual(expect.any(String));
  });

  it('GET /health e /health/ready confirmam o banco', async () => {
    for (const path of ['/health', '/health/ready']) {
      const response = await anonymous().get(path).expect(200);
      expect(response.body).toMatchObject({
        status: 'ok',
        checks: { database: 'ok' },
      });
    }
  });
});
