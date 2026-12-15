import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const config = new DocumentBuilder()
    .setTitle('Vocab APP')
    .setDescription('vocab')
    .setVersion('1.0')
    .addTag('vocab')
    .build();
  const documentFactory = () => SwaggerModule.createDocument(app, config);

  SwaggerModule.setup('api', app, documentFactory);

  app.enableCors({
    origin: ['http://localhost:4200'],
  });

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
