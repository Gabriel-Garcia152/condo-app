import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './modules/prisma/prisma.service';
import type { Response } from 'express';

describe('AppController', () => {
  let controller: AppController;
  let prisma: { $queryRaw: jest.Mock };

  beforeEach(async () => {
    prisma = { $queryRaw: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    controller = module.get<AppController>(AppController);
  });

  function makeResponse() {
    const status = jest.fn();
    return {
      response: { status } as unknown as Response,
      status,
    };
  }

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('getHello returns Hello World', () => {
    expect(controller.getHello()).toBe('Hello World!');
  });

  it('liveness returns ok without touching the database', () => {
    const result = controller.liveness();

    expect(result.status).toBe('ok');
    expect(result).toHaveProperty('timestamp');
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('readiness returns ok when the database responds', async () => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    const { response: res, status } = makeResponse();

    const result = await controller.readiness(res);

    expect(result.status).toBe('ok');
    expect(result.checks.database).toBe('ok');
    expect(status).not.toHaveBeenCalled();
  });

  it('readiness returns degraded and sets 503 when the database is down', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('connection refused'));
    const { response: res, status } = makeResponse();

    const result = await controller.readiness(res);

    expect(result.status).toBe('degraded');
    expect(result.checks.database).toBe('error');
    expect(status).toHaveBeenCalledWith(503);
  });
});
