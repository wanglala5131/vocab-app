import { AiService } from '@nestjs/ai';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';

import {
  DEMO_AI_LIMIT_PER_USER,
  DEMO_AI_LIMIT_TOTAL,
} from '../src/demo/demo.service.js';
import { AppModule } from './../src/app.module.js';
import { fakeVector } from './fake-embeddings.js';
import { signInAs, TEST_USER_ID } from './sign-in.js';

const TEMPLATE_EMAIL = 'demo-template@example.com';

const aiFillResult = {
  phonetic: '/ˈwɪðər/',
  reading: null,
  conjugation: null,
  notes: null,
  meanings: [
    {
      partOfSpeech: 'verb',
      definition: 'to become dry',
      synonyms: null,
      antonyms: null,
      collocations: null,
      examples: [{ sentence: 'Plants wither.' }],
    },
  ],
};

const aiReviewResult = {
  correctedSentence: 'Plants wither in the heat.',
  naturalSentence: null,
  naturalExplanation: null,
  errors: [],
};

describe('demo AI limits (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  const generateObject = vi.fn();

  beforeEach(async () => {
    generateObject
      .mockReset()
      .mockImplementation(({ label }: { label: string }) =>
        Promise.resolve({
          object: label === 'ai-review' ? aiReviewResult : aiFillResult,
        }),
      );
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AiService)
      .useValue({
        generateObject,
        embedMany: ({ values }: { values: string[] }) =>
          Promise.resolve({ embeddings: values.map(fakeVector) }),
      })
      .compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = moduleFixture.get(DataSource);

    process.env.DEMO_TEMPLATE_EMAIL = TEMPLATE_EMAIL;
    await dataSource.query('DELETE FROM sessions');
    await dataSource.query('DELETE FROM demo_ai_usages');
    await dataSource.query('DELETE FROM ai_fills');
    await dataSource.query('DELETE FROM users WHERE id <> $1', [TEST_USER_ID]);
    await dataSource.query(
      "INSERT INTO users (email, password_hash) VALUES ($1, 'x')",
      [TEMPLATE_EMAIL],
    );
  });

  afterEach(async () => {
    await app.close();
  });

  /** 按試用，回傳帶著 demo user cookie 的 agent 和它的 id */
  async function startDemo() {
    const agent = request.agent(app.getHttpServer());
    const res = await agent.post('/auth/demo').expect(201);
    return { agent, id: res.body.id as number };
  }

  const fill = (agent: ReturnType<typeof request.agent>) =>
    agent
      .post('/words/ai-fill')
      .send({ word: 'wither', language: 'en', type: 'word' });

  /** 幫這個 user 建一個單字和一句還沒批改的練習，回傳練習 id */
  async function createPractice(userId: number): Promise<number> {
    const [word] = await dataSource.query<{ id: number }[]>(
      "INSERT INTO words (word, language, user_id) VALUES ('wither', 'en', $1) RETURNING id",
      [userId],
    );
    const [practice] = await dataSource.query<{ id: number }[]>(
      "INSERT INTO practices (word_id, sentence) VALUES ($1, 'Plants wither at heat.') RETURNING id",
      [word.id],
    );
    return practice.id;
  }

  const review = (agent: ReturnType<typeof request.agent>, id: number) =>
    agent.post(`/practices/${id}/ai-review`);

  async function usages() {
    return dataSource.query<{ user_id: number | null; kind: string }[]>(
      'SELECT user_id, kind FROM demo_ai_usages ORDER BY id',
    );
  }

  /** 直接寫入 n 筆紀錄（user 已經刪掉的那種），時間是 hoursAgo 小時前 */
  async function insertUsages(n: number, hoursAgo: number) {
    await dataSource.query(
      `INSERT INTO demo_ai_usages (user_id, kind, created_at)
       SELECT NULL, 'fill', now() - make_interval(hours => $2)
       FROM generate_series(1, $1)`,
      [n, hoursAgo],
    );
  }

  it(`a demo user can AI fill ${DEMO_AI_LIMIT_PER_USER} times, then gets 429; cached results count too`, async () => {
    const { agent, id } = await startDemo();

    for (let i = 0; i < DEMO_AI_LIMIT_PER_USER; i++) {
      await fill(agent).expect(200);
    }
    // 同一個字，第一次問 AI，之後都是快取
    expect(generateObject).toHaveBeenCalledTimes(1);

    await fill(agent).expect(429);
    const rows = await usages();
    expect(rows).toHaveLength(DEMO_AI_LIMIT_PER_USER);
    expect(rows.every((r) => r.user_id === id && r.kind === 'fill')).toBe(true);
  });

  it(`a demo user can AI review ${DEMO_AI_LIMIT_PER_USER} times, then gets 429`, async () => {
    const { agent, id } = await startDemo();
    const practiceId = await createPractice(id);

    for (let i = 0; i < DEMO_AI_LIMIT_PER_USER; i++) {
      await review(agent, practiceId).expect(200);
    }
    await review(agent, practiceId).expect(429);

    const rows = await usages();
    expect(rows).toHaveLength(DEMO_AI_LIMIT_PER_USER);
    expect(rows.every((r) => r.kind === 'grade')).toBe(true);
  });

  it('AI fill and AI review are counted separately', async () => {
    const { agent, id } = await startDemo();
    const practiceId = await createPractice(id);

    for (let i = 0; i < DEMO_AI_LIMIT_PER_USER; i++) {
      await fill(agent).expect(200);
    }
    await review(agent, practiceId).expect(200);
  });

  it('a failed request is not counted', async () => {
    const { agent } = await startDemo();
    generateObject.mockRejectedValueOnce(new Error('Gemini is down'));

    const failed = await fill(agent);
    expect(failed.status).toBeGreaterThanOrEqual(500);
    // 別人的練習：404，也不算
    await review(agent, 999_999).expect(404);

    expect(await usages()).toEqual([]);
    for (let i = 0; i < DEMO_AI_LIMIT_PER_USER; i++) {
      await fill(agent).expect(200);
    }
  });

  it('a request rejected with 429 does not call the AI', async () => {
    const { agent } = await startDemo();
    for (let i = 0; i < DEMO_AI_LIMIT_PER_USER; i++) {
      await fill(agent).expect(200);
    }
    await dataSource.query('DELETE FROM ai_fills');
    generateObject.mockClear();

    await fill(agent).expect(429);
    expect(generateObject).not.toHaveBeenCalled();
  });

  it(`429 for every demo user once all of them used ${DEMO_AI_LIMIT_TOTAL} in 24 hours, with a different message`, async () => {
    const first = await startDemo();
    for (let i = 0; i < DEMO_AI_LIMIT_PER_USER; i++) {
      await fill(first.agent).expect(200);
    }
    const perUser = await fill(first.agent).expect(429);

    await insertUsages(DEMO_AI_LIMIT_TOTAL - DEMO_AI_LIMIT_PER_USER, 1);
    const { agent } = await startDemo();
    const total = await fill(agent).expect(429);

    expect(total.body.message).not.toBe(perUser.body.message);
  });

  it('usage older than 24 hours does not count toward the total', async () => {
    await insertUsages(DEMO_AI_LIMIT_TOTAL, 25);
    const { agent } = await startDemo();
    await fill(agent).expect(200);
  });

  it('usage of demo users that were deleted still counts toward the total', async () => {
    const first = await startDemo();
    await fill(first.agent).expect(200);
    await first.agent.post('/auth/sign-out').expect(204);

    await insertUsages(DEMO_AI_LIMIT_TOTAL - 1, 1);
    const { agent } = await startDemo();
    await fill(agent).expect(429);
  });

  it('a regular user is never limited and never recorded', async () => {
    const agent = await signInAs(app, TEST_USER_ID);
    await insertUsages(DEMO_AI_LIMIT_TOTAL, 1);

    for (let i = 0; i <= DEMO_AI_LIMIT_PER_USER; i++) {
      await fill(agent).expect(200);
    }
    expect(await usages()).toHaveLength(DEMO_AI_LIMIT_TOTAL);
  });

  describe('GET /auth/me shows the AI usage', () => {
    it('a demo user starts at 0 of each, and the count goes up after each use', async () => {
      const { agent, id } = await startDemo();
      const limit = DEMO_AI_LIMIT_PER_USER;

      const before = await agent.get('/auth/me').expect(200);
      expect(before.body.aiUsage).toEqual({
        fill: { used: 0, limit },
        grade: { used: 0, limit },
      });

      await fill(agent).expect(200);
      await fill(agent).expect(200);
      await review(agent, await createPractice(id)).expect(200);

      const after = await agent.get('/auth/me').expect(200);
      expect(after.body.aiUsage).toEqual({
        fill: { used: 2, limit },
        grade: { used: 1, limit },
      });
    });

    it('a regular user has aiUsage null', async () => {
      const agent = await signInAs(app, TEST_USER_ID);
      const me = await agent.get('/auth/me').expect(200);
      expect(me.body.aiUsage).toBeNull();
      expect(me.body.id).toBe(TEST_USER_ID);
    });
  });
});
