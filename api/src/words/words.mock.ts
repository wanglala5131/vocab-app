import { Word, WordLanguage } from './entities/word.entity.js';

export const mockWords: Word[] = [
  {
    id: 1,
    word: '雨',
    language: WordLanguage.Ja,
    phonetic: null,
    reading: 'あめ',
    pitchAccent: 1,
    jlptLevel: null,
    conjugation: null,
    notes: null,
    createdAt: new Date('2026-12-07T00:00:00Z'),
    userId: 5,
    meanings: [],
    links: [],
  },
  {
    id: 2,
    word: 'rain',
    language: WordLanguage.En,
    phonetic: '/reɪn/',
    reading: null,
    pitchAccent: null,
    jlptLevel: null,
    conjugation: null,
    notes: null,
    createdAt: new Date('2026-12-07T00:00:00Z'),
    userId: 5,
    meanings: [],
    links: [],
  },
];
