import {
  ExecutionContext,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { MetricsTokenGuard } from './metrics-token.guard';

const makeContext = (authorization?: string): ExecutionContext =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ headers: { authorization } }),
    }),
  }) as unknown as ExecutionContext;

describe('MetricsTokenGuard', () => {
  const originalEnabled = process.env.METRICS_ENABLED;
  const originalToken = process.env.METRICS_TOKEN;
  let guard: MetricsTokenGuard;

  beforeEach(() => {
    process.env.METRICS_ENABLED = 'true';
    process.env.METRICS_TOKEN = 'secret-token';
    guard = new MetricsTokenGuard();
  });

  afterEach(() => {
    if (originalEnabled === undefined) delete process.env.METRICS_ENABLED;
    else process.env.METRICS_ENABLED = originalEnabled;

    if (originalToken === undefined) delete process.env.METRICS_TOKEN;
    else process.env.METRICS_TOKEN = originalToken;
  });

  it('returns 404 when metrics are disabled', () => {
    process.env.METRICS_ENABLED = 'false';

    expect(() => guard.canActivate(makeContext('Bearer secret-token'))).toThrow(
      NotFoundException,
    );
  });

  it('returns 404 when the expected token is missing', () => {
    delete process.env.METRICS_TOKEN;

    expect(() => guard.canActivate(makeContext('Bearer secret-token'))).toThrow(
      NotFoundException,
    );
  });

  it('rejects missing authorization', () => {
    expect(() => guard.canActivate(makeContext())).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a malformed authorization header', () => {
    expect(() => guard.canActivate(makeContext('Basic abc'))).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a token with a different length', () => {
    expect(() => guard.canActivate(makeContext('Bearer short'))).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a token with the same length but different content', () => {
    expect(() => guard.canActivate(makeContext('Bearer secret-tokeX'))).toThrow(
      UnauthorizedException,
    );
  });

  it('accepts the expected token', () => {
    expect(guard.canActivate(makeContext('Bearer secret-token'))).toBe(true);
  });
});
