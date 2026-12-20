import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { Repository } from 'typeorm';

import { PracticeError } from '../src/practices/entities/practice.entity.js';
import { Word, WordLanguage } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';
import { withFakeEmbeddings } from './fake-embeddings.js';

describe('practices (e2e)', () => {
  let app: INestApplication<App>;
  let errorRepository: Repository<PracticeError>;
  let wordId: number;
  let meaningId: number;

  const server = () => app.getHttpServer();
  const createPractice = (body: object) =>
    request(server()).post('/practices').send(body);
  const createWord = async (word: string) => {
    const res = await request(server())
      .post('/words')
      .send({
        word,
        language: WordLanguage.Ja,
        meanings: [{ definition: `${word} の意味` }],
      })
      .expect(201);
    return res.body as { id: number; meanings: { id: number }[] };
  };

  beforeEach(async () => {
    const moduleFixture: TestingModule = await withFakeEmbeddings(
      Test.createTestingModule({ imports: [AppModule] }),
    ).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    // 刪單字會連帶刪掉練習和錯誤
    await moduleFixture
      .get<Repository<Word>>(getRepositoryToken(Word))
      .deleteAll();
    errorRepository = moduleFixture.get(getRepositoryToken(PracticeError));

    const word = await createWord('雨');
    wordId = word.id;
    meaningId = word.meanings[0].id;
  });

  afterEach(async () => {
    await app.close();
  });

  describe('POST /practices', () => {
    it('saves the sentence as pending', async () => {
      const res = await createPractice({
        wordId,
        meaningId,
        sentence: '雨が降る。',
      }).expect(201);

      expect(res.body).toMatchObject({
        sentence: '雨が降る。',
        status: 'pending',
        reviewedBy: null,
        correctedSentence: null,
        meaning: { id: meaningId },
        errors: [],
      });
    });

    it('without a meaning: meaning is null', async () => {
      const res = await createPractice({ wordId, sentence: '雨だ。' }).expect(
        201,
      );
      expect(res.body.meaning).toBeNull();
    });

    it('word does not exist: 404', async () => {
      await createPractice({ wordId: 999999, sentence: 'x' }).expect(404);
    });

    it('meaning of another word: 404 and nothing is saved', async () => {
      const other = await createWord('雪');
      await createPractice({
        wordId,
        meaningId: other.meanings[0].id,
        sentence: 'x',
      }).expect(404);

      const list = await request(server())
        .get(`/words/${wordId}/practices`)
        .expect(200);
      expect(list.body).toEqual([]);
    });

    it.each([
      ['empty sentence', { sentence: '' }],
      ['meaningId is not a number', { sentence: 'x', meaningId: 'a' }],
      ['unknown field', { sentence: 'x', status: 'reviewed' }],
    ])('%s: 400', async (_name, body) => {
      await createPractice({ wordId, ...body }).expect(400);
    });
  });

  describe('GET /words/:wordId/practices', () => {
    it('newest first, each with its errors in order', async () => {
      const first = await createPractice({ wordId, sentence: '一' }).expect(
        201,
      );
      const second = await createPractice({ wordId, sentence: '二' }).expect(
        201,
      );
      await errorRepository.save(
        ['a', 'b'].map((original) => ({
          practice: { id: first.body.id as number },
          original,
          correction: 'x',
          explanation: '・x',
          errorType: 'particle' as const,
        })),
      );

      const res = await request(server())
        .get(`/words/${wordId}/practices`)
        .expect(200);

      expect(res.body.map((p: { id: number }) => p.id)).toEqual([
        second.body.id,
        first.body.id,
      ]);
      expect(
        res.body[1].errors.map((e: { original: string }) => e.original),
      ).toEqual(['a', 'b']);
      expect(res.body[0].errors).toEqual([]);
    });

    it('only lists practices of that word', async () => {
      const other = await createWord('雪');
      await createPractice({ wordId: other.id, sentence: '雪だ。' }).expect(
        201,
      );

      const res = await request(server())
        .get(`/words/${wordId}/practices`)
        .expect(200);
      expect(res.body).toEqual([]);
    });

    it('word does not exist: 404', async () => {
      await request(server()).get('/words/999999/practices').expect(404);
    });

    it('deleting the word deletes its practices and errors', async () => {
      const practice = await createPractice({ wordId, sentence: 'x' }).expect(
        201,
      );
      await errorRepository.save({
        practice: { id: practice.body.id as number },
        original: 'a',
        correction: 'b',
        explanation: '・c',
        errorType: 'particle',
      });

      await request(server()).delete(`/words/${wordId}`).expect(204);
      await expect(errorRepository.count()).resolves.toBe(0);
    });
  });
});
