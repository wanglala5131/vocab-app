import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { App } from 'supertest/types.js';
import { Repository } from 'typeorm';

import { Word, WordLanguage } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';
import { withFakeEmbeddings } from './fake-embeddings.js';
import { signInAs, TEST_USER_ID, type SignedInAgent } from './sign-in.js';

type MeaningBody = { id: number; definition: string; isPinned: boolean };

describe('meaningsController (e2e)', () => {
  let app: INestApplication<App>;
  let http: SignedInAgent;
  let wordRepository: Repository<Word>;

  const createWord = async () => {
    const res = await http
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
    const moduleFixture: TestingModule = await withFakeEmbeddings(
      Test.createTestingModule({ imports: [AppModule] }),
    ).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    http = await signInAs(app, TEST_USER_ID);

    wordRepository = moduleFixture.get(getRepositoryToken(Word));
    await wordRepository.deleteAll();
  });

  // POST /words/:wordId/meanings

  it('/words/:wordId/meanings (POST) success: saves the meaning with its examples', async () => {
    const word = await createWord();

    const res = await http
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

    const resGet = await http.get(`/words/${word.id}`).expect(200);
    expect(resGet.body.meanings).toHaveLength(2);
  });

  it('/words/:wordId/meanings (POST) success: saves a part of speech from the list', async () => {
    const word = await createWord();

    const res = await http
      .post(`/words/${word.id}/meanings`)
      .send({ definition: 'rainy', partOfSpeech: 'na-adjective' })
      .expect(201);
    expect(res.body).toMatchObject({ partOfSpeech: 'na-adjective' });
  });

  it('/words/:wordId/meanings (POST) failure: part of speech not in the list returns 400', async () => {
    const word = await createWord();

    await http
      .post(`/words/${word.id}/meanings`)
      .send({ definition: 'rain', partOfSpeech: 'N' })
      .expect(400);
  });

  it('/words (POST) failure: part of speech not in the list in a nested meaning returns 400', async () => {
    await http
      .post('/words')
      .send({
        word: '雨',
        language: WordLanguage.Ja,
        meanings: [{ definition: 'rain', partOfSpeech: '名詞' }],
      })
      .expect(400);
  });

  it('/words/:wordId/meanings (POST) failure: word does not exist returns 404', async () => {
    await http
      .post('/words/999999/meanings')
      .send({ definition: 'rain' })
      .expect(404);
  });

  it('/words/:wordId/meanings (POST) failure: pinned meaning without examples returns 400 (pinned rule, case 2)', async () => {
    const word = await createWord();

    await http
      .post(`/words/${word.id}/meanings`)
      .send({ definition: 'rain', isPinned: true })
      .expect(400);
  });

  it('/words (POST) failure: pinned meaning without examples returns 400 (pinned rule, case 1)', async () => {
    await http
      .post('/words')
      .send({
        word: '雨',
        language: WordLanguage.Ja,
        meanings: [{ definition: 'rain', isPinned: true }],
      })
      .expect(400);

    const res = await http.get('/words').expect(200);
    expect(res.body).toEqual({ items: [], total: 0 });
  });

  // PATCH /meanings/:id

  it('/meanings/:id (PATCH) success: updates only the fields sent', async () => {
    const word = await createWord();
    const meaningId = word.meanings[0].id;

    const res = await http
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

    const res = await http.patch(`/meanings/${meaningId}`).send({}).expect(200);
    expect(res.body).toMatchObject({ id: meaningId, definition: 'rain' });
  });

  it('/meanings/:id (PATCH) success: unpin a pinned meaning (isPinned false is a value, not missing)', async () => {
    const word = await createWord();
    const created = await http
      .post(`/words/${word.id}/meanings`)
      .send({
        definition: 'rainy weather',
        isPinned: true,
        examples: [{ sentence: '雨が降る' }],
      })
      .expect(201);
    const meaningId = (created.body as MeaningBody).id;

    const res = await http
      .patch(`/meanings/${meaningId}`)
      .send({ isPinned: false })
      .expect(200);
    expect(res.body).toMatchObject({ id: meaningId, isPinned: false });
  });

  it('/meanings/:id (PATCH) failure: isPinned is not a boolean returns 400', async () => {
    const word = await createWord();

    await http
      .patch(`/meanings/${word.meanings[0].id}`)
      .send({ isPinned: 'yes' })
      .expect(400);
  });

  it.each(['definition', 'isPinned'])(
    '/meanings/:id (PATCH) failure: %s null returns 400',
    async (field) => {
      const word = await createWord();
      await http
        .patch(`/meanings/${word.meanings[0].id}`)
        .send({ [field]: null })
        .expect(400);
    },
  );

  it('/meanings/:id (PATCH) success: translation null clears it', async () => {
    const word = await createWord();
    const url = `/meanings/${word.meanings[0].id}`;
    await http.patch(url).send({ translation: '雨' }).expect(200);
    const res = await http.patch(url).send({ translation: null }).expect(200);
    expect(res.body.translation).toBeNull();
  });

  it.each(['isPinned', 'examples'])(
    '/words/:wordId/meanings (POST) failure: %s null returns 400',
    async (field) => {
      const word = await createWord();
      await http
        .post(`/words/${word.id}/meanings`)
        .send({ definition: 'rain', [field]: null })
        .expect(400);
    },
  );

  it('/meanings/:id (PATCH) failure: part of speech not in the list returns 400', async () => {
    const word = await createWord();

    await http
      .patch(`/meanings/${word.meanings[0].id}`)
      .send({ partOfSpeech: 'noun ' })
      .expect(400);
  });

  it('/meanings/:id (PATCH) failure: meaning does not exist returns 404', async () => {
    await http
      .patch('/meanings/999999')
      .send({ translation: '雨' })
      .expect(404);
  });

  // DELETE /meanings/:id

  it('/meanings/:id (DELETE) success: the meaning is gone from the word', async () => {
    const word = await createWord();

    await http.delete(`/meanings/${word.meanings[0].id}`).expect(204);

    const res = await http.get(`/words/${word.id}`).expect(200);
    expect(res.body.meanings).toEqual([]);
  });

  it('/meanings/:id (DELETE) failure: meaning does not exist returns 404', async () => {
    await http.delete('/meanings/999999').expect(404);
  });

  // Pinned rule cases 3 and 4 need the database in a given state first.
  it('/meanings/:id (PATCH) failure: pin a meaning that has no examples returns 409 (case 3)', async () => {
    const word = await createWord();
    const meaningId = word.meanings[0].id; // no example

    await http
      .patch(`/meanings/${meaningId}`)
      .send({ isPinned: true })
      .expect(409);

    const res = await http.get(`/words/${word.id}`).expect(200);
    const wordAfterPatch = res.body as { meanings: MeaningBody[] };
    expect(wordAfterPatch.meanings[0].isPinned).toBe(false);
  });

  it('/meanings/:id (PATCH) success: pin a meaning that has examples returns 200', async () => {
    const word = await createWord();
    const created = await http
      .post(`/words/${word.id}/meanings`)
      .send({
        definition: 'rainy weather',
        isPinned: false,
        examples: [{ sentence: '雨が降る' }],
      })
      .expect(201);
    const meaningId = (created.body as MeaningBody).id;

    const res = await http
      .patch(`/meanings/${meaningId}`)
      .send({ isPinned: true })
      .expect(200);
    expect(res.body.isPinned).toBe(true);
  });

  // 詞性要符合單字的語言（日文用日文清單、英文用英文清單）
  // 語言在 body 裡就能判斷 → 400；要查資料庫裡的單字才知道語言 → 409（跟置頂規則一樣）
  describe('part of speech must match the word language', () => {
    const createEnglishWord = async () => {
      const res = await http
        .post('/words')
        .send({
          word: 'rain',
          language: WordLanguage.En,
          meanings: [{ definition: 'water falling from clouds' }],
        })
        .expect(201);
      return res.body as { id: number; meanings: MeaningBody[] };
    };

    // POST /words：語言在 body 裡

    it('/words (POST) success: Japanese word with a Japanese-only part of speech', async () => {
      const res = await http
        .post('/words')
        .send({
          word: 'は',
          language: WordLanguage.Ja,
          meanings: [{ definition: 'topic marker', partOfSpeech: 'particle' }],
        })
        .expect(201);
      expect(res.body.meanings[0].partOfSpeech).toBe('particle');
    });

    it('/words (POST) failure: Japanese word with an English-only part of speech returns 400', async () => {
      await http
        .post('/words')
        .send({
          word: '雨',
          language: WordLanguage.Ja,
          meanings: [{ definition: 'rain', partOfSpeech: 'preposition' }],
        })
        .expect(400);
    });

    it('/words (POST) failure: English word with a Japanese-only part of speech returns 400', async () => {
      await http
        .post('/words')
        .send({
          word: 'in',
          language: WordLanguage.En,
          meanings: [{ definition: 'inside', partOfSpeech: 'particle' }],
        })
        .expect(400);
    });

    it('/words (POST) failure: only one bad meaning still rejects the whole word (nothing saved)', async () => {
      await http
        .post('/words')
        .send({
          word: '雨',
          language: WordLanguage.Ja,
          meanings: [
            { definition: 'rain', partOfSpeech: 'noun' },
            { definition: 'rainy', partOfSpeech: 'adjective' },
          ],
        })
        .expect(400);

      const res = await http.get('/words?language=ja').expect(200);
      expect(res.body.total).toBe(0);
    });

    // POST /words/:wordId/meanings：要查單字才知道語言

    it('/words/:wordId/meanings (POST) success: English word with an English-only part of speech', async () => {
      const word = await createEnglishWord();

      const res = await http
        .post(`/words/${word.id}/meanings`)
        .send({ definition: 'to rain', partOfSpeech: 'verb' })
        .expect(201);
      expect(res.body.partOfSpeech).toBe('verb');
    });

    it('/words/:wordId/meanings (POST) failure: Japanese word with an English-only part of speech returns 409', async () => {
      const word = await createWord();

      await http
        .post(`/words/${word.id}/meanings`)
        .send({ definition: 'rain', partOfSpeech: 'preposition' })
        .expect(409);
    });

    it('/words/:wordId/meanings (POST) failure: English word with a Japanese-only part of speech returns 409, nothing saved', async () => {
      const word = await createEnglishWord();

      await http
        .post(`/words/${word.id}/meanings`)
        .send({ definition: 'rain', partOfSpeech: 'na-adjective' })
        .expect(409);

      const res = await http.get(`/words/${word.id}`).expect(200);
      expect(res.body.meanings).toHaveLength(1);
    });

    // PATCH /meanings/:id：要查這個意思屬於哪個單字

    it('/meanings/:id (PATCH) success: Japanese word with a Japanese-only part of speech', async () => {
      const word = await createWord();

      const res = await http
        .patch(`/meanings/${word.meanings[0].id}`)
        .send({ partOfSpeech: 'i-adjective' })
        .expect(200);
      expect(res.body.partOfSpeech).toBe('i-adjective');
    });

    it('/meanings/:id (PATCH) failure: Japanese word with an English-only part of speech returns 409, not changed', async () => {
      const word = await createWord();
      const meaningId = word.meanings[0].id;

      await http
        .patch(`/meanings/${meaningId}`)
        .send({ partOfSpeech: 'pronoun' })
        .expect(409);

      const res = await http.get(`/words/${word.id}`).expect(200);
      expect(res.body.meanings[0].partOfSpeech).toBeNull();
    });

    it('/meanings/:id (PATCH) failure: English word with a Japanese-only part of speech returns 409', async () => {
      const word = await createEnglishWord();

      await http
        .patch(`/meanings/${word.meanings[0].id}`)
        .send({ partOfSpeech: 'adnominal' })
        .expect(409);
    });

    it('/meanings/:id (PATCH) success: changing other fields does not need a part of speech', async () => {
      const word = await createEnglishWord();

      await http
        .patch(`/meanings/${word.meanings[0].id}`)
        .send({ translation: '雨' })
        .expect(200);
    });
  });

  afterEach(async () => {
    await app.close();
  });
});
