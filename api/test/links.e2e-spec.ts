import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { Repository } from 'typeorm';

import { Word, WordLanguage } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';
import { withFakeEmbeddings } from './fake-embeddings.js';

const createLinkDto = { title: 'jisho', url: 'https://jisho.org/search/雨' };

describe('linksController (e2e)', () => {
  let app: INestApplication<App>;
  let wordRepository: Repository<Word>;

  const createWord = async () => {
    const res = await request(app.getHttpServer())
      .post('/words')
      .send({ word: '雨', language: WordLanguage.Ja })
      .expect(201);
    return res.body as { id: number };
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

  // POST /words/:wordId/links

  it('/words/:wordId/links (POST) success: returns the link without its word, and the word shows it', async () => {
    const word = await createWord();

    const res = await request(app.getHttpServer())
      .post(`/words/${word.id}/links`)
      .send(createLinkDto)
      .expect(201);
    expect(res.body).toMatchObject(createLinkDto);
    expect(res.body).toHaveProperty('id');
    expect(res.body).not.toHaveProperty('word');

    const resGet = await request(app.getHttpServer())
      .get(`/words/${word.id}`)
      .expect(200);
    expect(resGet.body.links).toEqual([res.body]);
  });

  it('/words/:wordId/links (POST) failure: word does not exist returns 404', async () => {
    await request(app.getHttpServer())
      .post('/words/999999/links')
      .send(createLinkDto)
      .expect(404);
  });

  it('/words/:wordId/links (POST) failure: missing url returns 400', async () => {
    const word = await createWord();

    await request(app.getHttpServer())
      .post(`/words/${word.id}/links`)
      .send({ title: 'jisho' })
      .expect(400);
  });

  // DELETE /links/:id

  it('/links/:id (DELETE) success: the link is gone from the word', async () => {
    const word = await createWord();
    const resPost = await request(app.getHttpServer())
      .post(`/words/${word.id}/links`)
      .send(createLinkDto)
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/links/${resPost.body.id}`)
      .expect(204);

    const res = await request(app.getHttpServer())
      .get(`/words/${word.id}`)
      .expect(200);
    expect(res.body.links).toEqual([]);
  });

  it('/links/:id (DELETE) failure: link does not exist returns 404', async () => {
    await request(app.getHttpServer()).delete('/links/999999').expect(404);
  });

  afterEach(async () => {
    await app.close();
  });
});
