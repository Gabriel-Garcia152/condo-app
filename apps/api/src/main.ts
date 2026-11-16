import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger, LogLevel } from '@nestjs/common';
import { configureApp } from './app.setup';

declare const module: {
  hot?: { accept(): void; dispose(cb: () => void): void };
};

async function bootstrap() {
  const isProduction = process.env.NODE_ENV === 'production';
  const logLevels: LogLevel[] = isProduction
    ? ['error', 'warn', 'log']
    : ['error', 'warn', 'log', 'debug', 'verbose'];

  const app = await NestFactory.create(AppModule, {
    logger: logLevels,
  });
  const logger = new Logger('Bootstrap');

  const supabaseUrl = process.env.SUPABASE_URL;
  if (isProduction && !supabaseUrl?.startsWith('https://')) {
    logger.fatal('SUPABASE_URL deve usar HTTPS em produção. Encerrando.');
    process.exit(1);
  }

  configureApp(app);

  const port = process.env.PORT ?? 3000;
  app.enableShutdownHooks();
  await app.listen(port);
  logger.log(`API rodando na porta ${port}`);

  if (module.hot) {
    module.hot.accept();
    module.hot.dispose(() => void app.close());
  }
}
void bootstrap();
