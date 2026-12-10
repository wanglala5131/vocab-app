import { Test, TestingModule } from '@nestjs/testing';

import { LinksController } from './links.controller.js';
import { LinksService } from './links.service.js';

const linksService = {
  createLink: vi.fn(),
  deleteLink: vi.fn(),
};

describe('LinksController', () => {
  let controller: LinksController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [LinksController],
      providers: [{ provide: LinksService, useValue: linksService }],
    }).compile();

    controller = module.get<LinksController>(LinksController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
