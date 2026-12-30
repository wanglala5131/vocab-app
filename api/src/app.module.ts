import { AiModule } from '@nestjs/ai';
import { AuthenticationModule } from '@nestjs/authentication';
import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';

import { google } from '@ai-sdk/google';

import { AuthModule } from './auth/auth.module.js';
import { Session } from './auth/session.entity.js';
import { SignInFailure } from './auth/sign-in-failure.entity.js';
import { CardReview } from './card-reviews/card-review.entity.js';
import { CardReviewsModule } from './card-reviews/card-reviews.module.js';
import { DemoAiUsage } from './demo/demo-ai-usage.entity.js';
import { ExamplesModule } from './examples/examples.module.js';
import { HealthController } from './health.controller.js';
import { LinksModule } from './links/links.module.js';
import { MeaningsModule } from './meanings/meanings.module.js';
import {
  Practice,
  PracticeError,
} from './practices/entities/practice.entity.js';
import { PracticesModule } from './practices/practices.module.js';
import { User } from './users/user.entity.js';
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
        ssl: configService.get('DATABASE_SSL') === 'true',
        entities: [
          Word,
          Link,
          Example,
          Meaning,
          AiFill,
          Practice,
          PracticeError,
          CardReview,
          JaPitchAccent,
          User,
          Session,
          SignInFailure,
          DemoAiUsage,
        ],
        synchronize: false,
      }),
      inject: [ConfigService],
    }),
    ConfigModule.forRoot({
      envFilePath: process.env.NODE_ENV
        ? `.env.${process.env.NODE_ENV}`
        : '.env',
    }),
    MeaningsModule,
    ExamplesModule,
    LinksModule,
    PracticesModule,
    CardReviewsModule,
    AuthenticationModule.forRoot({
      // 每個 API 預設都要登入，不用登入的加 @Public()
      globalGuard: true,
      session: {
        idleTtl: '14d',
        absoluteTtl: '30d',
        // 正式環境是 HTTPS；本機是 http，Safari 不接受 http 的 Secure cookie
        cookie: { secure: process.env.NODE_ENV === 'production' },
      },
    }),
    AuthModule,
    AiModule.forRoot({
      isGlobal: true,
      models: {
        default: google('gemini-3.5-flash-lite'),
      },
      defaults: { timeout: '20s', retry: { attempts: 2 } },
      // 呼叫時傳的 providerOptions 會整個蓋掉這裡的 google 設定（不會合併），
      // 所以存的時候和搜尋時各註冊一個，維度和 taskType 都寫在這裡
      embeddingModels: {
        document: {
          model: google.embeddingModel('gemini-embedding-001'),
          providerOptions: {
            google: {
              outputDimensionality: 768,
              taskType: 'RETRIEVAL_DOCUMENT',
            },
          },
        },
        query: {
          model: google.embeddingModel('gemini-embedding-001'),
          providerOptions: {
            google: {
              outputDimensionality: 768,
              taskType: 'RETRIEVAL_QUERY',
            },
          },
        },
      },
      embeddingDefaults: { timeout: '5s', retry: { attempts: 2 } },
    }),
  ],
  controllers: [HealthController],
  providers: [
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
