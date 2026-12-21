import { AiService } from '@nestjs/ai';
import { AuthenticationContext } from '@nestjs/authentication';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { EntityManager, In, IsNull, Repository } from 'typeorm';

import { throwAiError } from '../common/ai-errors.js';
import { Meaning } from '../words/entities/word.entity.js';

/** 補算一次最多幾個，太多的話一次請求會拖很久 */
const BACKFILL_LIMIT = 100;

/**
 * 轉成向量的文字：單字、讀音、解釋、中文翻譯、同義詞，空的跳過，一項一行。
 * meaning 要帶著 word（relations）
 */
export function toEmbeddingText(meaning: Meaning): string {
  const word = meaning.word;
  let text = word.word;
  if (word.reading) {
    text += `\n${word.reading}`;
  }
  text += `\n${meaning.definition}`;
  if (meaning.translation) {
    text += `\n${meaning.translation}`;
  }
  if (meaning.synonyms) {
    text += `\n${meaning.synonyms}`;
  }
  return text;
}

/** 意思的向量（見 design.md〈用意思搜尋〉） */
@Injectable()
export class EmbeddingsService {
  private readonly logger = new Logger(EmbeddingsService.name);

  constructor(
    private readonly ai: AiService,
    @InjectRepository(Meaning)
    private meaningRepository: Repository<Meaning>,
    private readonly authenticationContext: AuthenticationContext,
  ) {}

  /**
   * 算這些意思的向量，存進 meanings.embedding。
   * 失敗只寫 log、不丟錯誤，存單字不受影響（向量留空，之後補算）。
   * 回傳存好幾個向量，失敗是 0
   */
  async embedMeanings(ids: number[]): Promise<number> {
    if (ids.length === 0) return 0;
    try {
      const meanings = await this.meaningRepository.find({
        where: { id: In(ids) },
        relations: { word: true },
        // 沒指定順序的話，每次送給模型的順序可能不一樣
        order: { id: 'ASC' },
      });

      const embeddingTexts = [];
      if (meanings.length === 0) return 0;
      for (const meaning of meanings) {
        const text = toEmbeddingText(meaning);
        embeddingTexts.push(text);
      }

      const { embeddings } = await this.ai.embedMany({
        model: 'document',
        values: embeddingTexts,
        label: 'embed-meanings',
      });

      for (let i = 0; i < embeddings.length; i++) {
        await this.meaningRepository.update(
          { id: meanings[i].id },
          { embedding: embeddings[i] },
        );
      }
      return embeddings.length;
    } catch (err) {
      this.logger.warn(
        `Embedding meanings ${ids.join(', ')} failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return 0;
    }
  }

  /**
   * 把這些意思的向量清成 NULL。文字改了時，跟更新放在同一個交易（傳交易的 manager），
   * 之後在交易外重算：算失敗時向量是空的（之後補算），不會留下對不上的舊向量
   */
  async clearEmbeddings(ids: number[], manager: EntityManager) {
    if (ids.length === 0) return;
    await manager.update(Meaning, { id: In(ids) }, { embedding: null });
  }

  /**
   * 補算向量是空的意思，一次最多 100 個。all 是 true 時先清掉這個使用者所有的向量。
   * 回傳這次算好幾個、還剩幾個是空的
   */
  async backfillEmbeddings(
    all = false,
  ): Promise<{ embedded: number; remaining: number }> {
    const ownMeaning = {
      word: { userId: this.authenticationContext.requireUser().id },
    };

    if (all) {
      // update 不能用關聯（word.userId）當條件，先查出這個使用者所有意思的 id
      const allMeanings = await this.meaningRepository.find({
        select: { id: true },
        where: ownMeaning,
      });
      if (allMeanings.length > 0) {
        await this.meaningRepository.update(
          { id: In(allMeanings.map((meaning) => meaning.id)) },
          { embedding: null },
        );
      }
    }

    const emptyMeanings = await this.meaningRepository.find({
      select: { id: true },
      where: { ...ownMeaning, embedding: IsNull() },
      order: { id: 'ASC' },
      take: BACKFILL_LIMIT,
    });
    const embedded = await this.embedMeanings(
      emptyMeanings.map((meaning) => meaning.id),
    );

    const remaining = await this.meaningRepository.count({
      where: { ...ownMeaning, embedding: IsNull() },
    });
    return { embedded, remaining };
  }

  /**
   * 算搜尋文字的向量（query 模型）。失敗時丟出 HTTP 錯誤（429／503 等），搜尋沒有向量就做不了
   */
  async embedQuery(text: string): Promise<number[]> {
    try {
      const { embedding } = await this.ai.embed({
        model: 'query',
        value: text,
        label: 'embed-query',
      });
      return embedding;
    } catch (error) {
      this.logger.warn(
        `Embedding a search query failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throwAiError(error);
    }
  }
}
