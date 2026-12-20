import { FakeEmbeddingModel } from '@nestjs/ai/testing';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource, Repository } from 'typeorm';

import { Word, WordLanguage } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';
import {
  fakeEmbeddingModel,
  fakeVector,
  withFakeEmbeddings,
} from './fake-embeddings.js';

type WordBody = { id: number; meanings: { id: number }[] };

describe('meaning embeddings (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let model: FakeEmbeddingModel;
  const server = () => app.getHttpServer();

  /** 每個意思的向量，照 id 排；沒有向量是 null */
  const embeddings = async () => {
    const rows: { id: number; embedding: string | null }[] =
      await dataSource.query(
        'SELECT id, embedding::text FROM meanings ORDER BY id',
      );
    return rows.map((row) => ({
      id: row.id,
      embedding: row.embedding ? (JSON.parse(row.embedding) as number[]) : null,
    }));
  };
  /** 送給假模型的所有文字（多次呼叫攤平） */
  const sentTexts = () => model.calls.flatMap((call) => call.values);

  const createRun = async () => {
    const res = await request(server())
      .post('/words')
      .send({
        word: 'run',
        language: WordLanguage.En,
        meanings: [
          { definition: 'to move fast on foot', translation: '跑' },
          { definition: 'to manage a business' },
        ],
      })
      .expect(201);
    return res.body as WordBody;
  };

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
  /** 換成一定失敗的模型重開 app（資料庫的資料保留） */
  const restartWithFailingModel = async () => {
    await app.close();
    await startApp(new FakeEmbeddingModel(() => new Error('quota exceeded')));
  };

  beforeEach(async () => {
    model = fakeEmbeddingModel();
    const moduleFixture = await startApp(model);
    await moduleFixture
      .get<Repository<Word>>(getRepositoryToken(Word))
      .deleteAll();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('when saving', () => {
    it('POST /words: embeds every meaning in one call, as documents with 768 dimensions', async () => {
      await createRun();

      expect(model.calls).toHaveLength(1);
      expect(model.lastCall?.values).toEqual([
        'run\nto move fast on foot\n跑',
        'run\nto manage a business',
      ]);
      expect(model.lastCall?.options.providerOptions).toMatchObject({
        google: { taskType: 'RETRIEVAL_DOCUMENT', outputDimensionality: 768 },
      });
      expect((await embeddings()).map((row) => row.embedding)).toEqual([
        fakeVector('run\nto move fast on foot\n跑'),
        fakeVector('run\nto manage a business'),
      ]);
    });

    it('POST /words without meanings: does not call the model', async () => {
      await request(server())
        .post('/words')
        .send({ word: 'run', language: WordLanguage.En })
        .expect(201);
      expect(model.calls).toHaveLength(0);
    });

    it('the vector is not returned with the word', async () => {
      const word = await createRun();
      const res = await request(server()).get(`/words/${word.id}`).expect(200);
      expect(res.body.meanings[0]).not.toHaveProperty('embedding');
    });

    it('POST /words/:wordId/meanings: embeds only the new meaning', async () => {
      const word = await createRun();
      model.calls.length = 0;

      await request(server())
        .post(`/words/${word.id}/meanings`)
        .send({ definition: 'a continuous period' })
        .expect(201);

      expect(sentTexts()).toEqual(['run\na continuous period']);
      expect((await embeddings()).every((row) => row.embedding)).toBe(true);
    });

    it('the model fails: the word is still saved, the vectors stay empty', async () => {
      await restartWithFailingModel();

      await createRun();

      expect((await embeddings()).map((row) => row.embedding)).toEqual([
        null,
        null,
      ]);
    });
  });

  describe('PATCH /meanings/:id', () => {
    it('definition changed: recomputes only that meaning', async () => {
      const word = await createRun();
      const [first, second] = await embeddings();
      model.calls.length = 0;

      await request(server())
        .patch(`/meanings/${word.meanings[1].id}`)
        .send({ definition: 'to manage a company' })
        .expect(200);

      expect(sentTexts()).toEqual(['run\nto manage a company']);
      const after = await embeddings();
      expect(after[0]).toEqual(first);
      expect(after[1].embedding).toEqual(
        fakeVector('run\nto manage a company'),
      );
      expect(after[1].embedding).not.toEqual(second.embedding);
    });

    it('translation cleared (null): recomputes', async () => {
      const word = await createRun();
      model.calls.length = 0;

      await request(server())
        .patch(`/meanings/${word.meanings[0].id}`)
        .send({ translation: null })
        .expect(200);

      expect(sentTexts()).toEqual(['run\nto move fast on foot']);
    });

    it('only other fields changed: does not call the model, keeps the vector', async () => {
      const word = await createRun();
      const before = await embeddings();
      model.calls.length = 0;

      await request(server())
        .patch(`/meanings/${word.meanings[0].id}`)
        .send({ collocations: 'run a race', antonyms: 'walk' })
        .expect(200);

      expect(model.calls).toHaveLength(0);
      expect(await embeddings()).toEqual(before);
    });
  });

  describe('PATCH /words/:id', () => {
    it('word changed: recomputes every meaning', async () => {
      const word = await createRun();
      model.calls.length = 0;

      await request(server())
        .patch(`/words/${word.id}`)
        .send({ word: 'runs' })
        .expect(200);

      expect(sentTexts()).toEqual([
        'runs\nto move fast on foot\n跑',
        'runs\nto manage a business',
      ]);
    });

    it('only other fields changed: does not call the model', async () => {
      const word = await createRun();
      model.calls.length = 0;

      await request(server())
        .patch(`/words/${word.id}`)
        .send({ notes: 'common verb' })
        .expect(200);

      expect(model.calls).toHaveLength(0);
    });

    it('renamed to a word that already exists (409): the vectors are kept', async () => {
      const word = await createRun();
      await request(server())
        .post('/words')
        .send({ word: 'walk', language: WordLanguage.En })
        .expect(201);
      const before = await embeddings();
      model.calls.length = 0;

      await request(server())
        .patch(`/words/${word.id}`)
        .send({ word: 'walk' })
        .expect(409);

      expect(model.calls).toHaveLength(0);
      expect(await embeddings()).toEqual(before);
    });
  });

  describe('POST /meanings/embeddings/backfill', () => {
    const clearAll = () =>
      dataSource.query('UPDATE meanings SET embedding = NULL');

    it('fills only the empty vectors and says how many are left', async () => {
      const word = await createRun();
      await dataSource.query(
        'UPDATE meanings SET embedding = NULL WHERE id = $1',
        [word.meanings[1].id],
      );
      model.calls.length = 0;

      const res = await request(server())
        .post('/meanings/embeddings/backfill')
        .expect(200);

      expect(res.body).toEqual({ embedded: 1, remaining: 0 });
      expect(sentTexts()).toEqual(['run\nto manage a business']);
      expect((await embeddings()).every((row) => row.embedding)).toBe(true);
    });

    it('nothing empty: does not call the model', async () => {
      await createRun();
      model.calls.length = 0;

      const res = await request(server())
        .post('/meanings/embeddings/backfill')
        .expect(200);

      expect(res.body).toEqual({ embedded: 0, remaining: 0 });
      expect(model.calls).toHaveLength(0);
    });

    it('all=true: recomputes every vector', async () => {
      await createRun();
      model.calls.length = 0;

      const res = await request(server())
        .post('/meanings/embeddings/backfill?all=true')
        .expect(200);

      expect(res.body).toEqual({ embedded: 2, remaining: 0 });
      expect(sentTexts()).toHaveLength(2);
    });

    it('the model fails: embedded 0, the empty ones are still counted', async () => {
      await createRun();
      await clearAll();
      await restartWithFailingModel();

      const res = await request(server())
        .post('/meanings/embeddings/backfill')
        .expect(200);

      expect(res.body).toEqual({ embedded: 0, remaining: 2 });
    });

    it('all=yes: returns 400', async () => {
      await request(server())
        .post('/meanings/embeddings/backfill?all=yes')
        .expect(400);
    });
  });
});
