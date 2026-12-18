import { AiModelError, AiOutputError, type AiService } from '@nestjs/ai';
import { Logger } from '@nestjs/common';
import { ResilienceTimeoutError } from '@nestjs/resilience';

import { APICallError } from 'ai';
import type { Repository } from 'typeorm';

import { AiFillService, clearUnusedFields } from './ai-fill.service.js';
import type { AiFill } from './entities/ai-fill.entity.js';
import { WordLanguage, WordType } from './entities/word.entity.js';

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
      examples: [{ sentence: '本を読んでいる。' }],
    },
  ],
};

describe('clearUnusedFields', () => {
  it('grammar: clears reading, phonetic, conjugation and part of speech', () => {
    expect(clearUnusedFields(WordType.Grammar, result)).toEqual({
      ...result,
      phonetic: null,
      reading: null,
      conjugation: null,
      meanings: [{ ...result.meanings[0], partOfSpeech: null }],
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
  const serviceWith = (generateObject: () => Promise<unknown>) =>
    new AiFillService(
      { generateObject } as unknown as AiService,
      repository as unknown as Repository<AiFill>,
    );

  beforeEach(() => {
    repository.findOne.mockReset().mockResolvedValue(null);
    repository.upsert.mockReset().mockResolvedValue(undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the request fields together with the AI result', async () => {
    const service = serviceWith(() => Promise.resolve({ object: result }));
    await expect(service.fill(body)).resolves.toEqual({ ...body, ...result });
    expect(repository.upsert).toHaveBeenCalledWith({ ...body, result }, [
      'word',
      'language',
      'type',
    ]);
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
    await expect(service.fill(body)).resolves.toEqual({ ...body, ...result });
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
    });
    expect(generateObject).toHaveBeenCalledTimes(1);
  });

  it('saving the cache fails: still returns the AI result', async () => {
    repository.upsert.mockRejectedValue(new Error('connection lost'));
    const service = serviceWith(() => Promise.resolve({ object: result }));
    await expect(service.fill(body)).resolves.toEqual({ ...body, ...result });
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
