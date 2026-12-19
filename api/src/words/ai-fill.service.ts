import { AiService } from '@nestjs/ai';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { Repository } from 'typeorm';

import { throwAiError } from '../common/ai-errors.js';
import {
  EN_PARTS_OF_SPEECH,
  JA_PARTS_OF_SPEECH,
} from '../meanings/part-of-speech.js';
import { aiFillSchema, type AiFillResult } from './ai-fill.schema.js';
import { AiFillDto } from './dto/ai-fill.dto.js';
import { AiFill } from './entities/ai-fill.entity.js';
import { JaPitchAccent } from './entities/ja-pitch-accent.entity.js';
import { WordLanguage, WordType } from './entities/word.entity.js';

const LANGUAGE_INSTRUCTIONS: Record<WordLanguage, string> = {
  [WordLanguage.En]: `這是英文。definition 一定要用簡單的英文寫，像英英字典，不可以用中文。reading 填 null。
conjugation 照下面的格式分行寫：
過去式：ran
過去分詞：run
partOfSpeech 只能用：${EN_PARTS_OF_SPEECH.join(', ')}`,
  [WordLanguage.Ja]: `這是日文。definition 一定要用日文寫，像國語辭典（例如「動作が進行中であることを表す」），不可以用中文。phonetic 填 null。
conjugation 照下面的格式分行寫，第一行寫第幾類動詞，括號寫日本的叫法（五段、上一段、下一段、カ変、サ変）：
第一類動詞（五段）
ます形：書きます
て形／た形：書いて／書いた
ない形：書かない
partOfSpeech 只能用：${JA_PARTS_OF_SPEECH.join(', ')}`,
};

const TYPE_INSTRUCTIONS: Record<WordType, string> = {
  [WordType.Word]: `這是單字。要填讀音或音標、詞性。
conjugation 只有動詞才填，寫法照上面語言的說明。
notes 只在有特別的使用情境時寫（例如書面語、對長輩不能用），否則填 null。`,
  [WordType.Phrase]: `這是片語或慣用語。要填讀音或音標。partOfSpeech 可以填 null，conjugation 填 null。
notes 只在有特別的使用情境時寫（例如書面語、對長輩不能用），否則填 null。`,
  [WordType.Grammar]: `這是文法。phonetic、reading、conjugation、partOfSpeech 都填 null。
notes 一定要寫接續方式和用法，日文的接續方式寫成像「接續：動詞て形＋いる」。`,
};

const COMMON_INSTRUCTIONS = `你是幫中文母語者學英文和日文的字典編輯。使用者會給你一個字，請填好它的資料。
只列常用的意思，最多 3 個，最常用的排前面。每個意思寫 2 個自然的例句。
notes 用台灣的繁體中文寫。`;

/**
 * 快取的版本。改了給 AI 的指示、回傳格式或模型就 +1，
 * 舊版本的快取會被當成沒有，下次有人補同一個字時重問 AI 並取代
 */
export const AI_FILL_VERSION = 1;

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
    @InjectRepository(JaPitchAccent)
    private jaPitchAccentRepository: Repository<JaPitchAccent>,
  ) {}

  async findPitchAccent(word: string, reading: string) {
    const searchReading = word === reading ? '' : reading;
    const pitchAccent = await this.jaPitchAccentRepository.findOne({
      where: { word, reading: searchReading },
    });
    return pitchAccent?.accent ?? null;
  }

  private async withPitchAccent(
    language: WordLanguage,
    word: string,
    reading = '',
    type: WordType,
  ) {
    let pitchAccent = null;
    let pitchAccentSource = null;
    let readingWarning = false;
    if (language === WordLanguage.Ja && type === WordType.Word) {
      pitchAccent = await this.findPitchAccent(word, reading);
      if (pitchAccent) {
        pitchAccentSource = 'kanjium';
      } else {
        readingWarning = true;
      }
    }
    return {
      pitchAccent,
      pitchAccentSource,
      readingWarning,
    };
  }

  async fill({ word, language, type }: AiFillDto, refetch = false) {
    const cache = await this.aiFillRepository.findOne({
      where: { word, language, type, version: AI_FILL_VERSION },
    });
    if (!refetch && cache) {
      const pitchAccent = await this.withPitchAccent(
        language,
        word,
        cache.result.reading ?? '',
        type,
      );
      return { word, language, type, ...cache.result, ...pitchAccent };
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
      const pitchAccent = await this.withPitchAccent(
        language,
        word,
        result.reading ?? '',
        type,
      );

      // 快取存不進去不影響這次的結果，例如資料庫暫時連不上。
      // 已經有同一個字、語言、類型的快取時，用新的答案取代
      try {
        await this.aiFillRepository.upsert(
          { word, language, type, result, version: AI_FILL_VERSION },
          ['word', 'language', 'type'],
        );
      } catch (error) {
        this.logger.warn(
          `AI fill cache save failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      return { word, language, type, ...result, ...pitchAccent };
    } catch (error) {
      this.logger.warn(
        `AI fill failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throwAiError(error);
    }
  }
}
