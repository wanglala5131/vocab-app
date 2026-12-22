import { randomUUID } from 'node:crypto';

import { ForbiddenException, HttpException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  DataSource,
  LessThanOrEqual,
  MoreThan,
  type EntityManager,
} from 'typeorm';

import { User } from '../users/user.entity.js';

/** demo user 建立後多久過期 */
export const DEMO_TTL_MS = 2 * 60 * 60 * 1000;

/** 同時最多幾個還沒過期的 demo user */
export const MAX_DEMO_USERS = 20;

@Injectable()
export class DemoService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
  ) {}

  /**
   * 建一個 demo user，複製範本帳號的資料給它，回傳新的 user（不含 passwordHash）。
   * 只建 user、不登入：session 要等交易 commit 之後才能建。
   * 範本帳號（DEMO_TEMPLATE_EMAIL）沒設定或找不到時丟 403；demo user 已滿時丟 429。
   */
  async createDemoUser(): Promise<User> {
    const templateEmail = this.configService.get('DEMO_TEMPLATE_EMAIL');
    if (!templateEmail) {
      throw new ForbiddenException('Demo is not available');
    }

    const templateUser = await this.dataSource.manager.findOne(User, {
      where: { email: templateEmail },
    });
    if (!templateUser) {
      throw new ForbiddenException('Demo is not available');
    }

    const user = await this.dataSource.transaction(async (manager) => {
      await manager.delete(User, {
        demoExpiresAt: LessThanOrEqual(new Date()),
      });
      const notExpiredDemos = await manager.count(User, {
        where: { demoExpiresAt: MoreThan(new Date()) },
      });
      if (notExpiredDemos >= MAX_DEMO_USERS) {
        throw new HttpException('Too many demo users, try again later', 429);
      }
      const demoEmail = `demo-${randomUUID()}@demo.invalid`;
      const demoUser = await manager.save(User, {
        email: demoEmail,
        passwordHash: null,
        demoExpiresAt: new Date(Date.now() + DEMO_TTL_MS),
      });
      await this.copyTemplate(manager, templateUser.id, demoUser.id);
      return {
        id: demoUser.id,
        email: demoUser.email,
        demoExpiresAt: demoUser.demoExpiresAt,
        createdAt: demoUser.createdAt,
      };
    });

    return user;
  }

  /** 把範本帳號的單字、意思、例句、連結、練習、批改錯誤複製給 demo user */
  private async copyTemplate(
    manager: EntityManager,
    templateUserId: number,
    demoUserId: number,
  ): Promise<void> {
    // TODO(5b)
  }
}
