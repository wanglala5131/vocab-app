import { randomUUID } from 'node:crypto';

import { PasswordHasher, type SessionRecord } from '@nestjs/authentication';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource, Not, Repository } from 'typeorm';

import { PgSessionStore } from '../src/auth/pg-session.store.js';
import { User } from '../src/users/user.entity.js';
import { AppModule } from './../src/app.module.js';
import { withFakeEmbeddings } from './fake-embeddings.js';
import { TEST_USER_ID } from './sign-in.js';

const T0 = new Date('2026-12-01T00:00:00.000Z');
const at = (ms: number) => new Date(T0.getTime() + ms);

function sessionRecord(
  userId: number,
  overrides: Partial<SessionRecord> = {},
): SessionRecord {
  return {
    id: randomUUID(),
    userId: String(userId),
    createdAt: at(0),
    lastActiveAt: at(0),
    expiresAt: at(3_600_000),
    ...overrides,
  };
}

/** 回應的 Set-Cookie 裡 session 那個 cookie 的 `名字=值` */
function sessionCookie(res: request.Response): string {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = cookies.find((c) => /^(__Host-)?sid=/.test(c));
  expect(cookie).toBeDefined();
  return cookie!.split(';')[0];
}

describe('auth (e2e)', () => {
  let app: INestApplication<App>;
  let userRepository: Repository<User>;
  let dataSource: DataSource;
  let passwordHasher: PasswordHasher;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await withFakeEmbeddings(
      Test.createTestingModule({ imports: [AppModule] }),
    )
      // 預設的雜湊每次約 0.3 秒，測試用便宜一點的設定
      .overrideProvider(PasswordHasher)
      .useValue(new PasswordHasher({ logN: 10 }))
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    userRepository = moduleFixture.get(getRepositoryToken(User));
    dataSource = moduleFixture.get(DataSource);
    passwordHasher = moduleFixture.get(PasswordHasher);
    await dataSource.query('DELETE FROM sessions');
    await dataSource.query('DELETE FROM sign_in_failures');
    // user 5 是現有的測試使用者（單字都屬於它），其他的每次清掉
    await userRepository.delete({ id: Not(TEST_USER_ID) });
  });

  afterEach(async () => {
    process.env.ALLOW_SIGN_UP = 'true';
    await app.close();
  });

  async function createUser(email: string, password = 'correct horse') {
    const passwordHash = await passwordHasher.hash(password);
    const [row] = await dataSource.query<{ id: number }[]>(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
      [email, passwordHash],
    );
    return row.id;
  }

  describe('PgSessionStore (2a)', () => {
    let store: PgSessionStore;
    let otherUserId: number;

    beforeEach(async () => {
      store = app.get(PgSessionStore);
      otherUserId = await createUser('other@example.com');
    });

    it('createSession + getSession: returns every field, with the user joined in extra', async () => {
      const record = sessionRecord(TEST_USER_ID);
      await store.createSession(record);

      const found = await store.getSession(record.id);
      expect(found).toMatchObject({
        id: record.id,
        userId: String(TEST_USER_ID),
        createdAt: record.createdAt,
        lastActiveAt: record.lastActiveAt,
        expiresAt: record.expiresAt,
      });
      expect(found?.extra?.user).toMatchObject({ id: TEST_USER_ID });
      // entity 的屬性一定存在，要檢查的是值沒有被查出來
      expect(found?.extra?.user.passwordHash).toBeUndefined();
    });

    it('getSession of an unknown id returns undefined, not null', async () => {
      expect(await store.getSession(randomUUID())).toBeUndefined();
    });

    it('touchSession moves lastActiveAt forward only', async () => {
      const record = sessionRecord(TEST_USER_ID);
      await store.createSession(record);

      await store.touchSession(record.id, at(5_000));
      expect((await store.getSession(record.id))?.lastActiveAt).toEqual(
        at(5_000),
      );

      await store.touchSession(record.id, at(1_000));
      expect((await store.getSession(record.id))?.lastActiveAt).toEqual(
        at(5_000),
      );
    });

    it('touchSession never brings a deleted session back, and ignores unknown ids', async () => {
      const record = sessionRecord(TEST_USER_ID);
      await store.createSession(record);
      await store.deleteSession(record.id);

      await store.touchSession(record.id, at(10_000));
      expect(await store.getSession(record.id)).toBeUndefined();
      await expect(
        store.touchSession(randomUUID(), at(10_000)),
      ).resolves.toBeUndefined();
    });

    it('deleteSession returns true when it deleted, false when already gone', async () => {
      const record = sessionRecord(TEST_USER_ID);
      await store.createSession(record);

      expect(await store.deleteSession(record.id)).toBe(true);
      expect(await store.getSession(record.id)).toBeUndefined();
      expect(await store.deleteSession(record.id)).toBe(false);
      expect(await store.deleteSession(randomUUID())).toBe(false);
    });

    it('of concurrent deletes of one session, exactly one returns true', async () => {
      const record = sessionRecord(TEST_USER_ID);
      await store.createSession(record);

      const results = await Promise.all(
        Array.from({ length: 5 }, () => store.deleteSession(record.id)),
      );
      expect(results.filter((deleted) => deleted)).toHaveLength(1);
    });

    it("listUserSessions returns only that user's sessions", async () => {
      const mine = [sessionRecord(TEST_USER_ID), sessionRecord(TEST_USER_ID)];
      for (const record of [...mine, sessionRecord(otherUserId)]) {
        await store.createSession(record);
      }

      const listed = await store.listUserSessions(String(TEST_USER_ID));
      expect(listed.map((s) => s.id).sort()).toEqual(
        mine.map((s) => s.id).sort(),
      );
      expect(listed[0].userId).toBe(String(TEST_USER_ID));
      expect(await store.listUserSessions('999999')).toEqual([]);
    });

    it("deleteUserSessions deletes that user's sessions and leaves others alone", async () => {
      const mine = sessionRecord(TEST_USER_ID);
      const other = sessionRecord(otherUserId);
      await store.createSession(mine);
      await store.createSession(other);

      await store.deleteUserSessions(String(TEST_USER_ID));
      expect(await store.listUserSessions(String(TEST_USER_ID))).toEqual([]);
      expect(await store.getSession(other.id)).toBeDefined();
    });

    it('createSession clears sessions past their absolute expiry, keeps idle ones', async () => {
      const idle = sessionRecord(TEST_USER_ID, {
        expiresAt: at(3_600_000),
      });
      const expired = sessionRecord(TEST_USER_ID, { expiresAt: at(1_000) });
      await store.createSession(idle);
      await store.createSession(expired);

      // 新的 session 建立的時間在 expired 過期之後
      await store.createSession(
        sessionRecord(TEST_USER_ID, {
          createdAt: at(2_000),
          lastActiveAt: at(2_000),
        }),
      );
      expect(await store.getSession(expired.id)).toBeUndefined();
      expect(await store.getSession(idle.id)).toBeDefined();
    });

    it("deleting a user deletes the user's sessions (ON DELETE CASCADE)", async () => {
      const record = sessionRecord(otherUserId);
      await store.createSession(record);

      await userRepository.delete({ id: otherUserId });
      expect(await store.getSession(record.id)).toBeUndefined();
    });
  });

  describe('register, sign in, sign out (2b)', () => {
    const server = () => request(app.getHttpServer());

    it('register: 201, email trimmed and lowercased, signed in right away', async () => {
      const res = await server()
        .post('/auth/register')
        .send({ email: '  New@Example.COM ', password: 'correct horse' })
        .expect(201);

      expect(res.body).toMatchObject({ email: 'new@example.com' });
      expect(res.body).not.toHaveProperty('passwordHash');

      const me = await server()
        .get('/auth/me')
        .set('Cookie', sessionCookie(res))
        .expect(200);
      expect(me.body).toMatchObject({
        id: res.body.id,
        email: 'new@example.com',
      });
    });

    it('register: the password is stored as a hash, not as typed', async () => {
      await server()
        .post('/auth/register')
        .send({ email: 'new@example.com', password: 'correct horse' })
        .expect(201);

      const [row] = await dataSource.query<{ password_hash: string }[]>(
        'SELECT password_hash FROM users WHERE email = $1',
        ['new@example.com'],
      );
      expect(row.password_hash).not.toContain('correct horse');
      expect(
        await passwordHasher.verify('correct horse', row.password_hash),
      ).toBe(true);
    });

    it('register: an email already used (other case) returns 409', async () => {
      await createUser('taken@example.com');
      await server()
        .post('/auth/register')
        .send({ email: 'Taken@Example.com', password: 'correct horse' })
        .expect(409);
    });

    it('register: a password shorter than 8 or longer than 128 returns 400', async () => {
      await server()
        .post('/auth/register')
        .send({ email: 'new@example.com', password: '1234567' })
        .expect(400);
      await server()
        .post('/auth/register')
        .send({ email: 'new@example.com', password: 'a'.repeat(129) })
        .expect(400);
      await server()
        .post('/auth/register')
        .send({ email: 'not-an-email', password: 'correct horse' })
        .expect(400);
    });

    it('register: returns 403 when ALLOW_SIGN_UP is not true, and creates nothing', async () => {
      process.env.ALLOW_SIGN_UP = 'false';
      await server()
        .post('/auth/register')
        .send({ email: 'new@example.com', password: 'correct horse' })
        .expect(403);

      expect(await userRepository.countBy({ email: 'new@example.com' })).toBe(
        0,
      );
    });

    it('sign in: 200, sets an HttpOnly session cookie, returns the user without the hash', async () => {
      const id = await createUser('me@example.com');
      const res = await server()
        .post('/auth/sign-in')
        .send({ email: ' ME@example.com', password: 'correct horse' })
        .expect(200);

      expect(res.body).toMatchObject({ id, email: 'me@example.com' });
      expect(res.body).not.toHaveProperty('passwordHash');
      const setCookie = ([] as string[]).concat(res.headers['set-cookie']);
      expect(setCookie.join(';')).toMatch(/HttpOnly/i);

      const me = await server()
        .get('/auth/me')
        .set('Cookie', sessionCookie(res))
        .expect(200);
      expect(me.body).toMatchObject({ id });
    });

    it('sign in: the session is stored in the sessions table, without the cookie value', async () => {
      const id = await createUser('me@example.com');
      const res = await server()
        .post('/auth/sign-in')
        .send({ email: 'me@example.com', password: 'correct horse' })
        .expect(200);

      const rows = await dataSource.query<{ id: string }[]>(
        'SELECT id FROM sessions WHERE user_id = $1',
        [id],
      );
      expect(rows).toHaveLength(1);
      const token = sessionCookie(res).split('=')[1];
      expect(rows[0].id).not.toBe(token);
    });

    it('sign in: a wrong password and an unknown email get the same 401', async () => {
      await createUser('me@example.com');
      const wrongPassword = await server()
        .post('/auth/sign-in')
        .send({ email: 'me@example.com', password: 'wrong password' })
        .expect(401);
      const unknownEmail = await server()
        .post('/auth/sign-in')
        .send({ email: 'nobody@example.com', password: 'correct horse' })
        .expect(401);

      expect(unknownEmail.body).toEqual(wrongPassword.body);
      expect(wrongPassword.headers['set-cookie']).toBeUndefined();
    });

    it('me: 401 without a session cookie or with an unknown one', async () => {
      await server().get('/auth/me').expect(401);
      await server().get('/auth/me').set('Cookie', 'sid=nope').expect(401);
    });

    it('sign out: 204, the cookie stops working and the session row is gone', async () => {
      const id = await createUser('me@example.com');
      const signIn = await server()
        .post('/auth/sign-in')
        .send({ email: 'me@example.com', password: 'correct horse' })
        .expect(200);
      const cookie = sessionCookie(signIn);

      await server().post('/auth/sign-out').set('Cookie', cookie).expect(204);
      await server().get('/auth/me').set('Cookie', cookie).expect(401);
      expect(
        await dataSource.query('SELECT id FROM sessions WHERE user_id = $1', [
          id,
        ]),
      ).toEqual([]);
    });

    it('sign out: 401 without a session cookie', async () => {
      await server().post('/auth/sign-out').expect(401);
    });
  });

  describe('sign-in failure limit', () => {
    const EMAIL = 'limit@example.com';
    const PASSWORD = 'correct horse';

    const signIn = (email: string, password: string) =>
      request(app.getHttpServer())
        .post('/auth/sign-in')
        .send({ email, password });

    const addFailures = (email: string, count: number, minutesAgo = 1) =>
      dataSource.query(
        `INSERT INTO sign_in_failures (email, created_at)
         SELECT $1, now() - make_interval(mins => $3)
         FROM generate_series(1, $2)`,
        [email, count, minutesAgo],
      );

    const countFailures = async (email: string) =>
      (
        await dataSource.query<{ email: string }[]>(
          'SELECT email FROM sign_in_failures WHERE email = $1',
          [email],
        )
      ).length;

    beforeEach(async () => {
      await createUser(EMAIL, PASSWORD);
    });

    it('the 10th wrong password still gets 401, then even the right one gets 429', async () => {
      await addFailures(EMAIL, 9);
      await signIn(EMAIL, 'wrong password').expect(401);
      const res = await signIn(EMAIL, PASSWORD).expect(429);
      expect(res.headers['set-cookie']).toBeUndefined();
      // 被擋的嘗試不再記，時間到了就能再登入
      expect(await countFailures(EMAIL)).toBe(10);
    });

    it('an unknown email is limited the same way', async () => {
      await addFailures('nobody@example.com', 9);
      await signIn('nobody@example.com', PASSWORD).expect(401);
      await signIn('nobody@example.com', PASSWORD).expect(429);
    });

    it('typing the email in another case counts as the same email', async () => {
      await addFailures(EMAIL, 10);
      await signIn(' LIMIT@Example.com ', PASSWORD).expect(429);
    });

    it('other emails are not affected', async () => {
      await addFailures('other@example.com', 10);
      await signIn(EMAIL, PASSWORD).expect(200);
    });

    it('failures older than 15 minutes do not count, and are deleted on the next failure', async () => {
      await addFailures(EMAIL, 10, 16);
      await signIn(EMAIL, 'wrong password').expect(401);
      expect(await countFailures(EMAIL)).toBe(1);
    });

    it('signing in clears the failures of that email only', async () => {
      await addFailures(EMAIL, 9);
      await addFailures('other@example.com', 3);
      await signIn(EMAIL, PASSWORD).expect(200);
      expect(await countFailures(EMAIL)).toBe(0);
      expect(await countFailures('other@example.com')).toBe(3);
    });
  });

  describe('demo users (5)', () => {
    const server = () => request(app.getHttpServer());

    /** 先用密碼登入拿 cookie，再把 demo_expires_at 改成指定的時間 */
    async function signInAsDemo(expiresAt: Date) {
      const id = await createUser('demo@example.com');
      const res = await server()
        .post('/auth/sign-in')
        .send({ email: 'demo@example.com', password: 'correct horse' })
        .expect(200);
      await dataSource.query(
        'UPDATE users SET demo_expires_at = $1 WHERE id = $2',
        [expiresAt, id],
      );
      return sessionCookie(res);
    }

    it('a regular user has demoExpiresAt null', async () => {
      await createUser('me@example.com');
      const res = await server()
        .post('/auth/sign-in')
        .send({ email: 'me@example.com', password: 'correct horse' })
        .expect(200);
      const me = await server()
        .get('/auth/me')
        .set('Cookie', sessionCookie(res))
        .expect(200);
      expect(me.body.demoExpiresAt).toBeNull();
    });

    it('a demo user before its expiry is signed in and sees demoExpiresAt', async () => {
      const expiresAt = new Date(Date.now() + 3_600_000);
      const cookie = await signInAsDemo(expiresAt);
      const me = await server()
        .get('/auth/me')
        .set('Cookie', cookie)
        .expect(200);
      expect(me.body.demoExpiresAt).toBe(expiresAt.toISOString());
    });

    it('a demo user past its expiry gets 401 everywhere, even with a live session', async () => {
      const cookie = await signInAsDemo(new Date(Date.now() - 1000));
      await server().get('/auth/me').set('Cookie', cookie).expect(401);
      await server().get('/words').set('Cookie', cookie).expect(401);
    });

    it('a demo user (no password) cannot sign in with a password', async () => {
      await dataSource.query(
        "INSERT INTO users (email, demo_expires_at) VALUES ('demo-x@demo.invalid', now() + interval '1 hour')",
      );
      for (const password of ['', 'anything at all']) {
        const res = await server()
          .post('/auth/sign-in')
          .send({ email: 'demo-x@demo.invalid', password });
        expect([400, 401]).toContain(res.status);
        expect(res.headers['set-cookie']).toBeUndefined();
      }
    });
  });
});
