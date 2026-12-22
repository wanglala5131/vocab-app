import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';

import { DEMO_TTL_MS, MAX_DEMO_USERS } from '../src/demo/demo.service.js';
import { AppModule } from './../src/app.module.js';
import { withFakeEmbeddings } from './fake-embeddings.js';
import { TEST_USER_ID } from './sign-in.js';

const TEMPLATE_EMAIL = 'demo-template@example.com';

/** 回應的 Set-Cookie 裡 session 那個 cookie 的 `名字=值` */
function sessionCookie(res: request.Response): string {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = cookies.find((c) => /^(__Host-)?sid=/.test(c));
  expect(cookie).toBeDefined();
  return cookie!.split(';')[0];
}

describe('demo users (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  const server = () => request(app.getHttpServer());

  beforeEach(async () => {
    const moduleFixture: TestingModule = await withFakeEmbeddings(
      Test.createTestingModule({ imports: [AppModule] }),
    ).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = moduleFixture.get(DataSource);

    process.env.DEMO_TEMPLATE_EMAIL = TEMPLATE_EMAIL;
    await dataSource.query('DELETE FROM sessions');
    await dataSource.query('DELETE FROM demo_ai_usages');
    await dataSource.query('DELETE FROM users WHERE id <> $1', [TEST_USER_ID]);
    await dataSource.query(
      "INSERT INTO users (email, password_hash) VALUES ($1, 'x')",
      [TEMPLATE_EMAIL],
    );
  });

  afterEach(async () => {
    process.env.DEMO_TEMPLATE_EMAIL = TEMPLATE_EMAIL;
    await app.close();
  });

  /** 直接在資料庫建一個 demo user，回傳 id */
  async function insertDemoUser(expiresAt: Date): Promise<number> {
    const [row] = await dataSource.query<{ id: number }[]>(
      `INSERT INTO users (email, demo_expires_at)
       VALUES ('demo-' || gen_random_uuid() || '@demo.invalid', $1)
       RETURNING id`,
      [expiresAt],
    );
    return row.id;
  }

  const minutesFromNow = (minutes: number) =>
    new Date(Date.now() + minutes * 60_000);

  async function countUsers(): Promise<number> {
    const [row] = await dataSource.query<{ count: string }[]>(
      'SELECT COUNT(*) FROM users',
    );
    return Number(row.count);
  }

  describe('create a demo user (5a)', () => {
    it('201: returns a demo user expiring in 2 hours, and signs it in', async () => {
      const before = Date.now();
      const res = await server().post('/auth/demo').expect(201);

      expect(res.body.email).toMatch(/^demo-.+@demo\.invalid$/);
      expect(res.body).not.toHaveProperty('passwordHash');
      const expiresAt = new Date(res.body.demoExpiresAt).getTime();
      expect(expiresAt).toBeGreaterThanOrEqual(before + DEMO_TTL_MS - 1000);
      expect(expiresAt).toBeLessThanOrEqual(Date.now() + DEMO_TTL_MS + 1000);

      const me = await server()
        .get('/auth/me')
        .set('Cookie', sessionCookie(res))
        .expect(200);
      expect(me.body.id).toBe(res.body.id);

      const [row] = await dataSource.query<{ password_hash: string | null }[]>(
        'SELECT password_hash FROM users WHERE id = $1',
        [res.body.id],
      );
      expect(row.password_hash).toBeNull();
    });

    it('each click creates a separate user', async () => {
      const a = await server().post('/auth/demo').expect(201);
      const b = await server().post('/auth/demo').expect(201);
      expect(a.body.id).not.toBe(b.body.id);
      expect(a.body.email).not.toBe(b.body.email);
    });

    it('403 when DEMO_TEMPLATE_EMAIL is not set, and creates nothing', async () => {
      delete process.env.DEMO_TEMPLATE_EMAIL;
      const before = await countUsers();
      const res = await server().post('/auth/demo').expect(403);
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(await countUsers()).toBe(before);
    });

    it('403 when the template account does not exist', async () => {
      process.env.DEMO_TEMPLATE_EMAIL = 'nobody@example.com';
      await server().post('/auth/demo').expect(403);
    });

    it('deletes expired demo users with their data, keeps their AI usage rows', async () => {
      const expired = await insertDemoUser(minutesFromNow(-1));
      const live = await insertDemoUser(minutesFromNow(60));
      await dataSource.query(
        "INSERT INTO words (word, language, user_id) VALUES ('old', 'en', $1)",
        [expired],
      );
      await dataSource.query(
        "INSERT INTO demo_ai_usages (user_id, kind) VALUES ($1, 'fill')",
        [expired],
      );

      await server().post('/auth/demo').expect(201);

      const ids = (
        await dataSource.query<{ id: number }[]>('SELECT id FROM users')
      ).map((r) => r.id);
      expect(ids).not.toContain(expired);
      expect(ids).toContain(live);
      expect(ids).toContain(TEST_USER_ID);
      expect(
        await dataSource.query('SELECT id FROM words WHERE user_id = $1', [
          expired,
        ]),
      ).toEqual([]);
      expect(
        await dataSource.query('SELECT user_id, kind FROM demo_ai_usages'),
      ).toEqual([{ user_id: null, kind: 'fill' }]);
    });

    it(`429 when ${MAX_DEMO_USERS} demo users are live; rolls back the cleanup too`, async () => {
      for (let i = 0; i < MAX_DEMO_USERS; i++) {
        await insertDemoUser(minutesFromNow(60));
      }
      const expired = await insertDemoUser(minutesFromNow(-1));
      const before = await countUsers();

      const res = await server().post('/auth/demo').expect(429);

      expect(res.headers['set-cookie']).toBeUndefined();
      expect(await countUsers()).toBe(before);
      const [row] = await dataSource.query<{ id: number }[]>(
        'SELECT id FROM users WHERE id = $1',
        [expired],
      );
      expect(row?.id).toBe(expired);
    });

    it('expired demo users do not count toward the limit', async () => {
      for (let i = 0; i < MAX_DEMO_USERS - 1; i++) {
        await insertDemoUser(minutesFromNow(60));
      }
      for (let i = 0; i < 5; i++) {
        await insertDemoUser(minutesFromNow(-1));
      }
      await server().post('/auth/demo').expect(201);
    });
  });
});
