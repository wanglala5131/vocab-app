import { Test, TestingModule } from '@nestjs/testing';

import { DemoService } from '../demo/demo.service.js';
import { AiFillService } from './ai-fill.service.js';
import { WordLanguage } from './entities/word.entity.js';
import { SearchService } from './search.service.js';
import { WordsController } from './words.controller.js';
import { mockWords } from './words.mock.js';
import { WordsService } from './words.service.js';

const createWordDto = { word: '雨', language: WordLanguage.Ja };

describe('WordsController', () => {
  let controller: WordsController;

  const wordService = {
    getWords: vi.fn(() => mockWords),
    createWord: vi.fn(() => mockWords[0]),
    getWordWithKanjiumAccent: vi.fn(() => mockWords[0]),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [WordsController],
      providers: [
        { provide: WordsService, useValue: wordService },
        { provide: AiFillService, useValue: { fill: vi.fn() } },
        { provide: SearchService, useValue: { search: vi.fn() } },
        // @DemoAiLimit 的 interceptor 要用到；這裡只測 controller，不測次數限制
        { provide: DemoService, useValue: {} },
      ],
    }).compile();

    controller = module.get<WordsController>(WordsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
  it('getWord: passes the id to the service and returns its result', () => {
    const result = controller.getWord(2);
    expect(wordService.getWordWithKanjiumAccent).toHaveBeenCalledWith(2);
    expect(result).toBe(mockWords[0]);
  });
  it('createWord: passes body to the service and returns its result', () => {
    const result = controller.createWord(createWordDto);
    expect(wordService.createWord).toHaveBeenCalledWith(createWordDto);
    expect(result).toBe(mockWords[0]);
  });
});
