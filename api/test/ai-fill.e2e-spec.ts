import { AiService } from '@nestjs/ai';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { App } from 'supertest/types.js';
import { Repository } from 'typeorm';

import { AI_FILL_VERSION } from '../src/words/ai-fill.service.js';
import { AiFill } from '../src/words/entities/ai-fill.entity.js';
import { JaPitchAccent } from '../src/words/entities/ja-pitch-accent.entity.js';
import { WordLanguage, WordType } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';
import { fakeVector } from './fake-embeddings.js';
import { signInAs, TEST_USER_ID, type SignedInAgent } from './sign-in.js';

// AiService 整個換掉了，新增單字時算向量也要有假的
const fakeEmbedMany = ({ values }: { values: string[] }) =>
  Promise.resolve({ embeddings: values.map(fakeVector) });

const body = { word: '雨', language: WordLanguage.Ja, type: WordType.Word };

// 測試資料庫的重音資料只放這兩筆，不匯入整份 Kanjium
const accents = [
  { word: '雨', reading: 'あめ', accent: '1' },
  { word: 'ああ', reading: '', accent: '0' },
];
const found = {
  pitchAccent: '1',
  pitchAccentSource: 'kanjium',
  readingWarning: false,
};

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
      collocations: '雨が降る, 雨がやむ',
      examples: [{ sentence: '雨が降っている。' }],
    },
  ],
};

describe('/words/ai-fill (e2e)', () => {
  let app: INestApplication<App>;
  let http: SignedInAgent;
  let aiFillRepository: Repository<AiFill>;
  const generateObject = vi.fn();

  const aiFill = (data: object) => http.post('/words/ai-fill').send(data);

  beforeEach(async () => {
    generateObject.mockReset().mockResolvedValue({ object: aiResult });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AiService)
      .useValue({ generateObject, embedMany: fakeEmbedMany })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    http = await signInAs(app, TEST_USER_ID);

    aiFillRepository = moduleFixture.get(getRepositoryToken(AiFill));
    await aiFillRepository.deleteAll();
    const accentRepository = moduleFixture.get<Repository<JaPitchAccent>>(
      getRepositoryToken(JaPitchAccent),
    );
    await accentRepository.deleteAll();
    await accentRepository.insert(accents);
  });

  it('second request for the same word: same response without asking AI again', async () => {
    const first = await aiFill(body).expect(200);
    const second = await aiFill(body).expect(200);

    expect(first.body).toEqual({ ...body, ...aiResult, ...found });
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

    const refetched = await http
      .post('/words/ai-fill?refetch=true')
      .send(body)
      .expect(200);
    expect(refetched.body).toEqual({ ...body, ...newResult, ...found });

    const cached = await aiFill(body).expect(200);
    expect(cached.body).toEqual(refetched.body);
    expect(generateObject).toHaveBeenCalledTimes(2);
    await expect(aiFillRepository.count()).resolves.toBe(1);
  });

  it('cache from an older version: asks AI again and replaces it', async () => {
    await aiFill(body).expect(200);
    await aiFillRepository.update({ word: body.word }, { version: 0 });
    const newResult = { ...aiResult, notes: '新版的答案' };
    generateObject.mockResolvedValue({ object: newResult });

    const res = await aiFill(body).expect(200);

    expect(res.body.notes).toBe('新版的答案');
    expect(generateObject).toHaveBeenCalledTimes(2);
    const caches = await aiFillRepository.find();
    expect(caches).toHaveLength(1);
    expect(caches[0]).toMatchObject({
      version: AI_FILL_VERSION,
      result: newResult,
    });
  });

  it('pitch accent comes from Kanjium and is not saved in the cache', async () => {
    await aiFill(body).expect(200);
    const [cache] = await aiFillRepository.find();
    expect(cache.result).toEqual(aiResult);
  });

  it('kana-only word: found with the empty reading in Kanjium', async () => {
    generateObject.mockResolvedValue({
      object: { ...aiResult, reading: 'ああ' },
    });
    const res = await aiFill({ ...body, word: 'ああ' }).expect(200);
    expect(res.body).toMatchObject({ pitchAccent: '0', readingWarning: false });
  });

  it('reading not in Kanjium: no accent, warns about the reading', async () => {
    generateObject.mockResolvedValue({
      object: { ...aiResult, reading: 'あま' },
    });
    const res = await aiFill(body).expect(200);
    expect(res.body).toMatchObject({
      pitchAccent: null,
      pitchAccentSource: null,
      readingWarning: true,
    });
  });

  it('refetch that is not true or false returns 400', async () => {
    await http.post('/words/ai-fill?refetch=abc').send(body).expect(400);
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
