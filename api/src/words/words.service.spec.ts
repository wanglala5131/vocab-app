import { AuthenticationContext } from '@nestjs/authentication';
import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { DataSource, QueryFailedError } from 'typeorm';

import { EmbeddingsService } from '../meanings/embeddings.service.js';
import { MeaningsService } from '../meanings/meanings.service.js';
import { Word, WordLanguage } from './entities/word.entity.js';
import { PitchAccentsService } from './pitch-accents.service.js';
import { mockWords } from './words.mock.js';
import { WordsService } from './words.service.js';

const wordRepository = {
  find: vi.fn(() => mockWords),
  findOne: vi.fn((): Word | null => mockWords[0]),
  delete: vi.fn(),
};

const dataSource = {
  transaction: vi.fn(() => mockWords[0]),
};

const meaningsService = {
  addMeaning: vi.fn(),
};

describe('WordsService', () => {
  let service: WordsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        // 假裝 user 5 登入
        {
          provide: AuthenticationContext,
          useValue: { requireUser: () => ({ id: 5 }) },
        },
        WordsService,
        { provide: getRepositoryToken(Word), useValue: wordRepository },
        { provide: DataSource, useValue: dataSource },
        { provide: MeaningsService, useValue: meaningsService },
        {
          provide: EmbeddingsService,
          useValue: { embedMeanings: vi.fn(), clearEmbeddings: vi.fn() },
        },
        {
          provide: PitchAccentsService,
          useValue: { findPitchAccent: vi.fn() },
        },
      ],
    }).compile();

    service = module.get<WordsService>(WordsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
  it('getWord: throws NotFoundException when the id does not exist', async () => {
    wordRepository.findOne.mockResolvedValueOnce(null);
    await expect(service.getWord(1)).rejects.toThrow(NotFoundException);
  });
  it('deleteWord: throws NotFoundException when the id does not exist', async () => {
    wordRepository.findOne.mockResolvedValueOnce(null);
    await expect(service.deleteWord(1)).rejects.toThrow(NotFoundException);
  });
  it('createWord: rethrows database errors other than 23505', async () => {
    const dbError = new QueryFailedError(
      'INSERT ...',
      [],
      Object.assign(new Error('foreign key violation'), { code: '23503' }),
    );

    dataSource.transaction.mockRejectedValueOnce(dbError);
    await expect(
      service.createWord({ word: '雨', language: WordLanguage.Ja }),
    ).rejects.toBe(dbError);
  });
});
