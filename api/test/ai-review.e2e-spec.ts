import { AiModelError, AiService } from '@nestjs/ai';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { APICallError } from 'ai';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { EntityManager, Repository } from 'typeorm';

import { Word, WordLanguage } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';
import { fakeVector } from './fake-embeddings.js';

// AiService 整個換掉了，新增單字時算向量也要有假的
const fakeEmbedMany = ({ values }: { values: string[] }) =>
  Promise.resolve({ embeddings: values.map(fakeVector) });

const firstReview = {
  correctedSentence: '雨が降っています。',
  naturalSentence: null,
  // AI 不照指示：沒有更自然的說法卻給了說明 → 丟掉
  naturalExplanation: '- 多的說明',
  errors: [
    {
      original: 'を',
      correction: 'が',
      explanation: '- 「降る」的主詞用が',
      errorType: 'particle',
    },
    {
      original: '降るます',
      correction: '降っています',
      explanation: '- 動詞變化錯誤',
      errorType: 'Conjugation ',
    },
    {
      original: 'x',
      correction: 'y',
      explanation: '- 清單外的類型',
      errorType: 'grammar',
    },
  ],
};

const secondReview = {
  correctedSentence: '雨が降っている。',
  naturalSentence: '雨が降ってるね。',
  naturalExplanation: '- 口語會說「降ってる」',
  errors: [
    {
      original: 'を',
      correction: 'が',
      explanation: '- 主詞用が',
      errorType: 'particle',
    },
  ],
};

describe('POST /practices/:id/ai-review (e2e)', () => {
  let app: INestApplication<App>;
  let practiceId: number;
  const generateObject = vi.fn();

  const server = () => app.getHttpServer();
  const review = () =>
    request(server()).post(`/practices/${practiceId}/ai-review`);
  const getPractices = async () =>
    (await request(server()).get(`/words/${wordId}/practices`).expect(200))
      .body as Record<string, unknown>[];
  let wordId: number;

  beforeEach(async () => {
    generateObject.mockReset().mockResolvedValue({ object: firstReview });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AiService)
      .useValue({ generateObject, embedMany: fakeEmbedMany })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    await moduleFixture
      .get<Repository<Word>>(getRepositoryToken(Word))
      .deleteAll();

    const word = await request(server())
      .post('/words')
      .send({ word: '雨', language: WordLanguage.Ja })
      .expect(201);
    wordId = word.body.id;
    const practice = await request(server())
      .post('/practices')
      .send({ wordId, sentence: '雨を降るます。' })
      .expect(201);
    practiceId = practice.body.id;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  it('saves the review and its errors; types are trimmed and lowercased, unknown ones become other', async () => {
    const res = await review().expect(200);

    expect(res.body).toMatchObject({
      status: 'reviewed',
      reviewedBy: 'ai',
      correctedSentence: '雨が降っています。',
      naturalSentence: null,
      naturalExplanation: null,
    });
    expect(res.body.reviewedAt).not.toBeNull();
    expect(
      res.body.errors.map((e: Record<string, unknown>) => [
        e.errorType,
        e.aiErrorType,
      ]),
    ).toEqual([
      ['particle', null],
      ['conjugation', null],
      ['other', 'grammar'],
    ]);
  });

  it('sends the sentence and the chosen meaning to AI', async () => {
    const word = await request(server())
      .post('/words')
      .send({
        word: 'run',
        language: WordLanguage.En,
        meanings: [{ definition: 'to manage a business' }],
      })
      .expect(201);
    const practice = await request(server())
      .post('/practices')
      .send({
        wordId: word.body.id,
        meaningId: word.body.meanings[0].id,
        sentence: 'I run every morning.',
      })
      .expect(201);

    await request(server())
      .post(`/practices/${practice.body.id}/ai-review`)
      .expect(200);

    const { prompt, instructions } = generateObject.mock.calls[0][0];
    expect(prompt).toBe('I run every morning.');
    expect(instructions).toContain('to manage a business');
    expect(instructions).toContain('句子是英文');
  });

  it('a correct sentence: no errors', async () => {
    generateObject.mockResolvedValue({
      object: { ...secondReview, errors: [] },
    });
    const res = await review().expect(200);
    expect(res.body.errors).toEqual([]);
    expect(res.body.status).toBe('reviewed');
  });

  it('reviewing again replaces the old review', async () => {
    await review().expect(200);
    generateObject.mockResolvedValue({ object: secondReview });

    const res = await review().expect(200);

    expect(res.body).toMatchObject({
      correctedSentence: '雨が降っている。',
      naturalSentence: '雨が降ってるね。',
      naturalExplanation: '- 口語會說「降ってる」',
    });
    const [practice] = await getPractices();
    expect(practice.errors).toHaveLength(1);
  });

  it('saving fails halfway: everything is rolled back', async () => {
    await review().expect(200);
    generateObject.mockResolvedValue({ object: secondReview });
    // 刪掉舊的錯誤、更新練習之後，存新的錯誤時失敗
    vi.spyOn(EntityManager.prototype, 'save').mockRejectedValueOnce(
      new Error('database is down'),
    );

    await review().expect(500);

    const [practice] = await getPractices();
    expect(practice.correctedSentence).toBe('雨が降っています。');
    expect(practice.errors).toHaveLength(3);
  });

  it('AI fails: the practice stays pending', async () => {
    generateObject.mockRejectedValue(
      new AiModelError([
        {
          model: { provider: 'google', modelId: 'test' },
          attempt: 1,
          error: new APICallError({
            message: 'quota',
            url: 'https://example.com',
            requestBodyValues: {},
            statusCode: 429,
          }),
        },
      ]),
    );

    await review().expect(429);

    const [practice] = await getPractices();
    expect(practice.status).toBe('pending');
  });

  it('sentence edited while waiting for AI: 409, the old review is not saved', async () => {
    // 等 AI 回答的時候，有人把句子改掉了
    generateObject.mockImplementation(async () => {
      await request(server())
        .patch(`/practices/${practiceId}`)
        .send({ sentence: '雨が降っています。' })
        .expect(200);
      return { object: firstReview };
    });

    await review().expect(409);

    const [practice] = await getPractices();
    expect(practice).toMatchObject({
      sentence: '雨が降っています。',
      status: 'pending',
      correctedSentence: null,
      errors: [],
    });
  });

  it('practice does not exist: 404 without asking AI', async () => {
    await request(server()).post('/practices/999999/ai-review').expect(404);
    expect(generateObject).not.toHaveBeenCalled();
  });
});
