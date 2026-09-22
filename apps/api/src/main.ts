import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe, Logger, LogLevel } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import * as express from 'express';
import { join } from 'path';
import type { Request, Response, NextFunction } from 'express';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { JwtVerifierService } from './modules/auth/supabase/jwt-verifier.service';

declare const module: {
  hot?: { accept(): void; dispose(cb: () => void): void };
};

function createUploadAuthMiddleware(verifier: JwtVerifierService) {
  const logger = new Logger('UploadAuth');
  return async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const cookies = req.cookies as Record<string, string> | undefined;
    const token =
      cookies?.['auth-token'] ??
      req.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      res.status(401).json({ message: 'Autenticação necessária' });
      return;
    }

    try {
      // Valida apenas a assinatura matemática + aud/iss/exp (JWKS → HS256).
      // Sem round-trip ao banco (PG) para servir o arquivo.
      await verifier.verify(token);
      next();
    } catch {
      logger.warn('Tentativa de acesso a upload com token inválido');
      res.status(401).json({ message: 'Token inválido' });
    }
  };
}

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

  app.useGlobalFilters(new AllExceptionsFilter());
  app.use(helmet());
  app.use(cookieParser());

  const uploadVerifier = app.get(JwtVerifierService);
  app.use('/uploads', createUploadAuthMiddleware(uploadVerifier));
  app.use('/uploads', express.static(join(process.cwd(), 'uploads')));

  const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:3001';
  const allowedOrigins = corsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  if (process.env.SWAGGER_ENABLED === 'true') {
    const config = new DocumentBuilder()
      .setTitle('Condo Garcia API')
      .setDescription('Documentação dos endpoints')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api', app, document);
    logger.log('Swagger habilitado em /api');
  }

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
