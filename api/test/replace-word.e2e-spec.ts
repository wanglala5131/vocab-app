import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { App } from 'supertest/types.js';
import { Repository } from 'typeorm';

import { Word, WordLanguage } from '../src/words/entities/word.entity.js';
import { AppModule } from './../src/app.module.js';
import { fakeEmbeddingModel, withFakeEmbeddings } from './fake-embeddings.js';
import { signInAs, TEST_USER_ID, type SignedInAgent } from './sign-in.js';

describe('PUT /words/:id (e2e)', () => {
  let app: INestApplication<App>;
  let http: SignedInAgent;
  let embeddingModel: ReturnType<typeof fakeEmbeddingModel>;

  const createWord = async (body: object) =>
    (
      await http
        .post('/words')
        .send({ language: WordLanguage.En, ...body })
        .expect(201)
    ).body;
  const getWord = async (id: number) =>
    (await http.get(`/words/${id}`).expect(200)).body;

  beforeEach(async () => {
    embeddingModel = fakeEmbeddingModel();
    const moduleFixture: TestingModule = await withFakeEmbeddings(
      Test.createTestingModule({ imports: [AppModule] }),
      embeddingModel,
    ).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    http = await signInAs(app, TEST_USER_ID);
    await moduleFixture
      .get<Repository<Word>>(getRepositoryToken(Word))
      .deleteAll();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('word fields and links', () => {
    const base = { word: 'run', type: 'word', links: [], meanings: [] };

    it('replaces the word fields; optional fields not sent become null', async () => {
      const word = await createWord({
        word: 'rnu',
        phonetic: '/rʌn/',
        notes: 'old',
      });
      const res = await http
        .put(`/words/${word.id}`)
        .send({ ...base, notes: 'new' })
        .expect(200);
      expect(res.body).toMatchObject({
        id: word.id,
        word: 'run',
        notes: 'new',
        phonetic: null,
      });
    });

    it('links: updates the ones with an id, adds the ones without, deletes the ones not sent', async () => {
      const word = await createWord({
        word: 'run',
        links: [
          { title: 'keep', url: 'https://example.com/1' },
          { title: 'remove', url: 'https://example.com/2' },
        ],
      });
      const keptId = word.links[0].id;

      const res = await http
        .put(`/words/${word.id}`)
        .send({
          ...base,
          links: [
            { id: keptId, title: 'renamed', url: 'https://example.com/1' },
            { title: 'added', url: 'https://example.com/3' },
          ],
        })
        .expect(200);
      expect(res.body.links).toHaveLength(2);
      expect(res.body.links[0]).toMatchObject({ id: keptId, title: 'renamed' });
      expect(res.body.links[1]).toMatchObject({ title: 'added' });
    });

    it('links: an empty array deletes all of them', async () => {
      const word = await createWord({
        word: 'run',
        links: [{ title: 'remove', url: 'https://example.com' }],
      });
      const res = await http.put(`/words/${word.id}`).send(base).expect(200);
      expect(res.body.links).toEqual([]);
    });

    it("another word's link id: returns 404 and changes nothing in either word", async () => {
      const word = await createWord({
        word: 'rnu',
        links: [{ title: 'mine', url: 'https://example.com/1' }],
      });
      const other = await createWord({
        word: 'walk',
        links: [{ title: 'other', url: 'https://example.com/2' }],
      });
      const before = [await getWord(word.id), await getWord(other.id)];

      await http
        .put(`/words/${word.id}`)
        .send({
          ...base,
          links: [
            { id: other.links[0].id, title: 'x', url: 'https://example.com/x' },
          ],
        })
        .expect(404);
      expect([await getWord(word.id), await getWord(other.id)]).toEqual(before);
    });

    it('word does not exist: returns 404', async () => {
      await http.put('/words/999999').send(base).expect(404);
    });

    it('renaming to a word that already exists: returns 409', async () => {
      await createWord({ word: 'run' });
      const word = await createWord({ word: 'walk' });
      await http.put(`/words/${word.id}`).send(base).expect(409);
      expect((await getWord(word.id)).word).toBe('walk');
    });
  });

  describe('meanings and examples', () => {
    const base = { word: 'run', type: 'word', links: [] };
    const embeddedTexts = () =>
      embeddingModel.calls.flatMap((call) => call.values);

    /** 兩個意思，第一個有兩句例句 */
    const createRun = () =>
      createWord({
        word: 'run',
        meanings: [
          {
            definition: 'to move fast',
            translation: '跑',
            examples: [{ sentence: 'I run.' }, { sentence: 'Run!' }],
          },
          { definition: 'to manage' },
        ],
      });

    it('updates, adds and deletes meanings and examples in one request, keeping the ids', async () => {
      const word = await createRun();
      const [move] = word.meanings;

      const res = await http
        .put(`/words/${word.id}`)
        .send({
          ...base,
          meanings: [
            {
              id: move.id,
              definition: 'to move quickly',
              isPinned: true,
              examples: [
                { id: move.examples[0].id, sentence: 'I run every day.' },
                { sentence: 'She runs.', notes: 'new' },
              ],
            },
            {
              definition: 'to execute',
              isPinned: false,
              examples: [{ sentence: 'Run the program.' }],
            },
          ],
        })
        .expect(200);

      const { meanings } = res.body;
      expect(meanings).toHaveLength(2);
      expect(meanings[0]).toMatchObject({
        id: move.id,
        definition: 'to move quickly',
        translation: null,
        isPinned: true,
        examples: [
          { id: move.examples[0].id, sentence: 'I run every day.' },
          { sentence: 'She runs.', notes: 'new' },
        ],
      });
      expect(meanings[0].examples).toHaveLength(2);
      expect(meanings[1]).toMatchObject({
        definition: 'to execute',
        examples: [{ sentence: 'Run the program.' }],
      });
    });

    it('practices linked to a kept meaning stay', async () => {
      const word = await createRun();
      const [move] = word.meanings;
      await http
        .post('/practices')
        .send({ wordId: word.id, meaningId: move.id, sentence: 'I runs.' })
        .expect(201);

      await http
        .put(`/words/${word.id}`)
        .send({
          ...base,
          meanings: [
            { id: move.id, definition: 'x', isPinned: false, examples: [] },
          ],
        })
        .expect(200);
      const practices = await http
        .get(`/words/${word.id}/practices`)
        .expect(200);
      expect(practices.body).toHaveLength(1);
    });

    it.each([
      'meaning',
      'example of another meaning',
      'example in a new meaning',
    ])(
      'an id that does not belong (%s): returns 404 and changes nothing',
      async (kind) => {
        const word = await createRun();
        const other = await createWord({
          word: 'walk',
          meanings: [
            { definition: 'to go on foot', examples: [{ sentence: 'Walk.' }] },
          ],
        });
        const [move, manage] = word.meanings;
        const before = [await getWord(word.id), await getWord(other.id)];
        const fields = { definition: 'x', isPinned: false };
        const example = { id: move.examples[0].id, sentence: 'x' };

        const meanings = {
          meaning: [{ ...fields, id: other.meanings[0].id, examples: [] }],
          'example of another meaning': [
            { ...fields, id: manage.id, examples: [example] },
          ],
          'example in a new meaning': [{ ...fields, examples: [example] }],
        }[kind];
        await http
          .put(`/words/${word.id}`)
          .send({ ...base, word: 'changed', meanings })
          .expect(404);
        expect([await getWord(word.id), await getWord(other.id)]).toEqual(
          before,
        );
      },
    );

    it("part of speech not in the word's language: returns 409", async () => {
      const word = await createRun();
      await http
        .put(`/words/${word.id}`)
        .send({
          ...base,
          meanings: [
            {
              definition: 'x',
              partOfSpeech: 'particle',
              isPinned: false,
              examples: [],
            },
          ],
        })
        .expect(409);
    });

    it('embeds only new meanings and the ones whose text changed', async () => {
      const word = await createRun();
      const [move, manage] = word.meanings;
      const unchanged = {
        id: move.id,
        definition: move.definition,
        translation: move.translation,
        isPinned: false,
        examples: [],
      };
      embeddingModel.calls.length = 0;

      await http
        .put(`/words/${word.id}`)
        .send({
          ...base,
          meanings: [
            unchanged,
            {
              id: manage.id,
              definition: 'to lead',
              isPinned: false,
              examples: [],
            },
            { definition: 'to execute', isPinned: false, examples: [] },
          ],
        })
        .expect(200);
      expect(embeddedTexts()).toEqual(['run\nto lead', 'run\nto execute']);
    });

    it('renaming the word embeds every meaning again', async () => {
      const word = await createRun();
      embeddingModel.calls.length = 0;
      await http
        .put(`/words/${word.id}`)
        .send({
          ...base,
          word: 'sprint',
          meanings: word.meanings.map(
            (m: { id: number; definition: string }) => ({
              id: m.id,
              definition: m.definition,
              isPinned: false,
              examples: [],
            }),
          ),
        })
        .expect(200);
      expect(embeddedTexts()).toHaveLength(2);
    });
  });

  describe('body validation', () => {
    const base = { word: 'run', type: 'word', links: [], meanings: [] };
    const link = { title: 'a', url: 'https://example.com' };
    const meaning = { definition: 'a', isPinned: false, examples: [] };

    it.each([
      ['links missing', { links: undefined }],
      ['meanings missing', { meanings: undefined }],
      ['type missing', { type: undefined }],
      ['language sent', { language: 'ja' }],
      ['link id null', { links: [{ ...link, id: null }] }],
      [
        'same link id twice',
        {
          links: [
            { ...link, id: 1 },
            { ...link, id: 1 },
          ],
        },
      ],
      ['examples missing', { meanings: [{ ...meaning, examples: undefined }] }],
      [
        'pinned without examples',
        { meanings: [{ ...meaning, isPinned: true }] },
      ],
    ])('%s: returns 400', async (_name, change) => {
      const word = await createWord({ word: 'run' });
      await http
        .put(`/words/${word.id}`)
        .send({ ...base, ...change })
        .expect(400);
    });
  });
});
