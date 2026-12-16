import { HttpException } from '@nestjs/common';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { HttpMetricsInterceptor } from './http-metrics.interceptor';
import { MetricsService } from './metrics.service';

function findAll() {
  return undefined;
}

const makeContext = (
  path = '/request',
  method = 'GET',
  statusCode = 200,
): ExecutionContext =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ method, path }),
      getResponse: () => ({ statusCode }),
    }),
    getClass: () => class RequestController {},
    getHandler: () => findAll,
  }) as unknown as ExecutionContext;

const handlerReturning = (value: unknown): CallHandler => ({
  handle: () => of(value),
});

const handlerFailing = (error: unknown): CallHandler => ({
  handle: () => throwError(() => error),
});

async function findMetric(
  service: MetricsService,
  name: string,
): Promise<Array<{ labels: Record<string, string>; value: number }>> {
  const metrics = await service.registry.getMetricsAsJSON();
  const metric = metrics.find((item) => item.name === name);
  return (metric?.values ?? []) as Array<{
    labels: Record<string, string>;
    value: number;
  }>;
}

describe('HttpMetricsInterceptor', () => {
  let service: MetricsService;
  let interceptor: HttpMetricsInterceptor;

  beforeEach(() => {
    service = new MetricsService();
    interceptor = new HttpMetricsInterceptor(service);
  });

  it('records successful requests with controller/handler labels', async () => {
    await lastValueFrom(
      interceptor.intercept(makeContext('/request'), handlerReturning('ok')),
    );

    const values = await findMetric(service, 'condo_api_http_requests_total');
    const value = values.find(
      (item) =>
        item.labels.method === 'GET' &&
        item.labels.route === 'RequestController.findAll' &&
        item.labels.status_code === '200',
    );

    expect(value?.value).toBe(1);

    const inFlight = await findMetric(
      service,
      'condo_api_http_requests_in_flight',
    );
    expect(inFlight[0]?.value).toBe(0);
  });

  it('records errors with the exception status and decrements in-flight', async () => {
    await expect(
      lastValueFrom(
        interceptor.intercept(
          makeContext('/request', 'POST', 500),
          handlerFailing(new HttpException('boom', 503)),
        ),
      ),
    ).rejects.toThrow('boom');

    const values = await findMetric(service, 'condo_api_http_requests_total');
    const value = values.find(
      (item) =>
        item.labels.method === 'POST' &&
        item.labels.route === 'RequestController.findAll' &&
        item.labels.status_code === '503',
    );

    expect(value?.value).toBe(1);

    const inFlight = await findMetric(
      service,
      'condo_api_http_requests_in_flight',
    );
    expect(inFlight[0]?.value).toBe(0);
  });

  it('falls back to 500 for unknown errors', async () => {
    await expect(
      lastValueFrom(
        interceptor.intercept(
          makeContext('/request', 'GET', 500),
          handlerFailing(new Error('unexpected')),
        ),
      ),
    ).rejects.toThrow('unexpected');

    const values = await findMetric(service, 'condo_api_http_requests_total');
    expect(values.some((item) => item.labels.status_code === '500')).toBe(true);
  });

  it('does not observe the /metrics route', async () => {
    await lastValueFrom(
      interceptor.intercept(makeContext('/metrics'), handlerReturning('ok')),
    );

    const values = await findMetric(service, 'condo_api_http_requests_total');
    expect(values).toHaveLength(0);

    const inFlight = await findMetric(
      service,
      'condo_api_http_requests_in_flight',
    );
    expect(inFlight[0]?.value).toBe(0);
  });
});
