import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { Repository } from 'typeorm';

import { Word, WordLanguage } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';

type MeaningBody = { id: number; definition: string; isPinned: boolean };

describe('meaningsController (e2e)', () => {
  let app: INestApplication<App>;
  let wordRepository: Repository<Word>;

  const createWord = async () => {
    const res = await request(app.getHttpServer())
      .post('/words')
      .send({
        word: '雨',
        language: WordLanguage.Ja,
        meanings: [{ definition: 'rain' }],
      })
      .expect(201);
    return res.body as { id: number; meanings: MeaningBody[] };
  };

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    wordRepository = moduleFixture.get(getRepositoryToken(Word));
    await wordRepository.deleteAll();
  });

  // POST /words/:wordId/meanings

  it('/words/:wordId/meanings (POST) success: saves the meaning with its examples', async () => {
    const word = await createWord();

    const res = await request(app.getHttpServer())
      .post(`/words/${word.id}/meanings`)
      .send({
        definition: 'rainy weather',
        isPinned: true,
        examples: [{ sentence: '雨が降る' }],
      })
      .expect(201);
    expect(res.body).toMatchObject({
      definition: 'rainy weather',
      isPinned: true,
      examples: [{ sentence: '雨が降る' }],
    });

    const resGet = await request(app.getHttpServer())
      .get(`/words/${word.id}`)
      .expect(200);
    expect(resGet.body.meanings).toHaveLength(2);
  });

  it('/words/:wordId/meanings (POST) success: saves a part of speech from the list', async () => {
    const word = await createWord();

    const res = await request(app.getHttpServer())
      .post(`/words/${word.id}/meanings`)
      .send({ definition: 'rainy', partOfSpeech: 'na-adjective' })
      .expect(201);
    expect(res.body).toMatchObject({ partOfSpeech: 'na-adjective' });
  });

  it('/words/:wordId/meanings (POST) failure: part of speech not in the list returns 400', async () => {
    const word = await createWord();

    await request(app.getHttpServer())
      .post(`/words/${word.id}/meanings`)
      .send({ definition: 'rain', partOfSpeech: 'N' })
      .expect(400);
  });

  it('/words (POST) failure: part of speech not in the list in a nested meaning returns 400', async () => {
    await request(app.getHttpServer())
      .post('/words')
      .send({
        word: '雨',
        language: WordLanguage.Ja,
        meanings: [{ definition: 'rain', partOfSpeech: '名詞' }],
      })
      .expect(400);
  });

  it('/words/:wordId/meanings (POST) failure: word does not exist returns 404', async () => {
    await request(app.getHttpServer())
      .post('/words/999999/meanings')
      .send({ definition: 'rain' })
      .expect(404);
  });

  it('/words/:wordId/meanings (POST) failure: pinned meaning without examples returns 400 (pinned rule, case 2)', async () => {
    const word = await createWord();

    await request(app.getHttpServer())
      .post(`/words/${word.id}/meanings`)
      .send({ definition: 'rain', isPinned: true })
      .expect(400);
  });

  it('/words (POST) failure: pinned meaning without examples returns 400 (pinned rule, case 1)', async () => {
    await request(app.getHttpServer())
      .post('/words')
      .send({
        word: '雨',
        language: WordLanguage.Ja,
        meanings: [{ definition: 'rain', isPinned: true }],
      })
      .expect(400);

    const res = await request(app.getHttpServer()).get('/words').expect(200);
    expect(res.body).toEqual([]);
  });

  // PATCH /meanings/:id

  it('/meanings/:id (PATCH) success: updates only the fields sent', async () => {
    const word = await createWord();
    const meaningId = word.meanings[0].id;

    const res = await request(app.getHttpServer())
      .patch(`/meanings/${meaningId}`)
      .send({ translation: '雨' })
      .expect(200);
    expect(res.body).toMatchObject({
      id: meaningId,
      definition: 'rain',
      translation: '雨',
    });
  });

  it('/meanings/:id (PATCH) success: empty body returns the meaning unchanged', async () => {
    const word = await createWord();
    const meaningId = word.meanings[0].id;

    const res = await request(app.getHttpServer())
      .patch(`/meanings/${meaningId}`)
      .send({})
      .expect(200);
    expect(res.body).toMatchObject({ id: meaningId, definition: 'rain' });
  });

  it('/meanings/:id (PATCH) success: unpin a pinned meaning (isPinned false is a value, not missing)', async () => {
    const word = await createWord();
    const created = await request(app.getHttpServer())
      .post(`/words/${word.id}/meanings`)
      .send({
        definition: 'rainy weather',
        isPinned: true,
        examples: [{ sentence: '雨が降る' }],
      })
      .expect(201);
    const meaningId = (created.body as MeaningBody).id;

    const res = await request(app.getHttpServer())
      .patch(`/meanings/${meaningId}`)
      .send({ isPinned: false })
      .expect(200);
    expect(res.body).toMatchObject({ id: meaningId, isPinned: false });
  });

  it('/meanings/:id (PATCH) failure: isPinned is not a boolean returns 400', async () => {
    const word = await createWord();

    await request(app.getHttpServer())
      .patch(`/meanings/${word.meanings[0].id}`)
      .send({ isPinned: 'yes' })
      .expect(400);
  });

  it('/meanings/:id (PATCH) failure: part of speech not in the list returns 400', async () => {
    const word = await createWord();

    await request(app.getHttpServer())
      .patch(`/meanings/${word.meanings[0].id}`)
      .send({ partOfSpeech: 'noun ' })
      .expect(400);
  });

  it('/meanings/:id (PATCH) failure: meaning does not exist returns 404', async () => {
    await request(app.getHttpServer())
      .patch('/meanings/999999')
      .send({ translation: '雨' })
      .expect(404);
  });

  // DELETE /meanings/:id

  it('/meanings/:id (DELETE) success: the meaning is gone from the word', async () => {
    const word = await createWord();

    await request(app.getHttpServer())
      .delete(`/meanings/${word.meanings[0].id}`)
      .expect(204);

    const res = await request(app.getHttpServer())
      .get(`/words/${word.id}`)
      .expect(200);
    expect(res.body.meanings).toEqual([]);
  });

  it('/meanings/:id (DELETE) failure: meaning does not exist returns 404', async () => {
    await request(app.getHttpServer()).delete('/meanings/999999').expect(404);
  });

  // Pinned rule cases 3 and 4 need the database in a given state first.
  it('/meanings/:id (PATCH) failure: pin a meaning that has no examples returns 409 (case 3)', async () => {
    const word = await createWord();
    const meaningId = word.meanings[0].id; // no example

    await request(app.getHttpServer())
      .patch(`/meanings/${meaningId}`)
      .send({ isPinned: true })
      .expect(409);

    const res = await request(app.getHttpServer())
      .get(`/words/${word.id}`)
      .expect(200);
    const wordAfterPatch = res.body as { meanings: MeaningBody[] };
    expect(wordAfterPatch.meanings[0].isPinned).toBe(false);
  });

  it('/meanings/:id (PATCH) success: pin a meaning that has examples returns 200', async () => {
    const word = await createWord();
    const created = await request(app.getHttpServer())
      .post(`/words/${word.id}/meanings`)
      .send({
        definition: 'rainy weather',
        isPinned: false,
        examples: [{ sentence: '雨が降る' }],
      })
      .expect(201);
    const meaningId = (created.body as MeaningBody).id;

    const res = await request(app.getHttpServer())
      .patch(`/meanings/${meaningId}`)
      .send({ isPinned: true })
      .expect(200);
    expect(res.body.isPinned).toBe(true);
  });

  afterEach(async () => {
    await app.close();
  });
});
