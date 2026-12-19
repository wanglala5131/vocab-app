import { AiModule } from '@nestjs/ai';
import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';

import { google } from '@ai-sdk/google';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ExamplesModule } from './examples/examples.module.js';
import { LinksModule } from './links/links.module.js';
import { MeaningsModule } from './meanings/meanings.module.js';
import {
  Practice,
  PracticeError,
} from './practices/entities/practice.entity.js';
import { PracticesModule } from './practices/practices.module.js';
import { AiFill } from './words/entities/ai-fill.entity.js';
import { JaPitchAccent } from './words/entities/ja-pitch-accent.entity.js';
import { Example, Link, Meaning, Word } from './words/entities/word.entity.js';
import { WordsModule } from './words/words.module.js';

@Module({
  imports: [
    WordsModule,
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get('DATABASE_HOST'),
        port: configService.get('DATABASE_PORT'),
        username: configService.get('DATABASE_USERNAME'),
        database: configService.get('DATABASE_NAME'),
        password: configService.get('DATABASE_PASSWORD'),
        entities: [
          Word,
          Link,
          Example,
          Meaning,
          AiFill,
          Practice,
          PracticeError,
          JaPitchAccent,
        ],
        synchronize: false,
      }),
      inject: [ConfigService],
    }),
    ConfigModule.forRoot({
      envFilePath: process.env.NODE_ENV === 'test' ? '.env.test' : '.env',
    }),
    MeaningsModule,
    ExamplesModule,
    LinksModule,
    PracticesModule,
    AiModule.forRoot({
      isGlobal: true,
      models: {
        default: google('gemini-3.5-flash-lite'),
      },
      defaults: { timeout: '20s', retry: { attempts: 2 } },
    }),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    },
  ],
})
export class AppModule {}
