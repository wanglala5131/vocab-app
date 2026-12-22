import { PasswordHasher } from '@nestjs/authentication';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';

import {
  DEMO_TTL_MS,
  DemoService,
  MAX_DEMO_USERS,
} from '../src/demo/demo.service.js';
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

  describe('copy the template (5b)', () => {
    /** 一個 768 維的向量字串，每一格都是 value */
    const vector = (value: number) => `[${Array(768).fill(value).join(',')}]`;

    async function templateId(): Promise<number> {
      const [row] = await dataSource.query<{ id: number }[]>(
        'SELECT id FROM users WHERE email = $1',
        [TEMPLATE_EMAIL],
      );
      return row.id;
    }

    /** 範本帳號的資料：2 個單字、3 個意思（1 個沒有向量）、例句、連結、2 個練習（1 個沒指定意思）、批改錯誤 */
    async function seedTemplate(): Promise<void> {
      const userId = await templateId();
      const q = async (sql: string, params: unknown[]) =>
        (await dataSource.query<{ id: number }[]>(sql, params))[0]?.id;

      const wither = await q(
        `INSERT INTO words (word, language, type, phonetic, notes, user_id, created_at)
         VALUES ('wither', 'en', 'word', '/ˈwɪðər/', 'plants, hopes', $1, '2026-11-01T00:00:00Z') RETURNING id`,
        [userId],
      );
      const kasa = await q(
        `INSERT INTO words (word, language, reading, pitch_accent, jlpt_level, user_id)
         VALUES ('傘', 'ja', 'かさ', '1', 'N4', $1) RETURNING id`,
        [userId],
      );
      const dry = await q(
        `INSERT INTO meanings (word_id, part_of_speech, definition, translation, collocations, is_pinned, embedding)
         VALUES ($1, 'verb', 'to become dry and shrivelled', '枯萎', 'plants wither', true, $2) RETURNING id`,
        [wither, vector(0.25)],
      );
      const fade = await q(
        `INSERT INTO meanings (word_id, part_of_speech, definition, translation, embedding)
         VALUES ($1, 'verb', 'to fade or decline', '衰退', $2) RETURNING id`,
        [wither, vector(-0.5)],
      );
      const umbrella = await q(
        `INSERT INTO meanings (word_id, part_of_speech, definition, translation)
         VALUES ($1, 'noun', 'umbrella', '雨傘') RETURNING id`,
        [kasa],
      );
      await q(
        `INSERT INTO examples (meaning_id, sentence, notes) VALUES
           ($1, 'The flowers withered in the heat.', 'past tense'),
           ($2, 'Their hopes withered.', NULL),
           ($3, '傘を差す。', NULL)`,
        [dry, fade, umbrella],
      );
      await q(
        `INSERT INTO links (word_id, title, url)
         VALUES ($1, 'Cambridge', 'https://dictionary.cambridge.org/wither')`,
        [wither],
      );
      const reviewed = await q(
        `INSERT INTO practices (word_id, meaning_id, sentence, status, reviewed_by,
           corrected_sentence, natural_sentence, natural_explanation, reviewed_at, created_at)
         VALUES ($1, $2, 'The flower withered yesterday at heat.', 'reviewed', 'ai',
           'The flower withered yesterday in the heat.', 'The flowers wilted in the heat.',
           'wilt is more common for flowers', '2026-12-01T00:00:00Z', '2026-11-30T00:00:00Z') RETURNING id`,
        [wither, dry],
      );
      await q(
        `INSERT INTO practices (word_id, meaning_id, sentence)
         VALUES ($1, NULL, '傘を持つ。') RETURNING id`,
        [kasa],
      );
      await q(
        `INSERT INTO practice_errors (practice_id, original, correction, explanation, error_type, ai_error_type) VALUES
           ($1, 'at heat', 'in the heat', '用 in the heat', 'preposition', NULL),
           ($1, 'withered', 'wilted', NULL, 'other', 'register')`,
        [reviewed],
      );
    }

    /**
     * 某個使用者的全部資料，不含 id（建立時間照抄範本，所以單字和練習有比），用單字、意思、句子當作對應的依據。
     * 子表都用 JOIN 接回這個使用者的單字，所以指到別人的資料的列不會出現
     */
    async function snapshot(userId: number) {
      const rows = (sql: string) => dataSource.query(sql, [userId]);
      return {
        words: await rows(
          `SELECT word, language, type, phonetic, reading, pitch_accent, jlpt_level, conjugation, notes, created_at
           FROM words WHERE user_id = $1 ORDER BY word`,
        ),
        meanings: await rows(
          `SELECT w.word, m.definition, m.part_of_speech, m.translation, m.synonyms, m.antonyms,
                  m.collocations, m.is_pinned, m.embedding::text AS embedding
           FROM meanings m JOIN words w ON w.id = m.word_id
           WHERE w.user_id = $1 ORDER BY w.word, m.definition`,
        ),
        examples: await rows(
          `SELECT m.definition, e.sentence, e.notes
           FROM examples e JOIN meanings m ON m.id = e.meaning_id JOIN words w ON w.id = m.word_id
           WHERE w.user_id = $1 ORDER BY e.sentence`,
        ),
        links: await rows(
          `SELECT w.word, l.title, l.url
           FROM links l JOIN words w ON w.id = l.word_id
           WHERE w.user_id = $1 ORDER BY l.title`,
        ),
        practices: await rows(
          `SELECT w.word, m.definition, p.sentence, p.status, p.reviewed_by, p.corrected_sentence,
                  p.natural_sentence, p.natural_explanation, p.reviewed_at, p.created_at
           FROM practices p JOIN words w ON w.id = p.word_id
           LEFT JOIN meanings m ON m.id = p.meaning_id
           WHERE w.user_id = $1 ORDER BY p.sentence`,
        ),
        practiceErrors: await rows(
          `SELECT p.sentence, pe.original, pe.correction, pe.explanation, pe.error_type, pe.ai_error_type
           FROM practice_errors pe JOIN practices p ON p.id = pe.practice_id
           JOIN words w ON w.id = p.word_id
           WHERE w.user_id = $1 ORDER BY pe.original`,
        ),
      };
    }

    /** 每張表裡這個使用者的列數，直接看外鍵，不靠 JOIN 對不對 */
    async function counts(userId: number) {
      const [row] = await dataSource.query<Record<string, string>[]>(
        `SELECT
           (SELECT COUNT(*) FROM words WHERE user_id = $1) AS words,
           (SELECT COUNT(*) FROM meanings WHERE word_id IN (SELECT id FROM words WHERE user_id = $1)) AS meanings,
           (SELECT COUNT(*) FROM links WHERE word_id IN (SELECT id FROM words WHERE user_id = $1)) AS links,
           (SELECT COUNT(*) FROM practices WHERE word_id IN (SELECT id FROM words WHERE user_id = $1)) AS practices`,
        [userId],
      );
      return Object.fromEntries(
        Object.entries(row).map(([k, v]) => [k, Number(v)]),
      );
    }

    it('copies every table of the template to the demo user', async () => {
      await seedTemplate();
      const template = await snapshot(await templateId());

      const res = await server().post('/auth/demo').expect(201);

      const demo = await snapshot(res.body.id);
      expect(demo).toEqual(template);
      // 確認範本的資料有被讀到，不是兩邊都空的
      expect(demo.words).toHaveLength(2);
      expect(demo.meanings).toHaveLength(3);
      expect(demo.examples).toHaveLength(3);
      expect(demo.links).toHaveLength(1);
      expect(demo.practices).toHaveLength(2);
      expect(demo.practiceErrors).toHaveLength(2);
    });

    it('copies the embeddings, and keeps a missing one missing', async () => {
      await seedTemplate();
      const res = await server().post('/auth/demo').expect(201);

      const { meanings } = await snapshot(res.body.id);
      const byDefinition = Object.fromEntries(
        meanings.map((m: { definition: string; embedding: string | null }) => [
          m.definition,
          m.embedding,
        ]),
      );
      expect(byDefinition['to become dry and shrivelled']).toBe(vector(0.25));
      expect(byDefinition['to fade or decline']).toBe(vector(-0.5));
      expect(byDefinition['umbrella']).toBeNull();
    });

    it("the copies point to the demo user's own rows, never the template's", async () => {
      await seedTemplate();
      const res = await server().post('/auth/demo').expect(201);
      const demoId = res.body.id;

      expect(await counts(demoId)).toEqual(await counts(await templateId()));
      // 練習的意思一定是同一個單字的意思（對錯 id 會指到範本的意思）
      const [mismatch] = await dataSource.query<{ count: string }[]>(
        `SELECT COUNT(*) FROM practices p
         JOIN words w ON w.id = p.word_id
         JOIN meanings m ON m.id = p.meaning_id
         WHERE w.user_id = $1 AND m.word_id <> p.word_id`,
        [demoId],
      );
      expect(Number(mismatch.count)).toBe(0);
    });

    it('leaves the template and other users untouched', async () => {
      await seedTemplate();
      const template = await snapshot(await templateId());
      const other = await counts(TEST_USER_ID);

      await server().post('/auth/demo').expect(201);
      await server().post('/auth/demo').expect(201);

      expect(await snapshot(await templateId())).toEqual(template);
      expect(await counts(TEST_USER_ID)).toEqual(other);
    });

    it('each demo user gets its own copy', async () => {
      await seedTemplate();
      const a = await server().post('/auth/demo').expect(201);
      const b = await server().post('/auth/demo').expect(201);

      // a 刪掉自己的單字，b 的不受影響
      await dataSource.query('DELETE FROM words WHERE user_id = $1', [
        a.body.id,
      ]);
      expect((await snapshot(b.body.id)).words).toHaveLength(2);
    });

    it('the demo user sees the copied words through the API', async () => {
      await seedTemplate();
      const res = await server().post('/auth/demo').expect(201);

      const words = await server()
        .get('/words')
        .set('Cookie', sessionCookie(res))
        .expect(200);
      expect(
        words.body.items.map((w: { word: string }) => w.word).sort(),
      ).toEqual(['wither', '傘']);
    });
  });

  describe('sign out deletes a demo user', () => {
    it('204, and the demo user and its data are gone', async () => {
      await dataSource.query(
        "INSERT INTO words (word, language, user_id) VALUES ('wither', 'en', (SELECT id FROM users WHERE email = $1))",
        [TEMPLATE_EMAIL],
      );
      const res = await server().post('/auth/demo').expect(201);
      const cookie = sessionCookie(res);
      const id = res.body.id;

      await server().post('/auth/sign-out').set('Cookie', cookie).expect(204);

      expect(
        await dataSource.query('SELECT id FROM users WHERE id = $1', [id]),
      ).toEqual([]);
      expect(
        await dataSource.query('SELECT id FROM words WHERE user_id = $1', [id]),
      ).toEqual([]);
      await server().get('/auth/me').set('Cookie', cookie).expect(401);
    });

    it("keeps the demo user's AI usage rows, with user_id set to null", async () => {
      const res = await server().post('/auth/demo').expect(201);
      await dataSource.query(
        "INSERT INTO demo_ai_usages (user_id, kind) VALUES ($1, 'grade')",
        [res.body.id],
      );

      await server()
        .post('/auth/sign-out')
        .set('Cookie', sessionCookie(res))
        .expect(204);

      expect(
        await dataSource.query('SELECT user_id, kind FROM demo_ai_usages'),
      ).toEqual([{ user_id: null, kind: 'grade' }]);
    });

    it('a regular user who signs out is not deleted', async () => {
      const passwordHash = await new PasswordHasher({ logN: 10 }).hash(
        'correct horse',
      );
      const [row] = await dataSource.query<{ id: number }[]>(
        "INSERT INTO users (email, password_hash) VALUES ('me@example.com', $1) RETURNING id",
        [passwordHash],
      );
      const signIn = await server()
        .post('/auth/sign-in')
        .send({ email: 'me@example.com', password: 'correct horse' })
        .expect(200);

      await server()
        .post('/auth/sign-out')
        .set('Cookie', sessionCookie(signIn))
        .expect(204);

      expect(
        await dataSource.query('SELECT id FROM users WHERE id = $1', [row.id]),
      ).toHaveLength(1);
    });

    it('deleteDemoUser ignores a regular user even when called directly', async () => {
      const [row] = await dataSource.query<{ id: number }[]>(
        "INSERT INTO users (email, password_hash) VALUES ('me@example.com', 'x') RETURNING id",
      );

      await app.get(DemoService).deleteDemoUser(row.id);

      expect(
        await dataSource.query('SELECT id FROM users WHERE id = $1', [row.id]),
      ).toHaveLength(1);
    });
  });

  describe('status for the sign-in page', () => {
    it('no demo users: 0 of the max, no next slot, without signing in', async () => {
      const res = await server().get('/auth/demo/status').expect(200);
      expect(res.body).toEqual({
        active: 0,
        max: MAX_DEMO_USERS,
        nextSlotAt: null,
      });
    });

    it('counts live demo users only, not expired or regular ones', async () => {
      await insertDemoUser(minutesFromNow(30));
      await insertDemoUser(minutesFromNow(90));
      await insertDemoUser(minutesFromNow(-5));

      const res = await server().get('/auth/demo/status').expect(200);
      expect(res.body).toEqual({
        active: 2,
        max: MAX_DEMO_USERS,
        nextSlotAt: null,
      });
    });

    it('when full, nextSlotAt is the earliest expiry among live demo users', async () => {
      const earliest = minutesFromNow(7);
      await insertDemoUser(minutesFromNow(-5)); // 過期的比較早，但不算
      await insertDemoUser(earliest);
      for (let i = 1; i < MAX_DEMO_USERS; i++) {
        await insertDemoUser(minutesFromNow(10 + i));
      }

      const res = await server().get('/auth/demo/status').expect(200);
      expect(res.body).toEqual({
        active: MAX_DEMO_USERS,
        max: MAX_DEMO_USERS,
        nextSlotAt: earliest.toISOString(),
      });
    });

    it('does not delete expired demo users', async () => {
      const expired = await insertDemoUser(minutesFromNow(-5));

      await server().get('/auth/demo/status').expect(200);

      expect(
        await dataSource.query('SELECT id FROM users WHERE id = $1', [expired]),
      ).toHaveLength(1);
    });
  });
});
