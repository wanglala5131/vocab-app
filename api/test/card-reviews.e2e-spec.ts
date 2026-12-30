import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { App } from 'supertest/types.js';
import { Not, Repository } from 'typeorm';

import { CardReview } from '../src/card-reviews/card-review.entity.js';
import { User } from '../src/users/user.entity.js';
import { Word, WordLanguage } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';
import { withFakeEmbeddings } from './fake-embeddings.js';
import { signInAs, TEST_USER_ID, type SignedInAgent } from './sign-in.js';

describe('card reviews (e2e)', () => {
  let app: INestApplication<App>;
  let http: SignedInAgent;
  let reviewRepository: Repository<CardReview>;
  let userRepository: Repository<User>;
  let wordId: number;

  const review = (body: object, id = wordId) =>
    http.post(`/words/${id}/card-reviews`).send(body);

  /** 把評分時間往前移，模擬幾天前評的 */
  const moveBack = (id: number, days: number) =>
    reviewRepository.update(id, {
      reviewedAt: new Date(Date.now() - days * 24 * 60 * 60 * 1000),
    });

  beforeEach(async () => {
    const moduleFixture: TestingModule = await withFakeEmbeddings(
      Test.createTestingModule({ imports: [AppModule] }),
    ).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    http = await signInAs(app, TEST_USER_ID);

    reviewRepository = moduleFixture.get(getRepositoryToken(CardReview));
    userRepository = moduleFixture.get(getRepositoryToken(User));
    await moduleFixture
      .get<Repository<Word>>(getRepositoryToken(Word))
      .deleteAll();
    await userRepository.delete({ id: Not(TEST_USER_ID) });

    const word = await http
      .post('/words')
      .send({ word: '雨', language: WordLanguage.Ja })
      .expect(201);
    wordId = word.body.id;
  });

  afterEach(async () => {
    await app.close();
  });

  it('the interval continues from the previous review', async () => {
    const first = await review({ mode: 'read', rating: 'known' }).expect(201);
    expect(first.body).toEqual({
      id: expect.any(Number),
      mode: 'read',
      rating: 'known',
      intervalDays: 2,
      reviewedAt: expect.any(String),
    });

    // 同一天再評一次，還沒到期，不加倍
    const early = await review({ mode: 'read', rating: 'known' }).expect(201);
    expect(early.body.intervalDays).toBe(2);

    await moveBack(early.body.id, 2);
    const due = await review({ mode: 'read', rating: 'known' }).expect(201);
    expect(due.body.intervalDays).toBe(4);
  });

  it('read and listen are counted separately', async () => {
    await review({ mode: 'read', rating: 'known' }).expect(201);
    const listen = await review({ mode: 'listen', rating: 'known' }).expect(
      201,
    );
    expect(listen.body.intervalDays).toBe(2);
  });

  it('changing a rating recalculates from the review before it', async () => {
    const first = await review({ mode: 'read', rating: 'known' }).expect(201);
    await moveBack(first.body.id, 2);
    const second = await review({ mode: 'read', rating: 'known' }).expect(201);

    const same = await http
      .patch(`/card-reviews/${second.body.id}`)
      .send({ rating: 'known' })
      .expect(200);
    expect(same.body.intervalDays).toBe(4);

    const changed = await http
      .patch(`/card-reviews/${second.body.id}`)
      .send({ rating: 'fuzzy' })
      .expect(200);
    expect(changed.body).toMatchObject({ rating: 'fuzzy', intervalDays: 2 });
    expect(await reviewRepository.count()).toBe(2);
  });

  describe('drawing cards', () => {
    const draw = async (query: string) => {
      const res = await http
        .get(`/words/random?language=${WordLanguage.Ja}&${query}`)
        .expect(200);
      return (res.body as Word[]).map((word) => word.word);
    };

    beforeEach(async () => {
      const ids: Record<string, number> = {};
      for (const word of ['雪', '風', '雲']) {
        const res = await http
          .post('/words')
          .send({ word, language: WordLanguage.Ja })
          .expect(201);
        ids[word] = res.body.id;
      }
      const known = { mode: 'read', rating: 'known' };
      // 雨：今天剛評，還沒到期；雪：到期了；雲：以前到期過，今天又評了一次；風：沒看過
      await review(known).expect(201);
      const snow = await review(known, ids['雪']).expect(201);
      await moveBack(snow.body.id, 2);
      const cloud = await review(known, ids['雲']).expect(201);
      await moveBack(cloud.body.id, 10);
      await review(known, ids['雲']).expect(201);
    });

    it('due first, then never seen, then not due yet', async () => {
      expect(await draw('count=1')).toEqual(['雪']);
      expect(await draw('count=2')).toEqual(['雪', '風']);
      const all = await draw('count=50&mode=read');
      expect(all.slice(0, 2)).toEqual(['雪', '風']);
      expect(all.slice(2).sort()).toEqual(['雨', '雲'].sort());
    });

    it('listen mode does not look at read reviews', async () => {
      const wind = await http.get('/words?language=ja').expect(200);
      const windId = wind.body.items.find((w: Word) => w.word === '風').id;
      const res = await review(
        { mode: 'listen', rating: 'known' },
        windId,
      ).expect(201);
      expect((await draw('count=50&mode=listen')).at(-1)).toBe('風');
      await moveBack(res.body.id, 2);
      expect((await draw('count=50&mode=listen'))[0]).toBe('風');
    });

    it('unknown mode: 400', async () => {
      await http
        .get(`/words/random?language=${WordLanguage.Ja}&mode=write`)
        .expect(400);
    });
  });

  it('deleting the word deletes its reviews', async () => {
    await review({ mode: 'read', rating: 'known' }).expect(201);
    await http.delete(`/words/${wordId}`).expect(204);
    expect(await reviewRepository.count()).toBe(0);
  });

  it.each([
    ['unknown mode', { mode: 'write', rating: 'known' }],
    ['unknown rating', { mode: 'read', rating: 'easy' }],
    ['no rating', { mode: 'read' }],
    [
      'interval sent by the client',
      { mode: 'read', rating: 'known', intervalDays: 99 },
    ],
  ])('%s: 400', async (_name, body) => {
    await review(body).expect(400);
  });

  it('word or review does not exist: 404', async () => {
    await review({ mode: 'read', rating: 'known' }, 999999).expect(404);
    await http
      .patch('/card-reviews/999999')
      .send({ rating: 'known' })
      .expect(404);
  });

  it("another user's word and review: 404", async () => {
    const mine = await reviewRepository.save({
      word: { id: wordId },
      mode: 'read' as CardReview['mode'],
      rating: 'known' as CardReview['rating'],
      intervalDays: 2,
    });
    const otherUser = await userRepository.save({
      email: 'other@example.com',
      passwordHash: 'unused',
    });
    const other = await signInAs(app, otherUser.id);

    await other
      .post(`/words/${wordId}/card-reviews`)
      .send({ mode: 'read', rating: 'known' })
      .expect(404);
    await other
      .patch(`/card-reviews/${mine.id}`)
      .send({ rating: 'unknown' })
      .expect(404);
  });
});
