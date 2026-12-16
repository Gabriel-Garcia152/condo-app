import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { OpenAPIObject } from '@nestjs/swagger';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';

export type E2eAgent = ReturnType<typeof request.agent>;

export async function createE2eApp(): Promise<{
  app: INestApplication<App>;
  server: App;
  agent: E2eAgent;
  openApiDocument: OpenAPIObject;
}> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();

  const openApiDocument = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Condo Garcia API')
      .setDescription('Documentação dos endpoints')
      .setVersion('1.0')
      .addBearerAuth()
      .build(),
  );

  const server = app.getHttpServer();
  return { app, server, agent: request.agent(server), openApiDocument };
}
