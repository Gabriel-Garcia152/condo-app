import { MetricsService } from './metrics.service';

describe('MetricsService', () => {
  const originalPrefix = process.env.METRICS_PREFIX;

  afterEach(() => {
    if (originalPrefix === undefined) {
      delete process.env.METRICS_PREFIX;
    } else {
      process.env.METRICS_PREFIX = originalPrefix;
    }
  });

  it('registers default and HTTP metrics', async () => {
    delete process.env.METRICS_PREFIX;
    const service = new MetricsService();

    service.httpRequestsTotal.inc({
      method: 'GET',
      route: 'AppController.liveness',
      status_code: '200',
    });
    service.httpRequestDuration.observe(
      { method: 'GET', route: 'AppController.liveness', status_code: '200' },
      0.05,
    );

    const metrics = await service.registry.getMetricsAsJSON();
    const names = metrics.map((metric) => metric.name);

    expect(names).toContain('condo_api_http_requests_total');
    expect(names).toContain('condo_api_http_request_duration_seconds');
    expect(names).toContain('condo_api_http_requests_in_flight');
    expect(names).toContain('process_cpu_seconds_total');
    expect(names).toContain('nodejs_eventloop_lag_seconds');
  });

  it('uses METRICS_PREFIX for custom metrics', async () => {
    process.env.METRICS_PREFIX = 'custom_';
    const service = new MetricsService();

    const metrics = await service.registry.getMetricsAsJSON();

    expect(metrics.map((metric) => metric.name)).toContain(
      'custom_http_requests_total',
    );
  });

  it('exposes the Prometheus content type', () => {
    const service = new MetricsService();

    expect(service.contentType).toContain('text/plain');
    expect(service.contentType).toContain('version=0.0.4');
  });

  it('renders metrics as Prometheus text', async () => {
    const service = new MetricsService();

    await expect(service.metrics()).resolves.toContain(
      'condo_api_http_requests_total',
    );
  });
});
