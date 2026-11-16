import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import * as express from 'express';
import { createHmac, timingSafeEqual } from 'crypto';
import { join, resolve } from 'path';
import type { Request, Response, NextFunction } from 'express';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

function createUploadAuthMiddleware(signingSecret: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.path.replace(/^\/+/, '');
    const query = new URLSearchParams(req.originalUrl.split('?')[1] ?? '');
    const expires = Number(query.get('expires'));
    const supplied = query.get('signature') ?? '';
    const expected = createHmac('sha256', signingSecret)
      .update(`${key}:${expires}`)
      .digest('hex');
    const validSignature =
      /^[a-f0-9]{64}$/i.test(supplied) &&
      timingSafeEqual(
        Buffer.from(supplied, 'hex'),
        Buffer.from(expected, 'hex'),
      );

    if (
      !key ||
      key.includes('..') ||
      key.includes('\\') ||
      !Number.isSafeInteger(expires) ||
      expires <= Math.floor(Date.now() / 1000) ||
      !validSignature
    ) {
      res.status(401).json({ message: 'Link do arquivo inválido ou expirado' });
      return;
    }

    next();
  };
}

export function configureApp(app: INestApplication): INestApplication {
  const logger = new Logger('Bootstrap');

  app.useGlobalFilters(new AllExceptionsFilter());
  app.use(helmet());
  app.use(cookieParser());

  if (process.env.STORAGE_DRIVER === 'local') {
    app.use(
      '/uploads',
      createUploadAuthMiddleware(process.env.SUPABASE_JWT_SECRET ?? ''),
    );
    app.use(
      '/uploads',
      express.static(
        resolve(process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads')),
      ),
    );
  }

  const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:3001';
  const allowedOrigins = corsOrigin
    .split(',')
    .map((origin) => origin.trim())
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

  return app;
}
