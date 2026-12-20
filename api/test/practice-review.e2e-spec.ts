import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { Repository } from 'typeorm';

import { Practice } from '../src/practices/entities/practice.entity.js';
import { Word, WordLanguage } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';
import { withFakeEmbeddings } from './fake-embeddings.js';

const error = (errorType: string, explanation?: string) => ({
  original: 'a',
  correction: 'b',
  explanation,
  errorType,
});

describe('practice review and error stats (e2e)', () => {
  let app: INestApplication<App>;
  let practiceRepository: Repository<Practice>;
  const server = () => app.getHttpServer();

  const createPractice = async (language: WordLanguage) => {
    const word = await request(server())
      .post('/words')
      .send({ word: `w${Math.random()}`, language })
      .expect(201);
    const practice = await request(server())
      .post('/practices')
      .send({ wordId: word.body.id, sentence: 'a sentence' })
      .expect(201);
    return practice.body.id as number;
  };
  const review = (id: number, errorTypes: string[]) =>
    request(server())
      .put(`/practices/${id}/review`)
      .send({
        correctedSentence: 'corrected',
        errors: errorTypes.map((type) => error(type, '- why')),
      });
  const stats = (query: string) =>
    request(server()).get(`/practices/error-stats?${query}`);

  beforeEach(async () => {
    const moduleFixture: TestingModule = await withFakeEmbeddings(
      Test.createTestingModule({ imports: [AppModule] }),
    ).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    practiceRepository = moduleFixture.get(getRepositoryToken(Practice));
    await moduleFixture
      .get<Repository<Word>>(getRepositoryToken(Word))
      .deleteAll();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('PUT /practices/:id/review', () => {
    it('saves a manual review; explanation and natural sentence are optional', async () => {
      const id = await createPractice(WordLanguage.En);

      const res = await request(server())
        .put(`/practices/${id}/review`)
        .send({
          correctedSentence: 'I went to school.',
          errors: [error('tense'), error('preposition', '- to, not in')],
        })
        .expect(200);

      expect(res.body).toMatchObject({
        status: 'reviewed',
        reviewedBy: 'manual',
        correctedSentence: 'I went to school.',
        naturalSentence: null,
      });
      expect(
        res.body.errors.map((e: Record<string, unknown>) => [
          e.errorType,
          e.explanation,
          e.aiErrorType,
        ]),
      ).toEqual([
        ['tense', null, null],
        ['preposition', '- to, not in', null],
      ]);
    });

    it('replaces the previous review', async () => {
      const id = await createPractice(WordLanguage.En);
      await review(id, ['tense', 'article', 'spelling']).expect(200);

      const res = await review(id, ['agreement']).expect(200);

      expect(res.body.errors).toHaveLength(1);
      expect(res.body.errors[0].errorType).toBe('agreement');
    });

    it('natural sentence with its explanation', async () => {
      const id = await createPractice(WordLanguage.En);
      const res = await request(server())
        .put(`/practices/${id}/review`)
        .send({
          correctedSentence: 'x',
          naturalSentence: 'y',
          naturalExplanation: '- why',
          errors: [],
        })
        .expect(200);
      expect(res.body).toMatchObject({
        naturalSentence: 'y',
        naturalExplanation: '- why',
      });
    });

    it.each([WordLanguage.En, WordLanguage.Ja])(
      'collocation is allowed in %s',
      async (language) => {
        const id = await createPractice(language);
        const res = await review(id, ['collocation']).expect(200);
        expect(res.body.errors[0].errorType).toBe('collocation');
      },
    );

    it('error type of another language: 409, nothing saved', async () => {
      const id = await createPractice(WordLanguage.En);

      await review(id, ['tense', 'particle']).expect(409);

      const practice = await practiceRepository.findOneBy({ id });
      expect(practice?.status).toBe('pending');
    });

    it.each([
      [
        'unknown error type',
        { correctedSentence: 'x', errors: [error('grammar')] },
      ],
      [
        'empty explanation',
        { correctedSentence: 'x', errors: [error('tense', '')] },
      ],
      ['missing corrected sentence', { errors: [] }],
      ['errors is not an array', { correctedSentence: 'x', errors: 'tense' }],
      [
        'explanation without a natural sentence',
        { correctedSentence: 'x', naturalExplanation: '- why', errors: [] },
      ],
      [
        'empty natural sentence',
        { correctedSentence: 'x', naturalSentence: '', errors: [] },
      ],
    ])('%s: 400', async (_, body) => {
      const id = await createPractice(WordLanguage.En);
      await request(server())
        .put(`/practices/${id}/review`)
        .send(body)
        .expect(400);
    });

    it('practice does not exist: 404', async () => {
      await review(999999, []).expect(404);
    });
  });

  describe('PATCH /practices/:id', () => {
    const update = (id: number, body: object) =>
      request(server()).patch(`/practices/${id}`).send(body);

    it('new sentence: clears the review and goes back to pending', async () => {
      const id = await createPractice(WordLanguage.En);
      await request(server())
        .put(`/practices/${id}/review`)
        .send({
          correctedSentence: 'x',
          naturalSentence: 'y',
          naturalExplanation: '- why',
          errors: [error('tense', '- why')],
        })
        .expect(200);

      const res = await update(id, { sentence: 'a new sentence' }).expect(200);

      expect(res.body).toMatchObject({
        id,
        sentence: 'a new sentence',
        status: 'pending',
        reviewedBy: null,
        correctedSentence: null,
        naturalSentence: null,
        naturalExplanation: null,
        reviewedAt: null,
        errors: [],
      });
      expect((await stats('language=en').expect(200)).body).toEqual([]);
    });

    it('same sentence: keeps the review', async () => {
      const id = await createPractice(WordLanguage.En);
      await review(id, ['tense']).expect(200);

      const res = await update(id, { sentence: 'a sentence' }).expect(200);

      expect(res.body.status).toBe('reviewed');
      expect(res.body.errors).toHaveLength(1);
    });

    it.each([
      ['empty sentence', { sentence: '' }],
      ['missing sentence', {}],
      ['sentence is not a string', { sentence: 1 }],
      ['changing the word', { sentence: 'x', wordId: 1 }],
    ])('%s: 400, nothing changed', async (_, body) => {
      const id = await createPractice(WordLanguage.En);
      await update(id, body).expect(400);

      const practice = await practiceRepository.findOneBy({ id });
      expect(practice?.sentence).toBe('a sentence');
    });

    it('practice does not exist: 404', async () => {
      await update(999999, { sentence: 'x' }).expect(404);
    });
  });

  describe('DELETE /practices/:id', () => {
    it('deletes the practice and its errors', async () => {
      const id = await createPractice(WordLanguage.En);
      await review(id, ['tense']).expect(200);

      await request(server()).delete(`/practices/${id}`).expect(204);

      expect(await practiceRepository.findOneBy({ id })).toBeNull();
      expect((await stats('language=en').expect(200)).body).toEqual([]);
    });

    it('practice does not exist: 404', async () => {
      await request(server()).delete('/practices/999999').expect(404);
    });
  });

  describe('GET /practices/error-stats', () => {
    it('counts each error type, most first; ties by type', async () => {
      await review(await createPractice(WordLanguage.Ja), [
        'particle',
        'conjugation',
      ]).expect(200);
      await review(await createPractice(WordLanguage.Ja), [
        'particle',
        'word-choice',
        'conjugation',
        'particle',
      ]).expect(200);
      await review(await createPractice(WordLanguage.En), ['tense']).expect(
        200,
      );

      const res = await stats('language=ja').expect(200);

      expect(res.body).toEqual([
        { errorType: 'particle', count: 3 },
        { errorType: 'conjugation', count: 2 },
        { errorType: 'word-choice', count: 1 },
      ]);
    });

    it('only counts sentences written in the last `days` days', async () => {
      const recent = await createPractice(WordLanguage.En);
      const old = await createPractice(WordLanguage.En);
      await review(recent, ['tense']).expect(200);
      await review(old, ['article']).expect(200);
      await practiceRepository.update(old, {
        createdAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
      });

      // 預設 30 天
      expect((await stats('language=en').expect(200)).body).toEqual([
        { errorType: 'tense', count: 1 },
      ]);
      expect((await stats('language=en&days=60').expect(200)).body).toEqual([
        { errorType: 'article', count: 1 },
        { errorType: 'tense', count: 1 },
      ]);
    });

    it('no errors: empty array', async () => {
      await review(await createPractice(WordLanguage.Ja), []).expect(200);
      expect((await stats('language=ja').expect(200)).body).toEqual([]);
    });

    it.each([
      '',
      'language=fr',
      'language=en&days=0',
      'language=en&days=366',
      'language=en&days=abc',
    ])('bad query "%s": 400', async (query) => {
      await stats(query).expect(400);
    });
  });
});
