import { AuthenticationContext } from '@nestjs/authentication';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { Link, Word } from '../words/entities/word.entity.js';
import { LinksService } from './links.service.js';

const linkRepository = {
  findOne: vi.fn(),
  save: vi.fn(),
  delete: vi.fn(),
};

const wordRepository = {
  findOne: vi.fn(),
};

describe('LinksService', () => {
  let service: LinksService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        // 假裝 user 5 登入
        {
          provide: AuthenticationContext,
          useValue: { requireUser: () => ({ id: 5 }) },
        },
        LinksService,
        { provide: getRepositoryToken(Link), useValue: linkRepository },
        { provide: getRepositoryToken(Word), useValue: wordRepository },
      ],
    }).compile();

    service = module.get<LinksService>(LinksService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
