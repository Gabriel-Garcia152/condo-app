const mockSwaggerCreateDocument = jest.fn().mockReturnValue({
  openapi: '3.0.0',
  info: { title: 'Condo Garcia API' },
});
const mockSwaggerSetup = jest.fn();

jest.mock('@nestjs/swagger', () => ({
  DocumentBuilder: jest.fn().mockImplementation(() => ({
    setTitle: jest.fn().mockReturnThis(),
    setDescription: jest.fn().mockReturnThis(),
    setVersion: jest.fn().mockReturnThis(),
    addBearerAuth: jest.fn().mockReturnThis(),
    build: jest.fn().mockReturnValue({
      openapi: '3.0.0',
      info: { title: 'Condo Garcia API' },
    }),
  })),
  SwaggerModule: {
    createDocument: mockSwaggerCreateDocument,
    setup: mockSwaggerSetup,
  },
}));
jest.mock('helmet', () => ({
  __esModule: true,
  default: jest.fn(() => 'helmet'),
}));
jest.mock('cookie-parser', () => ({
  __esModule: true,
  default: jest.fn(() => 'cookies'),
}));
jest.mock('express', () => ({
  static: jest.fn(() => 'static'),
}));

import { Logger, ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { createHmac } from 'crypto';
import * as express from 'express';
import { configureApp } from './app.setup';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

const envKeys = [
  'STORAGE_DRIVER',
  'SUPABASE_JWT_SECRET',
  'UPLOAD_DIR',
  'CORS_ORIGIN',
  'SWAGGER_ENABLED',
];
const originalEnv = Object.fromEntries(
  envKeys.map((key) => [key, process.env[key]]),
);

const makeApp = () => {
  const mocks = {
    use: jest.fn(),
    useGlobalFilters: jest.fn(),
    useGlobalPipes: jest.fn(),
    enableCors: jest.fn(),
  };
  return { app: mocks as unknown as INestApplication, mocks };
};

const makeRes = () => {
  const res = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return res;
};

const signatureFor = (key: string, expires: string | number, secret: string) =>
  createHmac('sha256', secret).update(`${key}:${expires}`).digest('hex');

const makeReq = (key: string, expires: string | number, signature: string) => ({
  path: `/${key}`,
  originalUrl: `/uploads/${key}?expires=${expires}&signature=${signature}`,
});

const runUpload = (req: unknown) => {
  process.env.STORAGE_DRIVER = 'local';
  process.env.SUPABASE_JWT_SECRET = 'upload-secret';
  const { app, mocks } = makeApp();
  configureApp(app);
  const useCalls = mocks.use.mock.calls as Array<
    [string, (req: unknown, res: unknown, next: jest.Mock) => void]
  >;
  const middleware = useCalls.find((call) => call[0] === '/uploads')?.[1];
  if (!middleware) {
    throw new Error('Middleware /uploads não registrado');
  }
  const res = makeRes();
  const next = jest.fn();
  middleware(req, res, next);
  return { res, next };
};

describe('configureApp', () => {
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    for (const key of envKeys) delete process.env[key];
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    for (const key of envKeys) {
      const value = originalEnv[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('installs helmet, cookies, exception filter and validation pipe', () => {
    const { app, mocks } = makeApp();

    expect(configureApp(app)).toBe(app);
    expect(mocks.use).toHaveBeenCalledWith('helmet');
    expect(mocks.use).toHaveBeenCalledWith('cookies');
    expect(mocks.use).toHaveBeenCalledTimes(2);
    expect(mocks.useGlobalFilters).toHaveBeenCalledWith(
      expect.any(AllExceptionsFilter),
    );
    expect(mocks.useGlobalPipes).toHaveBeenCalledWith(
      expect.any(ValidationPipe),
    );
  });

  it('uses the default CORS origin', () => {
    const { app, mocks } = makeApp();

    configureApp(app);

    expect(mocks.enableCors).toHaveBeenCalledWith({
      origin: 'http://localhost:3001',
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      credentials: true,
    });
  });

  it('supports multiple CORS origins', () => {
    process.env.CORS_ORIGIN = 'http://a.test, http://b.test';
    const { app, mocks } = makeApp();

    configureApp(app);

    expect(mocks.enableCors).toHaveBeenCalledWith(
      expect.objectContaining({
        origin: ['http://a.test', 'http://b.test'],
      }),
    );
  });

  it('does not mount uploads when the storage driver is not local', () => {
    const { app, mocks } = makeApp();

    configureApp(app);

    expect(mocks.use).not.toHaveBeenCalledWith('/uploads', expect.anything());
  });

  it('mounts signed local uploads with the configured directory', () => {
    process.env.STORAGE_DRIVER = 'local';
    process.env.SUPABASE_JWT_SECRET = 'upload-secret';
    process.env.UPLOAD_DIR = '/tmp/uploads';
    const { app, mocks } = makeApp();

    configureApp(app);

    expect(express.static).toHaveBeenCalledWith('/tmp/uploads');
    expect(mocks.use).toHaveBeenCalledWith('/uploads', expect.any(Function));
    expect(mocks.use).toHaveBeenCalledWith('/uploads', 'static');
    expect(mocks.use).toHaveBeenCalledTimes(4);
  });

  it('accepts a valid signed upload link', () => {
    const expires = Math.floor(Date.now() / 1000) + 600;
    const key = 'avatars/photo.png';

    const { res, next } = runUpload(
      makeReq(key, expires, signatureFor(key, expires, 'upload-secret')),
    );

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  it.each([
    [
      'missing key',
      makeReq('', Math.floor(Date.now() / 1000) + 600, 'a'.repeat(64)),
    ],
    [
      'traversal',
      makeReq(
        'avatars/../secret.png',
        Math.floor(Date.now() / 1000) + 600,
        signatureFor(
          'avatars/../secret.png',
          Math.floor(Date.now() / 1000) + 600,
          'upload-secret',
        ),
      ),
    ],
    [
      'backslash',
      makeReq(
        'avatars\\secret.png',
        Math.floor(Date.now() / 1000) + 600,
        signatureFor(
          'avatars\\secret.png',
          Math.floor(Date.now() / 1000) + 600,
          'upload-secret',
        ),
      ),
    ],
    [
      'expired',
      makeReq(
        'avatars/photo.png',
        Math.floor(Date.now() / 1000) - 120,
        signatureFor(
          'avatars/photo.png',
          Math.floor(Date.now() / 1000) - 120,
          'upload-secret',
        ),
      ),
    ],
    [
      'non integer expiration',
      makeReq(
        'avatars/photo.png',
        'abc',
        signatureFor('avatars/photo.png', 'abc', 'upload-secret'),
      ),
    ],
    ['malformed signature', makeReq('avatars/photo.png', 9999999999, 'xyz')],
    [
      'wrong signature',
      makeReq('avatars/photo.png', 9999999999, 'b'.repeat(64)),
    ],
  ])('rejects an upload link with %s', (_description, req) => {
    const { res, next } = runUpload(req);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Link do arquivo inválido ou expirado',
    });
  });

  it('does not enable Swagger by default', () => {
    const { app } = makeApp();

    configureApp(app);

    expect(mockSwaggerCreateDocument).not.toHaveBeenCalled();
    expect(mockSwaggerSetup).not.toHaveBeenCalled();
  });

  it('enables Swagger when requested', () => {
    process.env.SWAGGER_ENABLED = 'true';
    const { app } = makeApp();

    configureApp(app);

    expect(mockSwaggerCreateDocument).toHaveBeenCalledWith(
      app,
      expect.objectContaining({ info: expect.any(Object) as object }),
    );
    expect(mockSwaggerSetup).toHaveBeenCalledWith(
      'api',
      app,
      expect.objectContaining({ openapi: '3.0.0' }),
    );
    expect(logSpy).toHaveBeenCalledWith('Swagger habilitado em /api');
  });
});
