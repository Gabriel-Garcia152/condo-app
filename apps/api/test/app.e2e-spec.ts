import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types';
import { createE2eApp } from './helpers/e2e-app';
import { getE2eContext, cleanupE2eData } from './helpers/e2e-context';

describe('Health (e2e)', () => {
  let app: INestApplication<App>;
  let server: App;

  beforeAll(async () => {
    ({ app, server } = await createE2eApp());
  });

  afterAll(async () => {
    await cleanupE2eData(getE2eContext(app));
    await app.close();
  });

  it('GET / responde com Hello World', async () => {
    const response = await request(server).get('/').expect(200);
    expect(response.text).toBe('Hello World!');
  });

  it('GET /health/live retorna ok', async () => {
    const response = await request(server).get('/health/live').expect(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.timestamp).toEqual(expect.any(String));
  });

  it('GET /health e /health/ready confirmam o banco', async () => {
    for (const path of ['/health', '/health/ready']) {
      const response = await request(server).get(path).expect(200);
      expect(response.body).toMatchObject({
        status: 'ok',
        checks: { database: 'ok' },
      });
    }
  });
});
