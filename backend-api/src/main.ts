import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common'; // Adicione isso
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'; // Importe ambos daqui

declare const module: any; // Adicione isso para HMR (Hot Module Replacement)

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // 1. Configuração do Swagger
  const config = new DocumentBuilder()
    .setTitle('Minha API Nest')
    .setDescription('Documentação dos endpoints')
    .setVersion('1.0')
    .addBearerAuth() // Opcional: Adiciona campo de Token JWT no Swagger
    .build();
    
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  // 2. Configuração global do ValidationPipe
  async function bootstrap() {
    const app = await NestFactory.create(AppModule);
    app.useGlobalPipes(new ValidationPipe({
      whitelist: true,     // Remove propriedades que não estão no DTO
      forbidNonWhitelisted: true, // Erro se enviarem campos extras
      transform: true,     // Converte tipos automaticamente
    }));
    await app.listen(3000);
  }

  // 3. CORS (Evita erros ao conectar com o Front-end)
  app.enableCors();

  if (module.hot) {
    module.hot.accept();
    module.hot.dispose(() => app.close());
  }

  await app.listen(process.env.PORT ?? 3000);
  console.log(`Application is running on: ${await app.getUrl()}`);
}
bootstrap();