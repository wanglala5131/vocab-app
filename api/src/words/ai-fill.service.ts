import { AiModelError, AiOutputError, AiService } from '@nestjs/ai';
import {
  BadGatewayException,
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ResilienceTimeoutError } from '@nestjs/resilience';
import { InjectRepository } from '@nestjs/typeorm';

import { APICallError } from 'ai';
import { Repository } from 'typeorm';

import {
  EN_PARTS_OF_SPEECH,
  JA_PARTS_OF_SPEECH,
} from '../meanings/part-of-speech.js';
import { aiFillSchema, type AiFillResult } from './ai-fill.schema.js';
import { AiFillDto } from './dto/ai-fill.dto.js';
import { AiFill } from './entities/ai-fill.entity.js';
import { WordLanguage, WordType } from './entities/word.entity.js';

const LANGUAGE_INSTRUCTIONS: Record<WordLanguage, string> = {
  [WordLanguage.En]: `這是英文。definition 一定要用簡單的英文寫，像英英字典，不可以用中文。reading 填 null。
partOfSpeech 只能用：${EN_PARTS_OF_SPEECH.join(', ')}`,
  [WordLanguage.Ja]: `這是日文。definition 一定要用日文寫，像國語辭典（例如「動作が進行中であることを表す」），不可以用中文。phonetic 填 null。
partOfSpeech 只能用：${JA_PARTS_OF_SPEECH.join(', ')}`,
};

const TYPE_INSTRUCTIONS: Record<WordType, string> = {
  [WordType.Word]: `這是單字。要填讀音或音標、詞性。
conjugation 只有動詞才填：英文寫過去式和過去分詞，日文寫ます形、て形、ない形。
notes 只在有特別的使用情境時寫（例如書面語、對長輩不能用），否則填 null。`,
  [WordType.Phrase]: `這是片語或慣用語。要填讀音或音標。partOfSpeech 可以填 null，conjugation 填 null。
notes 只在有特別的使用情境時寫（例如書面語、對長輩不能用），否則填 null。`,
  [WordType.Grammar]: `這是文法。phonetic、reading、conjugation、partOfSpeech 都填 null。
notes 一定要寫接續方式和用法，日文的接續方式寫成像「接續：動詞て形＋いる」。`,
};

const COMMON_INSTRUCTIONS = `你是幫中文母語者學英文和日文的字典編輯。使用者會給你一個字，請填好它的資料。
只列常用的意思，最多 3 個，最常用的排前面。每個意思寫 2 個自然的例句。
notes 用台灣的繁體中文寫。`;

export function clearUnusedFields(
  type: WordType,
  result: AiFillResult,
): AiFillResult {
  switch (type) {
    case WordType.Grammar:
      return {
        ...result,
        phonetic: null,
        reading: null,
        conjugation: null,
        meanings: result.meanings.map((meaning) => ({
          ...meaning,
          partOfSpeech: null,
        })),
      };
    case WordType.Phrase:
      return { ...result, conjugation: null };
    case WordType.Word:
      return result;
  }
}

@Injectable()
export class AiFillService {
  private readonly logger = new Logger(AiFillService.name);

  constructor(
    private readonly ai: AiService,
    @InjectRepository(AiFill)
    private aiFillRepository: Repository<AiFill>,
  ) {}

  async fill({ word, language, type }: AiFillDto) {
    const cache = await this.aiFillRepository.findOne({
      where: { word, language, type },
    });
    if (cache) {
      return { word, language, type, ...cache.result };
    }

    try {
      const { object } = await this.ai.generateObject({
        schema: aiFillSchema,
        instructions: [
          COMMON_INSTRUCTIONS,
          LANGUAGE_INSTRUCTIONS[language],
          TYPE_INSTRUCTIONS[type],
        ].join('\n\n'),
        prompt: word,
        label: 'ai-fill',
      });

      const result = clearUnusedFields(type, object);

      // 快取存不進去不影響這次的結果，例如兩個人同時補同一個字
      try {
        await this.aiFillRepository.save({ word, language, type, result });
      } catch (error) {
        this.logger.warn(
          `AI fill cache save failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      return { word, language, type, ...result };
    } catch (error) {
      this.logger.warn(
        `AI fill failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      if (error instanceof AiModelError) {
        if (
          error.cause instanceof APICallError &&
          (error.cause.statusCode ?? 500) >= 500
        ) {
          throw new ServiceUnavailableException(
            'AI is unavailable, please try again later',
          );
        }
        if (
          error.cause instanceof APICallError &&
          error.cause.statusCode === 429
        ) {
          throw new HttpException('AI quota exceeded', 429);
        }
        if (error.cause instanceof ResilienceTimeoutError) {
          throw new ServiceUnavailableException('AI took too long to respond');
        }
      } else if (error instanceof AiOutputError) {
        throw new BadGatewayException('AI returned an invalid answer');
      }
      throw error;
    }
  }
}
