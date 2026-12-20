import { AiModelError, AiOutputError, type AiService } from '@nestjs/ai';
import { Logger } from '@nestjs/common';
import { ResilienceTimeoutError } from '@nestjs/resilience';

import { APICallError } from 'ai';
import type { Repository } from 'typeorm';

import {
  AI_FILL_VERSION,
  AiFillService,
  clearUnusedFields,
} from './ai-fill.service.js';
import type { AiFill } from './entities/ai-fill.entity.js';
import type { JaPitchAccent } from './entities/ja-pitch-accent.entity.js';
import { WordLanguage, WordType } from './entities/word.entity.js';
import { PitchAccentsService } from './pitch-accents.service.js';

const result = {
  phonetic: '/x/',
  reading: 'ている',
  conjugation: 'ていて',
  notes: '接續：動詞て形＋いる',
  meanings: [
    {
      partOfSpeech: 'verb' as const,
      definition: '動作が進行中であることを表す',
      synonyms: null,
      antonyms: null,
      collocations: '本を読んでいる',
      examples: [{ sentence: '本を読んでいる。' }],
    },
  ],
};

describe('clearUnusedFields', () => {
  it('grammar: clears reading, phonetic, conjugation, part of speech and collocations', () => {
    expect(clearUnusedFields(WordType.Grammar, result)).toEqual({
      ...result,
      phonetic: null,
      reading: null,
      conjugation: null,
      meanings: [
        { ...result.meanings[0], partOfSpeech: null, collocations: null },
      ],
    });
  });
  it('phrase: clears only conjugation', () => {
    expect(clearUnusedFields(WordType.Phrase, result)).toEqual({
      ...result,
      conjugation: null,
    });
  });
  it('word: keeps everything', () => {
    expect(clearUnusedFields(WordType.Word, result)).toEqual(result);
  });
});

describe('AiFillService.fill', () => {
  const body = { word: '雨', language: WordLanguage.Ja, type: WordType.Word };

  const googleError = (statusCode?: number) =>
    new APICallError({
      message: 'google error',
      url: 'https://example.com',
      requestBodyValues: {},
      statusCode,
    });
  const modelError = (error: unknown) =>
    new AiModelError([
      { model: { provider: 'google', modelId: 'test' }, attempt: 1, error },
    ]);
  const repository = { findOne: vi.fn(), upsert: vi.fn() };
  const pitchAccentRepository = { findOne: vi.fn() };
  const serviceWith = (generateObject: () => Promise<unknown>) =>
    new AiFillService(
      { generateObject } as unknown as AiService,
      new PitchAccentsService(
        pitchAccentRepository as unknown as Repository<JaPitchAccent>,
      ),
      repository as unknown as Repository<AiFill>,
    );

  beforeEach(() => {
    repository.findOne.mockReset().mockResolvedValue(null);
    repository.upsert.mockReset().mockResolvedValue(undefined);
    pitchAccentRepository.findOne.mockReset().mockResolvedValue(null);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // body 是日文單字「雨」，假的重音資料預設查不到 → 標示讀音可能有誤
  const noAccent = {
    pitchAccent: null,
    pitchAccentSource: null,
    readingWarning: true,
  };

  it('returns the request fields together with the AI result', async () => {
    const service = serviceWith(() => Promise.resolve({ object: result }));
    await expect(service.fill(body)).resolves.toEqual({
      ...body,
      ...result,
      ...noAccent,
    });
    expect(repository.findOne).toHaveBeenCalledWith({
      where: { ...body, version: AI_FILL_VERSION },
    });
    expect(repository.upsert).toHaveBeenCalledWith(
      { ...body, result, version: AI_FILL_VERSION },
      ['word', 'language', 'type'],
    );
  });

  it('cached: returns the saved result without asking AI', async () => {
    repository.findOne.mockResolvedValue({
      id: 1,
      ...body,
      result,
      createdAt: new Date(),
    });
    const generateObject = vi.fn();
    const service = serviceWith(generateObject);
    await expect(service.fill(body)).resolves.toEqual({
      ...body,
      ...result,
      ...noAccent,
    });
    expect(generateObject).not.toHaveBeenCalled();
  });

  it('refetch: asks AI even when cached', async () => {
    repository.findOne.mockResolvedValue({
      ...body,
      result: { ...result, notes: 'old' },
    });
    const generateObject = vi.fn().mockResolvedValue({ object: result });
    const service = serviceWith(generateObject);
    await expect(service.fill(body, true)).resolves.toEqual({
      ...body,
      ...result,
      ...noAccent,
    });
    expect(generateObject).toHaveBeenCalledTimes(1);
  });

  it('saving the cache fails: still returns the AI result', async () => {
    repository.upsert.mockRejectedValue(new Error('connection lost'));
    const service = serviceWith(() => Promise.resolve({ object: result }));
    await expect(service.fill(body)).resolves.toEqual({
      ...body,
      ...result,
      ...noAccent,
    });
  });

  describe('pitch accent', () => {
    const fillWith = (request: typeof body, reading: string | null) =>
      serviceWith(() =>
        Promise.resolve({ object: { ...result, reading } }),
      ).fill(request);

    it('found: fills the accent from Kanjium, no warning', async () => {
      pitchAccentRepository.findOne.mockResolvedValue({
        word: '雨',
        reading: 'あめ',
        accent: '1',
      });
      await expect(fillWith(body, 'あめ')).resolves.toMatchObject({
        pitchAccent: '1',
        pitchAccentSource: 'kanjium',
        readingWarning: false,
      });
      expect(pitchAccentRepository.findOne).toHaveBeenCalledWith({
        where: { word: '雨', reading: 'あめ' },
      });
    });

    it('not found: warns that the reading may be wrong', async () => {
      await expect(fillWith(body, 'あま')).resolves.toMatchObject(noAccent);
    });

    it('kana-only word: looks it up with an empty reading', async () => {
      await fillWith({ ...body, word: 'ああ' }, 'ああ');
      expect(pitchAccentRepository.findOne).toHaveBeenCalledWith({
        where: { word: 'ああ', reading: '' },
      });
    });

    it.each([
      ['English', { ...body, word: 'rain', language: WordLanguage.En }],
      ['a Japanese phrase', { ...body, type: WordType.Phrase }],
      ['Japanese grammar', { ...body, type: WordType.Grammar }],
    ])('%s: not looked up, no warning', async (_name, request) => {
      await expect(fillWith(request, null)).resolves.toMatchObject({
        pitchAccent: null,
        pitchAccentSource: null,
        readingWarning: false,
      });
      expect(pitchAccentRepository.findOne).not.toHaveBeenCalled();
    });
  });

  it.each([
    ['quota exceeded', modelError(googleError(429)), 429],
    ['Google returns 503', modelError(googleError(503)), 503],
    ['Google returns 500', modelError(googleError(500)), 503],
    ['no response from Google', modelError(googleError()), 503],
    ['timeout', modelError(new ResilienceTimeoutError(20_000, 'timeout')), 503],
    ['invalid answer', new AiOutputError('bad', '{}'), 502],
  ])('%s: responds with the matching status', async (_name, error, status) => {
    const service = serviceWith(() => Promise.reject(error));
    await expect(service.fill(body)).rejects.toMatchObject({ status });
    expect(repository.upsert).not.toHaveBeenCalled();
  });

  it('rethrows errors it does not recognize, such as a wrong API key', async () => {
    const error = modelError(googleError(400));
    const service = serviceWith(() => Promise.reject(error));
    await expect(service.fill(body)).rejects.toBe(error);
  });
});
