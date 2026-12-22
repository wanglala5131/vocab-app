import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';

import type { User } from '../users/user.entity.js';

/** 每個請求用 cookie 裡的 session 找出是誰；回 null 代表沒登入 */
@Injectable()
export class SessionAuth extends SessionCookieProvider<User> {
  constructor(registry: AuthenticationRegistry) {
    super();
    registry.registerProvider(this);
  }

  validate(session: SessionRecord): User | null {
    const user = session.extra?.user;
    if (user?.demoExpiresAt && user?.demoExpiresAt < new Date()) {
      return null;
    }

    return user ?? null;
  }
}
