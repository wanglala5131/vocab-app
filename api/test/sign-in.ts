import { PasswordHasher } from '@nestjs/authentication';
import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { Repository } from 'typeorm';

import { User } from '../src/users/user.entity.js';

/** 測試資料庫現有的使用者，測試資料都屬於它 */
export const TEST_USER_ID = 5;

export type SignedInAgent = ReturnType<typeof request.agent>;

const TEST_PASSWORD = 'test password';
// 便宜的雜湊設定只算一次；verify 會照雜湊裡記的設定驗，登入也快
let testHash: Promise<string> | undefined;

/** 把這個使用者的密碼設成測試密碼再登入，回傳會自動帶 session cookie 的 agent */
export async function signInAs(
  app: INestApplication<App>,
  userId: number,
): Promise<SignedInAgent> {
  testHash ??= new PasswordHasher({ logN: 10 }).hash(TEST_PASSWORD);
  const users = app.get<Repository<User>>(getRepositoryToken(User));
  await users.update(userId, { passwordHash: await testHash });
  const { email } = await users.findOneByOrFail({ id: userId });

  const agent = request.agent(app.getHttpServer());
  await agent
    .post('/auth/sign-in')
    .send({ email, password: TEST_PASSWORD })
    .expect(200);
  return agent;
}
