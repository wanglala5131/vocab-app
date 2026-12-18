import { AiService } from '@nestjs/ai';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { DataSource, Repository } from 'typeorm';

import { throwAiError } from '../common/ai-errors.js';
import { CURRENT_USER_ID } from '../common/constants.js';
import { WordLanguage } from '../words/entities/word.entity.js';
import { aiReviewSchema, type AiReviewResult } from './ai-review.schema.js';
import {
  Practice,
  PracticeError,
  PracticeStatus,
  ReviewedBy,
} from './entities/practice.entity.js';
import {
  EN_ERROR_TYPES,
  JA_ERROR_TYPES,
  normalizeErrorType,
} from './error-types.js';
import { PracticesService } from './practices.service.js';

const COMMON_INSTRUCTIONS = `你是幫台灣人學英文和日文的老師。使用者會給你一個他自己造的句子，請批改。
- correctedSentence：只改錯的地方，不要整句重寫。完全正確就照抄原句
- naturalSentence：母語者會怎麼說。原句已經很自然就填 null
- errors：一個錯誤只能有一種類型。同一個地方有兩種問題就拆成兩個，例如 have went → has gone 拆成 have → has（agreement）和 went → gone
- explanation 用台灣的繁體中文，一點一行，每行用「- 」開頭
- 完全正確時 errors 是空陣列`;

const LANGUAGE_INSTRUCTIONS: Record<WordLanguage, string> = {
  [WordLanguage.En]: `句子是英文。errorType 只能用：${EN_ERROR_TYPES.join(', ')}`,
  [WordLanguage.Ja]: `句子是日文。errorType 只能用：${JA_ERROR_TYPES.join(', ')}`,
};

@Injectable()
export class AiReviewService {
  private readonly logger = new Logger(AiReviewService.name);

  constructor(
    private readonly ai: AiService,
    private readonly practicesService: PracticesService,
    @InjectRepository(Practice)
    private practiceRepository: Repository<Practice>,
    private dataSource: DataSource,
  ) {}

  async review(id: number) {
    const practice = await this.practiceRepository.findOne({
      where: { id, word: { userId: CURRENT_USER_ID } },
      relations: { word: true, meaning: true },
    });
    if (!practice) {
      throw new NotFoundException('Practice not found');
    }
    const { word, meaning, sentence } = practice;

    let result: AiReviewResult;
    try {
      ({ object: result } = await this.ai.generateObject({
        schema: aiReviewSchema,
        instructions: [
          COMMON_INSTRUCTIONS,
          LANGUAGE_INSTRUCTIONS[word.language],
          meaning
            ? `這句要練「${word.word}」的這個意思：${meaning.definition}。如果句子用的是別的意思，加一個 errorType 是 word-choice 的錯誤，說明指定的意思和句子用的意思`
            : `這句要練「${word.word}」這個字。`,
        ].join('\n\n'),
        prompt: sentence,
        label: 'ai-review',
      }));
    } catch (error) {
      this.logger.warn(
        `AI review failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throwAiError(error);
    }

    // 再批改時，新的批改取代舊的。三步要一起成功，不然會變成「已批改」卻少了錯誤
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(PracticeError, { practice: { id } });

      await manager.update(Practice, id, {
        status: PracticeStatus.Reviewed,
        reviewedBy: ReviewedBy.Ai,
        correctedSentence: result.correctedSentence,
        naturalSentence: result.naturalSentence,
        reviewedAt: new Date(),
      });

      await manager.save(
        PracticeError,
        result.errors.map((error) => ({
          practice: { id },
          original: error.original,
          correction: error.correction,
          explanation: error.explanation,
          ...normalizeErrorType(word.language, error.errorType),
        })),
      );
    });

    return this.practicesService.getPractice(id);
  }
}
