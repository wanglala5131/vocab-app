import { Test, TestingModule } from '@nestjs/testing';

import { EmbeddingsService } from './embeddings.service.js';
import { MeaningsController } from './meanings.controller.js';
import { MeaningsService } from './meanings.service.js';

const meaningsService = {
  createMeaning: vi.fn(),
  deleteMeaning: vi.fn(),
};

describe('MeaningsController', () => {
  let controller: MeaningsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MeaningsController],
      providers: [
        { provide: MeaningsService, useValue: meaningsService },
        {
          provide: EmbeddingsService,
          useValue: { backfillEmbeddings: vi.fn() },
        },
      ],
    }).compile();

    controller = module.get<MeaningsController>(MeaningsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
