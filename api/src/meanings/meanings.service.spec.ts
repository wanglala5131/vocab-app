import { AuthenticationContext } from '@nestjs/authentication';
import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { DataSource } from 'typeorm';

import { Meaning, Word } from '../words/entities/word.entity.js';
import { mockWords } from '../words/words.mock.js';
import { EmbeddingsService } from './embeddings.service.js';
import { MeaningsService } from './meanings.service.js';

const dataSource = {
  transaction: vi.fn(() => mockWords[0]),
};

const wordRepository = {
  findOne: vi.fn(() => mockWords[0]),
};

const mockMeaning = { id: 1, definition: 'rain', isPinned: false };

const meaningRepository = {
  findOne: vi.fn((): typeof mockMeaning | null => mockMeaning),
  delete: vi.fn(),
};

describe('MeaningsService', () => {
  let service: MeaningsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        // 假裝 user 5 登入
        {
          provide: AuthenticationContext,
          useValue: { requireUser: () => ({ id: 5 }) },
        },
        MeaningsService,
        { provide: getRepositoryToken(Word), useValue: wordRepository },
        { provide: getRepositoryToken(Meaning), useValue: meaningRepository },
        { provide: DataSource, useValue: dataSource },
        {
          provide: EmbeddingsService,
          useValue: { embedMeanings: vi.fn(), clearEmbeddings: vi.fn() },
        },
      ],
    }).compile();

    service = module.get<MeaningsService>(MeaningsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('deleteMeaning: throws NotFoundException and does not delete when the meaning is not found (or belongs to another user)', async () => {
    meaningRepository.findOne.mockResolvedValueOnce(null);
    meaningRepository.delete.mockClear();

    await expect(service.deleteMeaning(1)).rejects.toThrow(NotFoundException);
    expect(meaningRepository.delete).not.toHaveBeenCalled();
  });
});
