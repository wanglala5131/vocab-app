import {
  AuthenticationStorage,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { LessThan, LessThanOrEqual, Repository } from 'typeorm';

import { Session } from './session.entity.js';

function toSessionRecord(sessions: Session[]): SessionRecord[] {
  return sessions.map((session) => ({
    id: session.id,
    userId: String(session.userId),
    createdAt: session.createdAt,
    lastActiveAt: session.lastActiveAt,
    expiresAt: session.expiresAt,
  }));
}

/**
 * 把 session 存在 PostgreSQL 的 sessions 表（db/sessions.sql）。
 * 套件傳進來的 userId 是字串，存的時候轉成數字；時間都由套件傳入，不用資料庫的 now()。
 */
@Injectable()
export class PgSessionStore implements SessionStore {
  private readonly logger = new Logger(PgSessionStore.name);

  constructor(
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ sessions: this });
  }

  /**
   * 用 id 找 session，找不到回 undefined（不是 null）。過期的也照樣回傳，套件會檢查。
   * 用關聯一起查出使用者（JOIN users），放在 extra.user，每個請求就只要查一次資料庫。
   */
  async getSession(id: string): Promise<SessionRecord | undefined> {
    const session = await this.sessionRepository.findOne({
      where: { id },
      relations: { user: true },
    });
    if (!session) {
      return undefined;
    }
    const [record] = toSessionRecord([session]);
    return { ...record, extra: { user: session.user } };
  }

  /** 新增一筆 session（record 不會有 extra）；順便刪掉 expiresAt 已經過了的 session */
  async createSession(record: SessionRecord): Promise<void> {
    const { id, userId, createdAt, expiresAt, lastActiveAt } = record;

    try {
      await this.sessionRepository.delete({
        expiresAt: LessThanOrEqual(createdAt),
      });
    } catch (error) {
      this.logger.warn(
        `Delete expired sessions failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    await this.sessionRepository.insert({
      id,
      userId: Number(userId),
      createdAt,
      expiresAt,
      lastActiveAt,
    });
  }

  /**
   * 更新最後使用時間：只在 session 還在、而且新的時間比較晚時才改。
   * 要一句 UPDATE 完成（條件寫在 where 裡），不能先查再改。
   */
  async touchSession(id: string, lastActiveAt: Date): Promise<void> {
    await this.sessionRepository.update(
      { id, lastActiveAt: LessThan(lastActiveAt) },
      { lastActiveAt },
    );
  }

  /** 刪掉一筆 session，回傳這次有沒有真的刪到（已經不在回 false） */
  async deleteSession(id: string): Promise<boolean> {
    const result = await this.sessionRepository.delete({ id });
    return (result.affected ?? 0) > 0;
  }

  /** 這個使用者所有的 session（含過期的），不用帶 extra */
  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const sessions = await this.sessionRepository.findBy({
      userId: Number(userId),
    });
    return toSessionRecord(sessions);
  }

  /** 刪掉這個使用者所有的 session（登出所有裝置） */
  async deleteUserSessions(userId: string): Promise<void> {
    await this.sessionRepository.delete({ userId: Number(userId) });
  }
}
