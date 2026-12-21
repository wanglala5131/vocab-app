import type { User } from '../users/user.entity.js';

// 告訴套件我們的使用者型別：@CurrentUser()、SessionRecord.extra 會跟著用
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: User;
    sessionExtra: { user: User };
  }
}
