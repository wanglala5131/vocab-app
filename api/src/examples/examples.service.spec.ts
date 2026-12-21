import { AuthenticationContext } from '@nestjs/authentication';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { Example, Meaning } from '../words/entities/word.entity.js';
import { ExamplesService } from './examples.service.js';

const exampleRepository = {
  findOne: vi.fn(),
  save: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
};

const meaningRepository = {
  findOne: vi.fn(),
};

describe('ExamplesService', () => {
  let service: ExamplesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        // 假裝 user 5 登入
        {
          provide: AuthenticationContext,
          useValue: { requireUser: () => ({ id: 5 }) },
        },
        ExamplesService,
        { provide: getRepositoryToken(Example), useValue: exampleRepository },
        { provide: getRepositoryToken(Meaning), useValue: meaningRepository },
      ],
    }).compile();

    service = module.get<ExamplesService>(ExamplesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
