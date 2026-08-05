import { AllExceptionsFilter } from './all-exceptions.filter';
import { HttpException, HttpStatus } from '@nestjs/common';

function makeHost() {
  const json = jest.fn() as jest.Mock<void, [body: Record<string, unknown>]>;
  const response = {
    status: jest.fn().mockReturnThis(),
    json,
  };
  const request = { method: 'GET', url: '/test' };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as never;
  return { response, host };
}

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;

  beforeEach(() => {
    filter = new AllExceptionsFilter();
  });

  afterEach(() => {
    delete process.env.NODE_ENV;
    jest.restoreAllMocks();
  });

  it('formats an HttpException with a string response', () => {
    const { response, host } = makeHost();

    filter.catch(new HttpException('Não autorizado', 401), host);

    expect(response.status).toHaveBeenCalledWith(401);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        message: 'Não autorizado',
        path: '/test',
      }),
    );
  });

  it('formats an HttpException with an array message', () => {
    const { response, host } = makeHost();

    filter.catch(
      new HttpException(
        {
          message: ['email must be an email', 'password is too weak'],
          statusCode: 400,
        },
        HttpStatus.BAD_REQUEST,
      ),
      host,
    );

    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        message: ['email must be an email', 'password is too weak'],
      }),
    );
  });

  it('uses the default message when an HttpException response has no message', () => {
    const { response, host } = makeHost();

    filter.catch(
      new HttpException({ error: 'unknown', statusCode: 418 }, 418),
      host,
    );

    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 418,
        message: 'Erro interno do servidor',
      }),
    );
  });

  it('returns a generic 500 for unknown errors in production', () => {
    process.env.NODE_ENV = 'production';
    const { response, host } = makeHost();

    filter.catch(new Error('boom'), host);

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        message: 'Erro interno do servidor',
      }),
    );
    const body = response.json.mock.calls[0][0];
    expect(body.trace).toBeUndefined();
  });

  it('includes the error trace outside production', () => {
    process.env.NODE_ENV = 'test';
    const { response, host } = makeHost();

    filter.catch(new Error('boom'), host);

    const body = response.json.mock.calls[0][0];
    expect(body.trace).toContain('Error: boom');
  });

  it('logs 5xx errors with the request context', () => {
    process.env.NODE_ENV = 'production';
    const { host } = makeHost();
    const logSpy = jest.spyOn(filter['logger'], 'error');

    filter.catch(new Error('boom'), host);

    expect(logSpy).toHaveBeenCalledWith('GET /test 500', expect.any(String));
  });

  it('does not log 4xx errors', () => {
    const { host } = makeHost();
    const logSpy = jest.spyOn(filter['logger'], 'error');

    filter.catch(new HttpException('bad request', 400), host);

    expect(logSpy).not.toHaveBeenCalled();
  });
});
