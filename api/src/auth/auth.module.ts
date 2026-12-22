import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DemoModule } from '../demo/demo.module.js';
import { UsersModule } from '../users/users.module.js';

import './auth-types.js';

import { AuthController } from './auth.controller.js';
import { PgSessionStore } from './pg-session.store.js';
import { SessionAuth } from './session-auth.provider.js';
import { Session } from './session.entity.js';

@Module({
  imports: [
    UsersModule,
    DemoModule,
    ConfigModule,
    TypeOrmModule.forFeature([Session]),
  ],
  providers: [PgSessionStore, SessionAuth],
  controllers: [AuthController],
})
export class AuthModule {}
