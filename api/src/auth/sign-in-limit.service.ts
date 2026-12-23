import { HttpException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { LessThanOrEqual, MoreThan, Repository } from 'typeorm';

import { SignInFailure } from './sign-in-failure.entity.js';

/** 同一個 email 在 SIGN_IN_WINDOW_MS 內最多錯幾次 */
export const MAX_SIGN_IN_FAILURES = 10;

/** 算失敗次數的時間範圍：往前推 15 分鐘 */
export const SIGN_IN_WINDOW_MS = 15 * 60 * 1000;

/** 限制同一個 email 登入失敗的次數（同一個 IP 的限制在 worker/src/index.ts） */
@Injectable()
export class SignInLimitService {
  constructor(
    @InjectRepository(SignInFailure)
    private readonly failures: Repository<SignInFailure>,
  ) {}

  /** 失敗太多次就丟 429。沒註冊的 email 也一樣，才不會透露哪些有註冊 */
  async check(email: string): Promise<void> {
    const count = await this.failures.count({
      where: { email, createdAt: MoreThan(this.windowStart()) },
    });
    if (count >= MAX_SIGN_IN_FAILURES) {
      throw new HttpException('Too many failed sign-ins, try again later', 429);
    }
  }

  /** 記一次失敗，順便刪掉過期的紀錄 */
  async recordFailure(email: string): Promise<void> {
    await this.failures.delete({
      createdAt: LessThanOrEqual(this.windowStart()),
    });
    await this.failures.insert({ email });
  }

  /** 登入成功後重新算 */
  async clear(email: string): Promise<void> {
    await this.failures.delete({ email });
  }

  private windowStart(): Date {
    return new Date(Date.now() - SIGN_IN_WINDOW_MS);
  }
}
