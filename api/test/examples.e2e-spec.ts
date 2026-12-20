import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { Repository } from 'typeorm';

import { Word, WordLanguage } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';
import { withFakeEmbeddings } from './fake-embeddings.js';

type ExampleBody = { id: number; sentence: string };
type MeaningBody = { id: number; examples: ExampleBody[] };
type WordBody = { id: number; meanings: MeaningBody[] };

describe('examplesController (e2e)', () => {
  let app: INestApplication<App>;
  let wordRepository: Repository<Word>;

  // One meaning (not pinned) with one example.
  const createMeaning = async () => {
    const res = await request(app.getHttpServer())
      .post('/words')
      .send({
        word: '雨',
        language: WordLanguage.Ja,
        meanings: [
          { definition: 'rain', examples: [{ sentence: '雨が降る' }] },
        ],
      })
      .expect(201);
    return (res.body as { id: number; meanings: MeaningBody[] }).meanings[0];
  };

  beforeEach(async () => {
    const moduleFixture: TestingModule = await withFakeEmbeddings(
      Test.createTestingModule({ imports: [AppModule] }),
    ).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    wordRepository = moduleFixture.get(getRepositoryToken(Word));
    await wordRepository.deleteAll();
  });

  // POST /meanings/:meaningId/examples

  it('/meanings/:meaningId/examples (POST) success: returns the example without its meaning', async () => {
    const meaning = await createMeaning();

    const res = await request(app.getHttpServer())
      .post(`/meanings/${meaning.id}/examples`)
      .send({ sentence: '雨がやむ', notes: 'やむ＝停' })
      .expect(201);
    expect(res.body).toMatchObject({ sentence: '雨がやむ', notes: 'やむ＝停' });
    expect(res.body).toHaveProperty('id');
    expect(res.body).not.toHaveProperty('meaning');
  });

  it('/meanings/:meaningId/examples (POST) failure: meaning does not exist returns 404', async () => {
    await request(app.getHttpServer())
      .post('/meanings/999999/examples')
      .send({ sentence: '雨がやむ' })
      .expect(404);
  });

  it('/meanings/:meaningId/examples (POST) failure: empty sentence returns 400', async () => {
    const meaning = await createMeaning();

    await request(app.getHttpServer())
      .post(`/meanings/${meaning.id}/examples`)
      .send({ sentence: '' })
      .expect(400);
  });

  // PATCH /examples/:id

  it('/examples/:id (PATCH) success: updates only the fields sent', async () => {
    const meaning = await createMeaning();
    const exampleId = meaning.examples[0].id;

    const res = await request(app.getHttpServer())
      .patch(`/examples/${exampleId}`)
      .send({ notes: '降る＝下' })
      .expect(200);
    expect(res.body).toMatchObject({
      id: exampleId,
      sentence: '雨が降る',
      notes: '降る＝下',
    });
  });

  it('/examples/:id (PATCH) success: empty body returns the example unchanged', async () => {
    const meaning = await createMeaning();
    const exampleId = meaning.examples[0].id;

    const res = await request(app.getHttpServer())
      .patch(`/examples/${exampleId}`)
      .send({})
      .expect(200);
    expect(res.body).toMatchObject({ id: exampleId, sentence: '雨が降る' });
  });

  it('/examples/:id (PATCH) failure: example does not exist returns 404', async () => {
    await request(app.getHttpServer())
      .patch('/examples/999999')
      .send({ notes: 'x' })
      .expect(404);
  });

  // DELETE /examples/:id

  it('/examples/:id (DELETE) success: last example of a meaning that is not pinned can be deleted', async () => {
    const meaning = await createMeaning();

    await request(app.getHttpServer())
      .delete(`/examples/${meaning.examples[0].id}`)
      .expect(204);
    await request(app.getHttpServer())
      .patch(`/examples/${meaning.examples[0].id}`)
      .send({})
      .expect(404);
  });

  it('/examples/:id (DELETE) failure: example does not exist returns 404', async () => {
    await request(app.getHttpServer()).delete('/examples/999999').expect(404);
  });

  it('/examples/:id (DELETE) failure: last example of a pinned meaning returns 409 (case 4)', async () => {
    const wordRes = await request(app.getHttpServer())
      .post('/words')
      .send({
        word: '雨',
        language: WordLanguage.Ja,
        meanings: [
          {
            definition: 'rain',
            isPinned: true,
            examples: [{ sentence: '雨が降る' }],
          },
        ],
      })
      .expect(201);
    const word = wordRes.body as WordBody;
    const exampleId = word.meanings[0].examples[0].id;

    await request(app.getHttpServer())
      .delete(`/examples/${exampleId}`)
      .expect(409);

    const wordResAfter = await request(app.getHttpServer())
      .get(`/words/${word.id}`)
      .expect(200);
    const wordAfter = wordResAfter.body as WordBody;
    expect(wordAfter.meanings[0].examples).toHaveLength(1);
  });

  it('/examples/:id (DELETE) success: pinned meaning with 2 examples, deleting one returns 204', async () => {
    const wordRes = await request(app.getHttpServer())
      .post('/words')
      .send({
        word: '雨',
        language: WordLanguage.Ja,
        meanings: [
          {
            definition: 'rain',
            isPinned: true,
            examples: [{ sentence: '雨が降る' }],
          },
        ],
      })
      .expect(201);
    const word = wordRes.body as WordBody;
    const meaning = word.meanings[0];

    await request(app.getHttpServer())
      .post(`/meanings/${meaning.id}/examples`)
      .send({ sentence: '雨がやむ', notes: 'やむ＝停' })
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/examples/${meaning.examples[0].id}`)
      .expect(204);

    const wordResAfter = await request(app.getHttpServer())
      .get(`/words/${word.id}`)
      .expect(200);
    const wordAfter = wordResAfter.body as WordBody;
    expect(wordAfter.meanings[0].examples).toHaveLength(1);
    expect(wordAfter.meanings[0].examples[0].sentence).toBe('雨がやむ');
  });

  afterEach(async () => {
    await app.close();
  });
});
