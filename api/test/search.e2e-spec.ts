import { FakeEmbeddingModel, providerError } from '@nestjs/ai/testing';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource, Repository } from 'typeorm';

import { Word, WordLanguage } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';
import { withFakeEmbeddings } from './fake-embeddings.js';

/**
 * 依關鍵字決定方向的假向量：有 rain／雨 的指向第 0 維，有 eat／食 的指向第 1 維，
 * 其他指向第 2 維。同方向的 cosine 距離是 0，互相垂直是 1
 */
function topicVector(text: string): number[] {
  const vector = Array.from({ length: 768 }, () => 0);
  if (/rain|雨|storm/.test(text)) vector[0] = 1;
  if (/eat|食/.test(text)) vector[1] = 1;
  if (!vector.includes(1)) vector[2] = 1;
  return vector;
}

type SearchItem = {
  word: { word: string };
  meaning: { id: number; definition: string } | null;
  similarity: number;
};

describe('GET /words/search (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let model: FakeEmbeddingModel;
  const server = () => app.getHttpServer();

  const startApp = async (embeddingModel: FakeEmbeddingModel) => {
    const moduleFixture: TestingModule = await withFakeEmbeddings(
      Test.createTestingModule({ imports: [AppModule] }),
      embeddingModel,
    ).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = moduleFixture.get(DataSource);
    return moduleFixture;
  };

  const createWord = (
    word: string,
    definitions: string[],
    language = WordLanguage.En,
  ) =>
    request(server())
      .post('/words')
      .send({
        word,
        language,
        meanings: definitions.map((definition) => ({ definition })),
      })
      .expect(201);

  const searchByMeaning = (q: string, language = WordLanguage.En) =>
    request(server())
      .get('/words/search')
      .query({ q, language, mode: 'meaning' });

  beforeEach(async () => {
    model = new FakeEmbeddingModel(({ values }) => ({
      embeddings: values.map(topicVector),
    }));
    const moduleFixture = await startApp(model);
    await moduleFixture
      .get<Repository<Word>>(getRepositoryToken(Word))
      .deleteAll();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('mode=meaning', () => {
    it('most similar first, one row per word with its closest meaning', async () => {
      await createWord('drizzle', ['light rain']);
      await createWord('lunch', ['a meal you eat at noon']);
      // 兩個意思：一個跟下雨無關、一個有關，要留有關的那個
      await createWord('pour', ['to serve a drink', 'to rain heavily']);

      const res = await searchByMeaning('storm').expect(200);
      const items = res.body.items as SearchItem[];

      expect(
        items
          .map((item) => item.word.word)
          .slice(0, 2)
          .sort(),
      ).toEqual(['drizzle', 'pour']);
      expect(items.map((item) => item.word.word)).toHaveLength(3);
      const pour = items.find((item) => item.word.word === 'pour')!;
      expect(pour.meaning?.definition).toBe('to rain heavily');
      expect(pour.similarity).toBeCloseTo(1);
      expect(items[2]).toMatchObject({ word: { word: 'lunch' } });
      expect(items[2].similarity).toBeCloseTo(0);
      expect(res.body).toMatchObject({ total: 3, missingEmbeddings: 0 });
    });

    it('embeds the search text with the query model', async () => {
      await searchByMeaning('storm').expect(200);
      expect(model.lastCall?.values).toEqual(['storm']);
      expect(model.lastCall?.options.providerOptions).toMatchObject({
        google: { taskType: 'RETRIEVAL_QUERY', outputDimensionality: 768 },
      });
    });

    it('only the given language; meanings without a vector are skipped and counted', async () => {
      await createWord('drizzle', ['light rain']);
      await createWord('雨', ['空から降る水'], WordLanguage.Ja);
      const missing = await createWord('shower', ['brief rain']);
      await dataSource.query(
        'UPDATE meanings SET embedding = NULL WHERE word_id = $1',
        [missing.body.id],
      );

      const res = await searchByMeaning('storm').expect(200);

      expect(
        (res.body.items as SearchItem[]).map((item) => item.word.word),
      ).toEqual(['drizzle']);
      expect(res.body.missingEmbeddings).toBe(1);
    });

    it('returns at most 10 words', async () => {
      for (let i = 0; i < 11; i++) {
        await createWord(`rain${i}`, ['rain']);
      }
      const res = await searchByMeaning('storm').expect(200);
      expect(res.body.items).toHaveLength(10);
    });

    it('AI quota exceeded: returns 429', async () => {
      await app.close();
      await startApp(new FakeEmbeddingModel(() => providerError(429)));
      await searchByMeaning('storm').expect(429);
    });
  });

  describe('mode=text', () => {
    const searchByText = (query: Record<string, string | number>) =>
      request(server())
        .get('/words/search')
        .query({ language: WordLanguage.En, ...query });
    const names = (res: { body: { items: SearchItem[] } }) =>
      res.body.items.map((item) => item.word.word);

    it('matches the word, case-insensitive, and does not call AI', async () => {
      await createWord('Rainbow', ['arc of colours']);
      await createWord('snow', ['frozen water']);
      const callsBefore = model.calls.length;

      const res = await searchByText({ q: 'rain' }).expect(200);

      expect(names(res)).toEqual(['Rainbow']);
      expect(res.body.items[0]).toMatchObject({
        meaning: null,
        similarity: null,
      });
      expect(res.body).toMatchObject({ total: 1, missingEmbeddings: null });
      expect(model.calls).toHaveLength(callsBefore);
    });

    it('matches the reading', async () => {
      await request(server())
        .post('/words')
        .send({ word: '雨', language: WordLanguage.Ja, reading: 'あめ' })
        .expect(201);
      const res = await searchByText({ q: 'あめ', language: WordLanguage.Ja });
      expect(names(res)).toEqual(['雨']);
    });

    it('matches a definition, translation or synonym and tells which meaning', async () => {
      await request(server())
        .post('/words')
        .send({
          word: 'wither',
          language: WordLanguage.En,
          meanings: [
            { definition: 'to become dry and die' },
            {
              definition: 'to lose strength',
              translation: '衰弱',
              synonyms: 'fade, decline',
            },
          ],
        })
        .expect(201);

      for (const q of ['lose strength', '衰弱', 'decline']) {
        const res = await searchByText({ q }).expect(200);
        expect(names(res)).toEqual(['wither']);
        expect(res.body.items[0].meaning.definition).toBe('to lose strength');
      }
    });

    it('one row per word even when several meanings match', async () => {
      await createWord('run', ['to move fast', 'to move liquid']);
      const res = await searchByText({ q: 'move' }).expect(200);
      expect(names(res)).toEqual(['run']);
      expect(res.body.total).toBe(1);
    });

    it('exact word first, then newest first', async () => {
      await createWord('rain', ['water falling from clouds']);
      await createWord('rainy', ['with a lot of rain']);
      await createWord('drizzle', ['light rain']);

      const res = await searchByText({ q: 'rain' }).expect(200);
      expect(names(res)).toEqual(['rain', 'drizzle', 'rainy']);
    });

    it('paginates, total counts every match', async () => {
      for (const word of ['rain1', 'rain2', 'rain3']) {
        await createWord(word, ['x']);
      }
      const first = await searchByText({ q: 'rain', pageSize: 2 }).expect(200);
      const second = await searchByText({ q: 'rain', pageSize: 2, page: 2 });

      expect(names(first)).toEqual(['rain3', 'rain2']);
      expect(names(second)).toEqual(['rain1']);
      expect(first.body.total).toBe(3);
    });

    it('only the given language', async () => {
      await createWord('rain', ['x']);
      await createWord('rain', ['x'], WordLanguage.Ja);
      const res = await searchByText({ q: 'rain' }).expect(200);
      expect(res.body.total).toBe(1);
    });

    it('% and _ are matched literally', async () => {
      await createWord('100%', ['all']);
      await createWord('snake_case', ['x']);
      await createWord('plain', ['x']);

      expect(names(await searchByText({ q: '%' }))).toEqual(['100%']);
      expect(names(await searchByText({ q: '_' }))).toEqual(['snake_case']);
    });

    it('no match: empty items', async () => {
      await createWord('rain', ['x']);
      const res = await searchByText({ q: 'zzz' }).expect(200);
      expect(res.body).toEqual({
        items: [],
        total: 0,
        missingEmbeddings: null,
      });
    });
  });

  describe('validation', () => {
    it.each([
      ['empty q', { q: '  ', language: 'en' }],
      ['no language', { q: 'rain' }],
      ['unknown mode', { q: 'rain', language: 'en', mode: 'sound' }],
    ])('%s: returns 400', async (_name, query) => {
      await request(server()).get('/words/search').query(query).expect(400);
    });
  });
});
