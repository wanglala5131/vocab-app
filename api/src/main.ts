import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // 前端和 API 在同一個網址底下，API 都放在 /api 後面
  app.setGlobalPrefix('api');

  const config = new DocumentBuilder()
    .setTitle('Vocab APP')
    .setDescription('vocab')
    .setVersion('1.0')
    .addTag('vocab')
    .build();
  const documentFactory = () => SwaggerModule.createDocument(app, config);

  SwaggerModule.setup('docs', app, documentFactory);

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
