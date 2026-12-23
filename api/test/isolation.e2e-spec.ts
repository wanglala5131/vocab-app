import { PasswordHasher } from '@nestjs/authentication';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { Not, Repository } from 'typeorm';

import { User } from '../src/users/user.entity.js';
import { Word, WordLanguage } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';
import { withFakeEmbeddings } from './fake-embeddings.js';
import { signInAs, TEST_USER_ID, type SignedInAgent } from './sign-in.js';

/** 每個使用者只看得到、改得到自己的資料；別人的一律當成不存在（404） */
describe('data isolation between users (e2e)', () => {
  let app: INestApplication<App>;
  let mine: SignedInAgent;
  let other: SignedInAgent;
  let wordRepository: Repository<Word>;

  // TEST_USER_ID 的資料
  let wordId: number;
  let meaningId: number;
  let exampleId: number;
  let linkId: number;
  let practiceId: number;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await withFakeEmbeddings(
      Test.createTestingModule({ imports: [AppModule] }),
    )
      .overrideProvider(PasswordHasher)
      .useValue(new PasswordHasher({ logN: 10 }))
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    wordRepository = moduleFixture.get(getRepositoryToken(Word));
    const userRepository = moduleFixture.get<Repository<User>>(
      getRepositoryToken(User),
    );
    await wordRepository.deleteAll();
    await userRepository.delete({ id: Not(TEST_USER_ID) });
    const otherUser = await userRepository.save({
      email: 'other@example.com',
      passwordHash: 'unused',
    });

    mine = await signInAs(app, TEST_USER_ID);
    other = await signInAs(app, otherUser.id);

    const word = await mine
      .post('/words')
      .send({
        word: '雨',
        language: WordLanguage.Ja,
        meanings: [
          { definition: 'rain', examples: [{ sentence: '雨が降る' }] },
        ],
        links: [{ title: 'jisho', url: 'https://jisho.org/search/雨' }],
      })
      .expect(201);
    wordId = word.body.id;
    meaningId = word.body.meanings[0].id;
    exampleId = word.body.meanings[0].examples[0].id;
    linkId = word.body.links[0].id;

    const practice = await mine
      .post('/practices')
      .send({ wordId, sentence: '雨が降っている' })
      .expect(201);
    practiceId = practice.body.id;
    await mine
      .put(`/practices/${practiceId}/review`)
      .send({
        correctedSentence: '雨が降っています',
        errors: [
          {
            original: '降っている',
            correction: '降っています',
            errorType: 'keigo',
          },
        ],
      })
      .expect(200);
  });

  afterEach(async () => {
    await app.close();
  });

  it('every API except sign-in needs a session: 401 without one', async () => {
    const anonymous = request(app.getHttpServer());
    await anonymous.get('/words').expect(401);
    await anonymous.get(`/words/${wordId}`).expect(401);
    await anonymous
      .post('/practices')
      .send({ wordId, sentence: 'x' })
      .expect(401);
    await anonymous.get('/health').expect(200);
  });

  describe('words', () => {
    it('the list, search and random only include my own words', async () => {
      const list = await other.get('/words').expect(200);
      expect(list.body).toEqual({ items: [], total: 0 });

      const search = await other
        .get('/words/search')
        .query({ q: '雨', language: WordLanguage.Ja })
        .expect(200);
      expect(search.body.items).toEqual([]);

      const random = await other
        .get(`/words/random?language=${WordLanguage.Ja}`)
        .expect(200);
      expect(random.body).toEqual([]);
    });

    it("someone else's word: get, update and delete are 404", async () => {
      await other.get(`/words/${wordId}`).expect(404);
      await other.patch(`/words/${wordId}`).send({ word: '雪' }).expect(404);
      await other.delete(`/words/${wordId}`).expect(404);

      const res = await mine.get(`/words/${wordId}`).expect(200);
      expect(res.body.word).toBe('雨');
    });

    it('two users can each have the same word', async () => {
      await other
        .post('/words')
        .send({ word: '雨', language: WordLanguage.Ja })
        .expect(201);
      const list = await other.get('/words').expect(200);
      expect(list.body.total).toBe(1);
    });
  });

  it("meanings of someone else's word: add, update and delete are 404", async () => {
    await other
      .post(`/words/${wordId}/meanings`)
      .send({ definition: 'x' })
      .expect(404);
    await other
      .patch(`/meanings/${meaningId}`)
      .send({ definition: 'x' })
      .expect(404);
    await other.delete(`/meanings/${meaningId}`).expect(404);

    const res = await mine.get(`/words/${wordId}`).expect(200);
    expect(res.body.meanings).toHaveLength(1);
    expect(res.body.meanings[0].definition).toBe('rain');
  });

  it("examples of someone else's meaning: add, update and delete are 404", async () => {
    await other
      .post(`/meanings/${meaningId}/examples`)
      .send({ sentence: 'x' })
      .expect(404);
    await other
      .patch(`/examples/${exampleId}`)
      .send({ notes: 'x' })
      .expect(404);
    await other.delete(`/examples/${exampleId}`).expect(404);

    const res = await mine.get(`/words/${wordId}`).expect(200);
    expect(res.body.meanings[0].examples).toHaveLength(1);
    expect(res.body.meanings[0].examples[0].notes ?? null).toBeNull();
  });

  it("links of someone else's word: add and delete are 404", async () => {
    await other
      .post(`/words/${wordId}/links`)
      .send({ title: 'x', url: 'https://example.com' })
      .expect(404);
    await other.delete(`/links/${linkId}`).expect(404);

    const res = await mine.get(`/words/${wordId}`).expect(200);
    expect(res.body.links).toHaveLength(1);
  });

  describe('practices', () => {
    it("practicing someone else's word is 404", async () => {
      await other
        .post('/practices')
        .send({ wordId, sentence: 'x' })
        .expect(404);
      await other.get(`/words/${wordId}/practices`).expect(404);
    });

    it("someone else's practice: update, review, AI review and delete are 404", async () => {
      await other
        .patch(`/practices/${practiceId}`)
        .send({ sentence: 'x' })
        .expect(404);
      await other
        .put(`/practices/${practiceId}/review`)
        .send({ correctedSentence: 'x', errors: [] })
        .expect(404);
      await other.post(`/practices/${practiceId}/ai-review`).expect(404);
      await other.delete(`/practices/${practiceId}`).expect(404);

      const res = await mine.get(`/words/${wordId}/practices`).expect(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].sentence).toBe('雨が降っている');
    });

    it('error stats only count my own practices', async () => {
      const query = { language: WordLanguage.Ja };
      const theirs = await other
        .get('/practices/error-stats')
        .query(query)
        .expect(200);
      expect(theirs.body).toEqual([]);

      const own = await mine
        .get('/practices/error-stats')
        .query(query)
        .expect(200);
      expect(own.body).toEqual([{ errorType: 'keigo', count: 1 }]);
    });
  });
});
