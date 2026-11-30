const mockLoggerFatal = jest.fn();
const mockLoggerLog = jest.fn();
const mockLogger = jest.fn().mockImplementation(() => ({
  fatal: mockLoggerFatal,
  log: mockLoggerLog,
}));
const mockNestFactoryCreate = jest.fn();
const mockConfigureApp = jest.fn();
const mockAppModule = class AppModule {};

jest.mock('@nestjs/common', () => ({
  Logger: mockLogger,
}));
jest.mock('@nestjs/core', () => ({
  NestFactory: { create: mockNestFactoryCreate },
}));
jest.mock('./app.module', () => ({
  AppModule: mockAppModule,
}));
jest.mock('./app.setup', () => ({
  configureApp: mockConfigureApp,
}));

const envKeys = ['NODE_ENV', 'SUPABASE_URL', 'PORT'];
const originalEnv = Object.fromEntries(
  envKeys.map((key) => [key, process.env[key]]),
);

const app = {
  enableShutdownHooks: jest.fn(),
  listen: jest.fn().mockResolvedValue(undefined),
  close: jest.fn(),
};

const loadMain = async () => {
  jest.resetModules();
  mockNestFactoryCreate.mockResolvedValue(app);
  jest.requireActual('./main');
  await new Promise((resolve) => setImmediate(resolve));

  return {
    AppModule: mockAppModule,
    configureApp: mockConfigureApp,
    logger: { fatal: mockLoggerFatal, log: mockLoggerLog },
    create: mockNestFactoryCreate,
  };
};

describe('bootstrap', () => {
  const originalExit = Object.getOwnPropertyDescriptor(process, 'exit')
    ?.value as NodeJS.Process['exit'];
  let mockExit: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    for (const key of envKeys) delete process.env[key];
    mockExit = jest.fn();
    process.exit = mockExit as never;
  });

  afterEach(() => {
    process.exit = originalExit;
    for (const key of envKeys) {
      const value = originalEnv[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('boots with debug levels and default port outside production', async () => {
    process.env.NODE_ENV = 'test';
    process.env.SUPABASE_URL = 'http://localhost:54321';

    const { AppModule, configureApp, logger, create } = await loadMain();

    expect(create).toHaveBeenCalledWith(AppModule, {
      logger: ['error', 'warn', 'log', 'debug', 'verbose'],
    });
    expect(configureApp).toHaveBeenCalledWith(app);
    expect(app.enableShutdownHooks).toHaveBeenCalled();
    expect(app.listen).toHaveBeenCalledWith(3000);
    expect(logger.log).toHaveBeenCalledWith('API rodando na porta 3000');
    expect(mockExit).not.toHaveBeenCalled();
  });

  it('boots with restricted levels and configured port in production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.SUPABASE_URL = 'https://ref.supabase.co';
    process.env.PORT = '4000';

    const { create, logger } = await loadMain();

    expect(create).toHaveBeenCalledWith(expect.any(Function), {
      logger: ['error', 'warn', 'log'],
    });
    expect(app.listen).toHaveBeenCalledWith('4000');
    expect(logger.fatal).not.toHaveBeenCalled();
    expect(mockExit).not.toHaveBeenCalled();
  });

  it('stops production when SUPABASE_URL is not HTTPS', async () => {
    process.env.NODE_ENV = 'production';
    process.env.SUPABASE_URL = 'http://ref.supabase.co';

    const { logger } = await loadMain();

    expect(logger.fatal).toHaveBeenCalledWith(
      'SUPABASE_URL deve usar HTTPS em produção. Encerrando.',
    );
    expect(mockExit).toHaveBeenCalledWith(1);
  });

  it('stops production when SUPABASE_URL is missing', async () => {
    process.env.NODE_ENV = 'production';

    const { logger } = await loadMain();

    expect(logger.fatal).toHaveBeenCalled();
    expect(mockExit).toHaveBeenCalledWith(1);
  });
});
