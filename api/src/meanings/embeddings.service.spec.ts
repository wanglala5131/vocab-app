import { Meaning, Word } from '../words/entities/word.entity.js';
import { toEmbeddingText } from './embeddings.service.js';

const meaningOf = (word: Partial<Word>, fields: Partial<Meaning>): Meaning =>
  ({
    translation: null,
    synonyms: null,
    ...fields,
    word: { reading: null, ...word },
  }) as Meaning;

describe('toEmbeddingText', () => {
  it('English: word, definition, translation, synonyms, one per line', () => {
    expect(
      toEmbeddingText(
        meaningOf(
          { word: 'run' },
          {
            definition: 'to manage a business',
            translation: '經營',
            synonyms: 'manage, operate',
          },
        ),
      ),
    ).toBe('run\nto manage a business\n經營\nmanage, operate');
  });

  it('Japanese: the reading comes right after the word', () => {
    expect(
      toEmbeddingText(
        meaningOf(
          { word: '雨', reading: 'あめ' },
          { definition: '空から降る水' },
        ),
      ),
    ).toBe('雨\nあめ\n空から降る水');
  });

  it('skips empty strings as well as null', () => {
    expect(
      toEmbeddingText(
        meaningOf(
          { word: 'run', reading: '' },
          { definition: 'to move fast', translation: '', synonyms: null },
        ),
      ),
    ).toBe('run\nto move fast');
  });
});
