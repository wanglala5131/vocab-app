import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { App } from 'supertest/types.js';
import { Repository } from 'typeorm';

import { JaPitchAccent } from '../src/words/entities/ja-pitch-accent.entity.js';
import {
  Word,
  WordLanguage,
  WordType,
} from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';
import { withFakeEmbeddings } from './fake-embeddings.js';
import { signInAs, TEST_USER_ID, type SignedInAgent } from './sign-in.js';

const createWordDto = { word: '雨', language: WordLanguage.Ja };
const createWordEnDto = { word: 'rain', language: WordLanguage.En };

const createFullWordDto = {
  word: '霧',
  language: WordLanguage.Ja,
  meanings: [
    { definition: 'mist' },
    {
      definition: 'fog',
      isPinned: true,
      collocations: '霧が出る, 霧が晴れる',
      examples: [
        { sentence: '霧が出る' },
        { sentence: '霧が晴れる', notes: '晴れる＝散去' },
      ],
    },
  ],
  links: [{ title: 'jisho', url: 'https://jisho.org/search/霧' }],
};

describe('wordsController (e2e)', () => {
  let app: INestApplication<App>;
  let http: SignedInAgent;
  let wordRepository: Repository<Word>;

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

  it('/words (GET) success and return 200', async () => {
    const res = await http.get('/words').expect(200);
    expect(res.body).toEqual({ items: [], total: 0 });
  });

  describe('/words?language= (GET) filter by language', () => {
    beforeEach(async () => {
      await http.post('/words').send(createWordDto).expect(201);
      await http.post('/words').send(createWordEnDto).expect(201);
    });

    it('language=ja: returns only Japanese words', async () => {
      const res = await http
        .get(`/words?language=${WordLanguage.Ja}`)
        .expect(200);
      const languages = res.body.items.map((item: Word) => item.language);
      expect(languages).toEqual([WordLanguage.Ja]);
    });

    it('language=en: returns only English words', async () => {
      const res = await http
        .get(`/words?language=${WordLanguage.En}`)
        .expect(200);

      const languages = res.body.items.map((item: Word) => item.language);
      expect(languages).toEqual([WordLanguage.En]);
    });

    it('no language: returns words of every language', async () => {
      const res = await http.get('/words').expect(200);
      const languages = res.body.items.map((item: Word) => item.language);
      expect(languages).toContain(WordLanguage.Ja);
      expect(languages).toContain(WordLanguage.En);
    });

    it('language=fr: returns 400', async () => {
      await http.get('/words?language=fr').expect(400);
    });

    it('unknown query field: returns 400', async () => {
      await http.get('/words?lang=fr').expect(400);
    });
  });

  describe('/words?learned= (GET) filter by learned', () => {
    beforeEach(async () => {
      for (const word of ['一', '二', '三']) {
        const res = await http
          .post('/words')
          .send({ word, language: WordLanguage.Ja })
          .expect(201);
        if (word === '二') {
          await http
            .patch(`/words/${res.body.id}`)
            .send({ isLearned: true })
            .expect(200);
        }
      }
    });

    it.each([
      ['&learned=true', ['二']],
      ['&learned=false', ['三', '一']],
      ['', ['三', '二', '一']],
    ])('language=ja%s: returns %s', async (query, expected) => {
      const res = await http.get(`/words?language=ja${query}`).expect(200);
      expect(res.body.items.map((item: Word) => item.word)).toEqual(expected);
      expect(res.body.total).toBe(expected.length);
    });

    it.each(['yes', '1', ''])('learned=%s: returns 400', async (value) => {
      await http.get(`/words?learned=${value}`).expect(400);
    });
  });

  describe('/words (GET) pagination', () => {
    const words = ['一', '二', '三', '四', '五'];
    const list = (query: string) => http.get(`/words?language=ja&${query}`);

    beforeEach(async () => {
      // 一個一個存，created_at 才有先後
      for (const word of words) {
        await http
          .post('/words')
          .send({ word, language: WordLanguage.Ja })
          .expect(201);
      }
    });

    it('newest first, pages do not overlap, total is every word', async () => {
      const first = await list('page=1&pageSize=2').expect(200);
      const second = await list('page=2&pageSize=2').expect(200);
      const last = await list('page=3&pageSize=2').expect(200);

      const names = (res: { body: { items: Word[] } }) =>
        res.body.items.map((item) => item.word);
      expect(names(first)).toEqual(['五', '四']);
      expect(names(second)).toEqual(['三', '二']);
      expect(names(last)).toEqual(['一']);
      expect(first.body.total).toBe(5);
      expect(last.body.total).toBe(5);
    });

    it('same created_at: newer id first', async () => {
      await wordRepository.update(
        { language: WordLanguage.Ja },
        { createdAt: new Date('2026-12-01') },
      );
      const res = await list('pageSize=5').expect(200);
      expect(res.body.items.map((item: Word) => item.word)).toEqual([
        '五',
        '四',
        '三',
        '二',
        '一',
      ]);
    });

    it('no page or pageSize: first page of 20', async () => {
      const res = await list('').expect(200);
      expect(res.body.items).toHaveLength(5);
    });

    it('past the last page: empty items, total still counted', async () => {
      const res = await list('page=9&pageSize=2').expect(200);
      expect(res.body).toEqual({ items: [], total: 5 });
    });

    it.each(['page=0', 'page=1.5', 'pageSize=0', 'pageSize=101', 'page=abc'])(
      '%s: returns 400',
      async (query) => {
        await list(query).expect(400);
      },
    );
  });

  describe('/words/random (GET)', () => {
    const jaWords = [
      '一',
      '二',
      '三',
      '四',
      '五',
      '六',
      '七',
      '八',
      '九',
      '十',
    ];

    beforeEach(async () => {
      for (const word of jaWords) {
        await http
          .post('/words')
          .send({ word, language: WordLanguage.Ja })
          .expect(201);
      }
      await http.post('/words').send(createWordEnDto).expect(201);
    });

    it('no count: returns 5 words', async () => {
      const res = await http
        .get(`/words/random?language=${WordLanguage.Ja}`)
        .expect(200);
      expect(res.body).toHaveLength(5);
    });

    it('count=3: returns 3 different words, all in that language', async () => {
      const res = await http
        .get(`/words/random?language=${WordLanguage.Ja}&count=3`)
        .expect(200);
      const words = res.body.map((item: Word) => item.word);
      expect(words).toHaveLength(3);
      expect(new Set(words).size).toBe(3);
      for (const word of words) {
        expect(jaWords).toContain(word);
      }
    });

    it('fewer words than count: returns all of them', async () => {
      const res = await http
        .get(`/words/random?language=${WordLanguage.En}&count=5`)
        .expect(200);
      const words = res.body.map((item: Word) => item.word);
      expect(words).toEqual([createWordEnDto.word]);
    });

    it('each word comes with all of its meanings and examples, and count is still the number of words', async () => {
      // 一個字有 3 個意思。如果是 JOIN 之後才 LIMIT，3 個意思會佔掉 3 列，抽到的字會變少
      await http
        .post('/words')
        .send({
          word: 'run',
          language: WordLanguage.En,
          meanings: [
            { definition: 'to move fast' },
            { definition: 'to manage' },
            {
              definition: 'a period of time',
              isPinned: true,
              examples: [{ sentence: 'a run of good luck' }],
            },
          ],
        })
        .expect(201);

      const res = await http
        .get(`/words/random?language=${WordLanguage.En}&count=2`)
        .expect(200);
      expect(res.body).toHaveLength(2);
      const run = res.body.find((item: Word) => item.word === 'run');
      expect(run.meanings).toHaveLength(3);
      // 置頂的排第一個，例句跟著意思
      expect(run.meanings[0]).toMatchObject({
        definition: 'a period of time',
        examples: [{ sentence: 'a run of good luck' }],
      });
    });

    it('skips learned words, and picks them again when unmarked', async () => {
      const list = await http
        .get(`/words?language=${WordLanguage.Ja}`)
        .expect(200);
      const learned: Word = list.body.items[0];
      const randomWords = async () => {
        const res = await http
          .get(`/words/random?language=${WordLanguage.Ja}&count=50`)
          .expect(200);
        return res.body.map((item: Word) => item.word);
      };

      await http
        .patch(`/words/${learned.id}`)
        .send({ isLearned: true })
        .expect(200);
      const picked = await randomWords();
      expect(picked).toHaveLength(jaWords.length - 1);
      expect(picked).not.toContain(learned.word);

      await http
        .patch(`/words/${learned.id}`)
        .send({ isLearned: false })
        .expect(200);
      expect(await randomWords()).toHaveLength(jaWords.length);
    });

    it('order changes between requests', async () => {
      // 10 個字全部抽出來，跑 5 次。真的是隨機的話，5 次順序全部一樣的機率
      // 是 (1/10!)^4，幾乎不可能。所以只要出現 2 種以上的順序就算通過
      const orders = new Set<string>();
      for (let i = 0; i < 5; i++) {
        const res = await http
          .get(`/words/random?language=${WordLanguage.Ja}&count=10`)
          .expect(200);
        orders.add(res.body.map((item: Word) => item.word).join(','));
      }
      expect(orders.size).toBeGreaterThan(1);
    });

    describe('type filter', () => {
      // beforeEach 建的 10 個日文字都是預設的 word，這裡再加片語和文法各一個
      beforeEach(async () => {
        await http
          .post('/words')
          .send({
            word: '猫の手も借りたい',
            language: WordLanguage.Ja,
            type: WordType.Phrase,
          })
          .expect(201);
        await http
          .post('/words')
          .send({
            word: '〜ている',
            language: WordLanguage.Ja,
            type: WordType.Grammar,
          })
          .expect(201);
      });

      it('one type (a string in the URL): returns only that type', async () => {
        const res = await http
          .get(
            `/words/random?language=${WordLanguage.Ja}&count=50&type=${WordType.Grammar}`,
          )
          .expect(200);
        expect(res.body.map((item: Word) => item.word)).toEqual(['〜ている']);
      });

      it('two types (an array in the URL): returns both types and nothing else', async () => {
        const res = await http
          .get(
            `/words/random?language=${WordLanguage.Ja}&count=50` +
              `&type=${WordType.Phrase}&type=${WordType.Grammar}`,
          )
          .expect(200);
        const words = res.body.map((item: Word) => item.word).sort();
        expect(words).toEqual(['〜ている', '猫の手も借りたい'].sort());
      });

      it('no type: picks from every type', async () => {
        const res = await http
          .get(`/words/random?language=${WordLanguage.Ja}&count=50`)
          .expect(200);
        // 10 個 word ＋ 片語 ＋ 文法
        expect(res.body).toHaveLength(12);
      });

      it('unknown type: returns 400', async () => {
        await http
          .get(`/words/random?language=${WordLanguage.Ja}&type=idiom`)
          .expect(400);
      });

      it('one valid and one unknown type: returns 400', async () => {
        await http
          .get(
            `/words/random?language=${WordLanguage.Ja}&type=${WordType.Word}&type=idiom`,
          )
          .expect(400);
      });
    });

    it.each([
      ['no language', ''],
      ['count=0', `language=${WordLanguage.Ja}&count=0`],
      ['count=51', `language=${WordLanguage.Ja}&count=51`],
      ['count=abc', `language=${WordLanguage.Ja}&count=abc`],
      ['count=2.5', `language=${WordLanguage.Ja}&count=2.5`],
    ])('%s: returns 400', async (_, query) => {
      await http.get(`/words/random?${query}`).expect(400);
    });
  });

  it('/words (POST) success and return 200', async () => {
    const res = await http.post('/words').send(createWordDto).expect(201);
    const data = res.body;
    expect(data).toHaveProperty('id');
    expect(data).toMatchObject(createWordDto);
  });

  it('/words (POST) without meanings and links: returns empty arrays', async () => {
    const res = await http.post('/words').send(createWordDto).expect(201);
    expect(res.body.meanings).toEqual([]);
    expect(res.body.links).toEqual([]);
  });

  it('/words (POST) with meanings, examples and links: saves all, pinned meaning first', async () => {
    const res = await http.post('/words').send(createFullWordDto).expect(201);
    const data = res.body;

    expect(data.meanings).toHaveLength(2);
    expect(data.meanings[0]).toMatchObject({
      definition: 'fog',
      isPinned: true,
      collocations: '霧が出る, 霧が晴れる',
    });
    expect(data.meanings[1]).toMatchObject({
      definition: 'mist',
      isPinned: false,
      collocations: null,
      examples: [],
    });

    expect(
      data.meanings[0].examples.map((e: { sentence: string }) => e.sentence),
    ).toEqual(['霧が出る', '霧が晴れる']);

    expect(data.links).toMatchObject(createFullWordDto.links);

    const resGet = await http.get(`/words/${data.id}`).expect(200);
    expect(resGet.body).toEqual({ ...data, kanjiumAccent: null });
  });

  it('/words (POST) failure and return error: nested data wrong format', async () => {
    await http
      .post('/words')
      .send({
        ...createFullWordDto,
        meanings: [{ definition: 'fog', examples: [{ sentence: '' }] }],
      })
      .expect(400);

    const res = await http.get('/words').expect(200);
    expect(res.body).toEqual({ items: [], total: 0 });
  });

  it('/words (POST) pitch accent is saved as text, several allowed', async () => {
    const res = await http
      .post('/words')
      .send({ word: '一', language: 'ja', reading: 'ひと', pitchAccent: '0,2' })
      .expect(201);
    expect(res.body.pitchAccent).toBe('0,2');
  });

  it('/words (POST) pitch accent as a number: returns 400', async () => {
    await http
      .post('/words')
      .send({ word: '雨', language: 'ja', pitchAccent: 1 })
      .expect(400);
  });

  it('/words (POST) failure and return error: language wrong format', async () => {
    await http.post('/words').send({ word: '雨', language: 'fr' }).expect(400);
  });

  describe('type', () => {
    it('POST without type: saved as word', async () => {
      const res = await http.post('/words').send(createWordDto).expect(201);
      expect(res.body.type).toBe(WordType.Word);
    });

    it('POST with type grammar: saved as grammar', async () => {
      const res = await http
        .post('/words')
        .send({
          word: '〜てしまう',
          language: WordLanguage.Ja,
          type: WordType.Grammar,
        })
        .expect(201);
      expect(res.body.type).toBe(WordType.Grammar);
    });

    it('POST with an unknown type: returns 400', async () => {
      await http
        .post('/words')
        .send({ ...createWordDto, type: 'noun' })
        .expect(400);
    });

    it('PATCH type: changes only the type', async () => {
      const res = await http.post('/words').send(createWordDto).expect(201);

      const patched = await http
        .patch(`/words/${res.body.id}`)
        .send({ type: WordType.Phrase })
        .expect(200);
      expect(patched.body.type).toBe(WordType.Phrase);
      expect(patched.body.word).toBe(createWordDto.word);
    });
  });

  it('/words (POST) failure and return error: id wrong format', async () => {
    await http
      .post('/words')
      .send({ word: '雨', language: WordLanguage.Ja, id: 999 })
      .expect(400);
  });

  it('/words/:id (GET) success and return 200', async () => {
    const resPost = await http.post('/words').send(createWordDto).expect(201);
    const data = resPost.body;
    const res = await http.get(`/words/${data.id}`).expect(200);
    expect(res.body).toEqual({ ...data, kanjiumAccent: null });
  });

  describe('/words/:id (GET) kanjiumAccent', () => {
    beforeEach(async () => {
      const accents = app.get<Repository<JaPitchAccent>>(
        getRepositoryToken(JaPitchAccent),
      );
      await accents.deleteAll();
      await accents.insert([
        { word: '雪', reading: 'ゆき', accent: '2' },
        { word: 'ああ', reading: '', accent: '0' },
      ]);
    });

    const createAndGet = async (word: object) => {
      const { body } = await http.post('/words').send(word).expect(201);
      const res = await http.get(`/words/${body.id}`).expect(200);
      return res.body as Record<string, unknown>;
    };

    it('Japanese: returns the Kanjium accent next to the saved one', async () => {
      const word = await createAndGet({
        word: '雪',
        language: WordLanguage.Ja,
        reading: 'ゆき',
        pitchAccent: '0',
      });
      expect(word).toMatchObject({ pitchAccent: '0', kanjiumAccent: '2' });
    });

    it('kana-only word without a reading: found with the empty reading', async () => {
      const word = await createAndGet({
        word: 'ああ',
        language: WordLanguage.Ja,
      });
      expect(word.kanjiumAccent).toBe('0');
    });

    it('not in Kanjium, or English: null', async () => {
      const wrongReading = await createAndGet({
        word: '雪',
        language: WordLanguage.Ja,
        reading: 'せつ',
      });
      expect(wrongReading.kanjiumAccent).toBeNull();
      const english = await createAndGet(createWordEnDto);
      expect(english.kanjiumAccent).toBeNull();
    });
  });

  it('/words/:id  (GET) failure and return error: id is string', async () => {
    await http.get(`/words/abc`).expect(400);
  });

  it('/words/:id  (GET) failure and return error: id is not existed', async () => {
    await http.get(`/words/9999999999999`).expect(404);
  });

  it('/words/:id (DELETE) success and deleted item is not existed', async () => {
    const resPost = await http.post('/words').send(createWordDto).expect(201);
    const data = resPost.body;
    const res = await http.get(`/words/${data.id}`).expect(200);
    expect(res.body).toEqual({ ...data, kanjiumAccent: null });
    await http.delete(`/words/${data.id}`).expect(204);
    await http.get(`/words/${data.id}`).expect(404);
  });

  it('/words/:id  (DELETE) failure and return error: id is string', async () => {
    await http.delete(`/words/abc`).expect(400);
  });

  it('/words/:id  (DELETE) failure and return error: id is not existed', async () => {
    await http.delete(`/words/9999999999999`).expect(404);
  });

  // PATCH /words/:id

  it('/words/:id (PATCH) success: updates only the fields sent (notes changes, word stays)', async () => {
    const res = await http.post('/words').send(createWordDto).expect(201);
    const word = res.body;

    const notes = 'notes';
    expect(word.notes).toBeNull();
    const wordResAfterPatch = await http
      .patch(`/words/${word.id}`)
      .send({ notes })
      .expect(200);
    const wordAfterPatch = wordResAfterPatch.body;
    expect(wordAfterPatch.word).toBe(createWordDto.word);
    expect(wordAfterPatch.notes).toBe(notes);
  });

  it('/words/:id (PATCH) isLearned: false for a new word, can be set to true', async () => {
    const res = await http.post('/words').send(createWordDto).expect(201);
    expect(res.body.isLearned).toBe(false);

    const patched = await http
      .patch(`/words/${res.body.id}`)
      .send({ isLearned: true })
      .expect(200);
    expect(patched.body).toEqual({ ...res.body, isLearned: true });
  });

  it.each([null, 'yes', 1])(
    '/words/:id (PATCH) failure: isLearned %s returns 400',
    async (isLearned) => {
      const res = await http.post('/words').send(createWordDto).expect(201);
      await http.patch(`/words/${res.body.id}`).send({ isLearned }).expect(400);
    },
  );

  it.each(['word', 'language', 'type'])(
    '/words/:id (PATCH) failure: %s null returns 400, and the word is not changed',
    async (field) => {
      const res = await http.post('/words').send(createWordDto).expect(201);
      await http
        .patch(`/words/${res.body.id}`)
        .send({ [field]: null })
        .expect(400);
      const after = await http.get(`/words/${res.body.id}`).expect(200);
      expect(after.body).toEqual({ ...res.body, kanjiumAccent: null });
    },
  );

  it('/words/:id (PATCH) success: notes null clears the notes', async () => {
    const res = await http
      .post('/words')
      .send({ ...createWordDto, notes: 'notes' })
      .expect(201);
    const patched = await http
      .patch(`/words/${res.body.id}`)
      .send({ notes: null })
      .expect(200);
    expect(patched.body.notes).toBeNull();
  });

  it.each(['type', 'meanings', 'links'])(
    '/words (POST) failure: %s null returns 400',
    async (field) => {
      await http
        .post('/words')
        .send({ ...createWordDto, [field]: null })
        .expect(400);
    },
  );

  it('/words/:id (PATCH) success: empty body returns the word unchanged', async () => {
    const res = await http.post('/words').send(createWordDto).expect(201);
    const word = res.body;

    const wordResAfterPatch = await http
      .patch(`/words/${word.id}`)
      .send({})
      .expect(200);
    const wordAfterPatch = wordResAfterPatch.body;
    expect(wordAfterPatch).toEqual(word);
  });

  it('/words/:id (PATCH) failure: changing to a word this user already has returns 409, and the word is not changed', async () => {
    await http
      .post('/words')
      .send({ word: '雨', language: WordLanguage.Ja })
      .expect(201);
    const wordRes = await http
      .post('/words')
      .send({ word: '雪', language: WordLanguage.Ja })
      .expect(201);
    const word = wordRes.body;

    await http.patch(`/words/${word.id}`).send({ word: '雨' }).expect(409);
    const wordResAfterPatch = await http.get(`/words/${word.id}`).expect(200);
    const wordAfterPatch = wordResAfterPatch.body;
    expect(wordAfterPatch.word).toBe('雪');
  });

  it('/words/:id (PATCH) failure: word does not exist returns 404', async () => {
    await http.patch('/words/9999').send({ word: '雨' }).expect(404);
  });

  it('/words/:id (PATCH) failure: body with meanings returns 400 (meanings have their own API)', async () => {
    const wordRes = await http
      .post('/words')
      .send({ word: '雪', language: WordLanguage.Ja })
      .expect(201);
    const word = wordRes.body;

    await http
      .patch(`/words/${word.id}`)
      .send({ meanings: [{ definition: 'fog' }] })
      .expect(400);
  });

  afterEach(async () => {
    await app.close();
  });
});
