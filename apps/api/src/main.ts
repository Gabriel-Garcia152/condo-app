import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe, Logger, LogLevel } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import * as express from 'express';
import { join } from 'path';
import { JwtService } from '@nestjs/jwt';
import type { Request, Response, NextFunction } from 'express';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { PrismaService } from './modules/prisma/prisma.service';

declare const module: {
  hot?: { accept(): void; dispose(cb: () => void): void };
};

function createUploadAuthMiddleware(
  jwtService: JwtService,
  prisma: PrismaService,
) {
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
      const verified = jwtService.verify<{ sub: string }>(token);
      if (!verified.sub) {
        res.status(401).json({ message: 'Token inválido' });
        return;
      }

      const user = await prisma.user.findUnique({
        where: { id: verified.sub },
        select: { isActive: true },
      });

      if (!user || !user.isActive) {
        res.status(401).json({ message: 'Usuário inativo ou não encontrado' });
        return;
      }

      next();
    } catch {
      logger.warn('Tentativa de acesso a upload com token inválido');
      res.status(401).json({ message: 'Token inválido' });
    }
  };
}

const WEAK_SECRETS = new Set([
  'change_me_in_production',
  'secret',
  'password',
  'jwt_secret',
  'changeme',
  'supersecret',
  'your-secret-key',
  'my-secret',
]);

function validateJwtSecret(logger: Logger): void {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    logger.fatal('JWT_SECRET não está definido. Encerrando.');
    process.exit(1);
  }
  if (secret.length < 32) {
    logger.fatal(
      `JWT_SECRET muito curto (${secret.length} chars). Mínimo: 32. Encerrando.`,
    );
    process.exit(1);
  }
  if (WEAK_SECRETS.has(secret.toLowerCase())) {
    logger.fatal(
      "JWT_SECRET é um valor padrão/fraco. Gere com: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"",
    );
    process.exit(1);
  }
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

  validateJwtSecret(logger);

  app.useGlobalFilters(new AllExceptionsFilter());
  app.use(helmet());
  app.use(cookieParser());

  const jwtService = app.get(JwtService);
  const prismaService = app.get(PrismaService);
  app.use('/uploads', createUploadAuthMiddleware(jwtService, prismaService));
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
      .setTitle('Condo App API')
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
