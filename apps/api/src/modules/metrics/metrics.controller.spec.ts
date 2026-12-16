import { Test, TestingModule } from '@nestjs/testing';
import type { Response } from 'express';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';

describe('MetricsController', () => {
  let controller: MetricsController;
  const metricsService = {
    contentType: 'text/plain; version=0.0.4; charset=utf-8',
    metrics: jest.fn().mockResolvedValue('# HELP test\n'),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MetricsController],
      providers: [{ provide: MetricsService, useValue: metricsService }],
    }).compile();

    controller = module.get<MetricsController>(MetricsController);
    jest.clearAllMocks();
  });

  it('sets the Prometheus content type and returns the registry output', async () => {
    const setHeader = jest.fn();
    const res = { setHeader } as unknown as Response;

    const result = await controller.getMetrics(res);

    expect(setHeader).toHaveBeenCalledWith(
      'Content-Type',
      metricsService.contentType,
    );
    expect(metricsService.metrics.mock.calls).toHaveLength(1);
    expect(result).toBe('# HELP test\n');
  });

  it('skips the named global throttlers', () => {
    expect(Reflect.getMetadata('THROTTLER:SKIPshort', MetricsController)).toBe(
      true,
    );
    expect(Reflect.getMetadata('THROTTLER:SKIPlong', MetricsController)).toBe(
      true,
    );
  });
});
