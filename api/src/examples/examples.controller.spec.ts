import { Test, TestingModule } from '@nestjs/testing';

import { ExamplesController } from './examples.controller.js';
import { ExamplesService } from './examples.service.js';

const examplesService = {
  createExample: vi.fn(),
  updateExample: vi.fn(),
  deleteExample: vi.fn(),
};

describe('ExamplesController', () => {
  let controller: ExamplesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ExamplesController],
      providers: [{ provide: ExamplesService, useValue: examplesService }],
    }).compile();

    controller = module.get<ExamplesController>(ExamplesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
