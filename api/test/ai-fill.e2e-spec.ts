import { AiService } from '@nestjs/ai';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import request from 'supertest';
import { App } from 'supertest/types.js';
import { Repository } from 'typeorm';

import { AiFill } from '../src/words/entities/ai-fill.entity.js';
import { WordLanguage, WordType } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';

const body = { word: '雨', language: WordLanguage.Ja, type: WordType.Word };

const aiResult = {
  phonetic: null,
  reading: 'あめ',
  conjugation: null,
  notes: null,
  meanings: [
    {
      partOfSpeech: 'noun',
      definition: '空から降る水',
      synonyms: null,
      antonyms: null,
      examples: [{ sentence: '雨が降っている。' }],
    },
  ],
};

describe('/words/ai-fill (e2e)', () => {
  let app: INestApplication<App>;
  let aiFillRepository: Repository<AiFill>;
  const generateObject = vi.fn();

  const aiFill = (data: object) =>
    request(app.getHttpServer()).post('/words/ai-fill').send(data);

  beforeEach(async () => {
    generateObject.mockReset().mockResolvedValue({ object: aiResult });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AiService)
      .useValue({ generateObject })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    aiFillRepository = moduleFixture.get(getRepositoryToken(AiFill));
    await aiFillRepository.deleteAll();
  });

  it('second request for the same word: same response without asking AI again', async () => {
    const first = await aiFill(body).expect(200);
    const second = await aiFill(body).expect(200);

    expect(first.body).toEqual({ ...body, ...aiResult });
    expect(second.body).toEqual(first.body);
    expect(generateObject).toHaveBeenCalledTimes(1);
  });

  it('same word with another type: asks AI again', async () => {
    await aiFill(body).expect(200);
    await aiFill({ ...body, type: WordType.Phrase }).expect(200);

    expect(generateObject).toHaveBeenCalledTimes(2);
    await expect(aiFillRepository.count()).resolves.toBe(2);
  });

  it('refetch=true: asks AI again and replaces the cache', async () => {
    await aiFill(body).expect(200);
    const newResult = { ...aiResult, notes: '新的答案' };
    generateObject.mockResolvedValue({ object: newResult });

    const refetched = await request(app.getHttpServer())
      .post('/words/ai-fill?refetch=true')
      .send(body)
      .expect(200);
    expect(refetched.body).toEqual({ ...body, ...newResult });

    const cached = await aiFill(body).expect(200);
    expect(cached.body).toEqual(refetched.body);
    expect(generateObject).toHaveBeenCalledTimes(2);
    await expect(aiFillRepository.count()).resolves.toBe(1);
  });

  it('refetch that is not true or false returns 400', async () => {
    await request(app.getHttpServer())
      .post('/words/ai-fill?refetch=abc')
      .send(body)
      .expect(400);
    expect(generateObject).not.toHaveBeenCalled();
  });

  it('missing type returns 400 and does not ask AI', async () => {
    await aiFill({ word: body.word, language: body.language }).expect(400);
    expect(generateObject).not.toHaveBeenCalled();
  });

  afterEach(async () => {
    await app.close();
  });
});
