import { randomUUID } from 'node:crypto';

import { AuthenticationContext } from '@nestjs/authentication';
import { ForbiddenException, HttpException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  DataSource,
  IsNull,
  LessThanOrEqual,
  MoreThan,
  Not,
  type EntityManager,
} from 'typeorm';

import {
  Practice,
  PracticeError,
} from '../practices/entities/practice.entity.js';
import { User } from '../users/user.entity.js';
import { Example, Link, Meaning, Word } from '../words/entities/word.entity.js';
import { DemoAiUsage, type DemoAiUsageKind } from './demo-ai-usage.entity.js';
import { DemoAiUsageDto } from './dto/demo-ai-usage.dto.js';
import { DemoStatusDto } from './dto/demo-status.dto.js';

/** demo user 建立後多久過期 */
export const DEMO_TTL_MS = 2 * 60 * 60 * 1000;

/** 同時最多幾個還沒過期的 demo user */
export const MAX_DEMO_USERS = 20;

/** 每個 demo user 的 AI 補字、AI 批改各幾次 */
export const DEMO_AI_LIMIT_PER_USER = 5;

/** 所有 demo user 加起來，往前推 DEMO_AI_WINDOW_MS 內最多幾次 */
export const DEMO_AI_LIMIT_TOTAL = 100;

/** 算總次數的時間範圍：往前推 24 小時 */
export const DEMO_AI_WINDOW_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class DemoService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly authenticationContext: AuthenticationContext,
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

  /** 目前的試用人數；滿了的話加上最早的到期時間。只查不刪，過期的用時間條件排除 */
  async getStatus(): Promise<DemoStatusDto> {
    const live = { demoExpiresAt: MoreThan(new Date()) };
    const active = await this.dataSource.manager.count(User, { where: live });
    if (active < MAX_DEMO_USERS) {
      return { active, max: MAX_DEMO_USERS, nextSlotAt: null };
    }
    const earliest = await this.dataSource.manager.findOne(User, {
      where: live,
      order: { demoExpiresAt: 'ASC' },
    });
    return {
      active,
      max: MAX_DEMO_USERS,
      nextSlotAt: earliest?.demoExpiresAt ?? null,
    };
  }

  /** 這個 demo user 的 AI 補字、AI 批改各用了幾次 */
  async getAiUsage(userId: number): Promise<DemoAiUsageDto> {
    const count = async (kind: DemoAiUsageKind) => ({
      used: await this.dataSource.manager.count(DemoAiUsage, {
        where: { userId, kind },
      }),
      limit: DEMO_AI_LIMIT_PER_USER,
    });
    return { fill: await count('fill'), grade: await count('grade') };
  }

  /**
   * 現在登入的是 demo user 的話，檢查這種 AI 還能不能用，不能就丟 429。
   * 一般使用者直接跳過
   */
  async checkAiQuota(kind: DemoAiUsageKind): Promise<void> {
    const user = this.authenticationContext.requireUser();
    if (!user.demoExpiresAt) return;
    const count = await this.dataSource.manager.count(DemoAiUsage, {
      where: { userId: user.id, kind },
    });
    if (count >= DEMO_AI_LIMIT_PER_USER) {
      throw new HttpException('This demo user has used up its AI tries', 429);
    }

    const totalCount = await this.dataSource.manager.count(DemoAiUsage, {
      where: { createdAt: MoreThan(new Date(Date.now() - DEMO_AI_WINDOW_MS)) },
    });
    if (totalCount >= DEMO_AI_LIMIT_TOTAL) {
      throw new HttpException(
        'All demo users together have used up the AI tries for the last 24 hours',
        429,
      );
    }
  }

  /** 現在登入的是 demo user 的話，記一次這種 AI。一般使用者直接跳過 */
  async recordAiUsage(kind: DemoAiUsageKind): Promise<void> {
    const user = this.authenticationContext.requireUser();
    if (!user.demoExpiresAt) return;
    await this.dataSource.manager.insert(DemoAiUsage, {
      userId: user.id,
      kind,
    });
  }

  /**
   * 刪掉這個 demo user（CASCADE 連資料和 session 一起刪）。
   * 只刪 demo user：傳進一般使用者的 id 時什麼都不做
   */
  async deleteDemoUser(userId: number): Promise<void> {
    await this.dataSource.manager.delete(User, {
      id: userId,
      demoExpiresAt: Not(IsNull()),
    });
  }

  /** 把範本帳號的單字、意思、例句、連結、練習、批改錯誤複製給 demo user */
  private async copyTemplate(
    manager: EntityManager,
    templateUserId: number,
    demoUserId: number,
  ): Promise<void> {
    const templateWords = await manager.find(Word, {
      where: { userId: templateUserId },
    });
    if (templateWords.length === 0) return;
    const wordsToInsert = templateWords.map(({ id: _id, ...rest }) => ({
      ...rest,
      userId: demoUserId,
    }));
    const wordsResult = await manager.insert(Word, wordsToInsert);
    const wordIdMap = new Map(
      templateWords.map((word, i) => [word.id, wordsResult.identifiers[i].id]),
    );

    // embedding 是 select: false，find 只能全部列出來，所以用 addSelect 多帶這一欄
    const templateMeanings = await manager
      .createQueryBuilder(Meaning, 'm')
      .addSelect('m.embedding')
      .innerJoin('m.word', 'w')
      .addSelect('w.id')
      .where('w.userId = :id', { id: templateUserId })
      .getMany();
    const meaningIdMap = new Map<number, number>();
    if (templateMeanings.length > 0) {
      const meaningsToInsert = templateMeanings.map(
        ({ id: _id, word, ...rest }) => ({
          ...rest,
          word: { id: wordIdMap.get(word.id) },
        }),
      );
      const meaningsResult = await manager.insert(Meaning, meaningsToInsert);
      templateMeanings.forEach((meaning, i) =>
        meaningIdMap.set(meaning.id, meaningsResult.identifiers[i].id),
      );
    }

    const templateLinks = await manager.find(Link, {
      where: { word: { userId: templateUserId } },
      relations: { word: true },
    });
    if (templateLinks.length > 0) {
      await manager.insert(
        Link,
        templateLinks.map(({ id: _id, word, ...rest }) => ({
          ...rest,
          word: { id: wordIdMap.get(word.id) },
        })),
      );
    }

    const templateExamples = await manager.find(Example, {
      where: { meaning: { word: { userId: templateUserId } } },
      relations: { meaning: true },
    });
    if (templateExamples.length > 0) {
      await manager.insert(
        Example,
        templateExamples.map(({ id: _id, meaning, ...rest }) => ({
          ...rest,
          meaning: { id: meaningIdMap.get(meaning.id) },
        })),
      );
    }

    const templatePractices = await manager.find(Practice, {
      where: { word: { userId: templateUserId } },
      relations: { word: true, meaning: true },
    });
    const practiceIdMap = new Map<number, number>();
    if (templatePractices.length > 0) {
      const practicesResult = await manager.insert(
        Practice,
        templatePractices.map(({ id: _id, word, meaning, ...rest }) => ({
          ...rest,
          word: { id: wordIdMap.get(word.id) },
          // 沒指定意思的練習，複製後也不指定
          meaning: meaning ? { id: meaningIdMap.get(meaning.id) } : null,
        })),
      );
      templatePractices.forEach((practice, i) =>
        practiceIdMap.set(practice.id, practicesResult.identifiers[i].id),
      );
    }

    const templateErrors = await manager.find(PracticeError, {
      where: { practice: { word: { userId: templateUserId } } },
      relations: { practice: true },
    });
    if (templateErrors.length > 0) {
      await manager.insert(
        PracticeError,
        templateErrors.map(({ id: _id, practice, ...rest }) => ({
          ...rest,
          practice: { id: practiceIdMap.get(practice.id) },
        })),
      );
    }
  }
}
