import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';

export type E2eAgent = ReturnType<typeof request.agent>;

export async function createE2eApp(): Promise<{
  app: INestApplication<App>;
  server: App;
  agent: E2eAgent;
}> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();

  const server = app.getHttpServer();
  return { app, server, agent: request.agent(server) };
}
