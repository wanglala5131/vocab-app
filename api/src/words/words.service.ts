import { AuthenticationContext } from '@nestjs/authentication';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { DataSource, EntityManager, In, Repository } from 'typeorm';

import { CardMode } from '../card-reviews/card-review.entity.js';
import { isUniqueViolation } from '../common/database-errors.js';
import { diffById } from '../common/diff-by-id.js';
import { EmbeddingsService } from '../meanings/embeddings.service.js';
import { MeaningsService } from '../meanings/meanings.service.js';
import {
  isPartOfSpeechAllowed,
  PART_OF_SPEECH_LANGUAGE_MESSAGE,
} from '../meanings/part-of-speech.js';
import { CreateWordDto } from './dto/create-word.dto.js';
import { GetWordsDto } from './dto/get-words.dto.js';
import { ReplaceExampleDto, ReplaceWordDto } from './dto/replace-word.dto.js';
import { UpdateWordDto } from './dto/update-word.dto.js';
import {
  Example,
  Link,
  Meaning,
  Word,
  WordLanguage,
  WordType,
} from './entities/word.entity.js';
import { PitchAccentsService } from './pitch-accents.service.js';

@Injectable()
export class WordsService {
  constructor(
    @InjectRepository(Word)
    private wordRepository: Repository<Word>,
    private dataSource: DataSource,
    private meaningsService: MeaningsService,
    private pitchAccentService: PitchAccentsService,
    private embeddingsService: EmbeddingsService,
    private readonly authenticationContext: AuthenticationContext,
  ) {}

  async getWords(
    query: GetWordsDto,
  ): Promise<{ items: Word[]; total: number }> {
    const { language, learned, page, pageSize } = query;
    const lang = language ? { language } : {};
    // false 也是要篩選，所以比對 undefined
    const learnedFilter = learned !== undefined ? { isLearned: learned } : {};
    const [items, total] = await this.wordRepository.findAndCount({
      where: {
        userId: this.authenticationContext.requireUser().id,
        ...lang,
        ...learnedFilter,
      },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: pageSize,
      skip: (page - 1) * pageSize,
    });
    return { items, total };
  }
  async createWord(word: CreateWordDto): Promise<Word> {
    try {
      const { wordId, meaningsIds } = await this.dataSource.transaction(
        async (manager) => {
          const { meanings = [], links = [], ...wordFields } = word;
          const savedWord = await manager.save(Word, {
            ...wordFields,
            userId: this.authenticationContext.requireUser().id,
          });

          const meaningsIds = [];
          for (const meaning of meanings) {
            const meaningId = await this.meaningsService.addMeaning(
              manager,
              meaning,
              savedWord,
            );
            meaningsIds.push(meaningId);
          }

          for (const link of links) {
            await manager.save(Link, { ...link, word: savedWord });
          }
          return { wordId: savedWord.id, meaningsIds };
        },
      );

      await this.embeddingsService.embedMeanings(meaningsIds);

      return await this.getWord(wordId);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('This word already exists');
      } else {
        throw error;
      }
    }
  }
  async getWord(id: number): Promise<Word> {
    const data = await this.wordRepository.findOne({
      where: { id, userId: this.authenticationContext.requireUser().id },
      relations: {
        meanings: {
          examples: true,
        },
        links: true,
      },
      order: {
        meanings: {
          isPinned: 'DESC',
          createdAt: 'ASC',
          id: 'ASC',
          examples: { createdAt: 'ASC', id: 'ASC' },
        },
        links: { createdAt: 'ASC', id: 'ASC' },
      },
    });
    if (!data) {
      throw new NotFoundException('Word not found');
    }
    return data;
  }

  /** 查看單字用：多帶 Kanjium 的重音，跟自己存的比較交給前端。英文是 null */
  async getWordWithKanjiumAccent(id: number) {
    const word = await this.getWord(id);
    const kanjiumAccent =
      word.language === WordLanguage.Ja
        ? await this.pitchAccentService.findPitchAccent(
            word.word,
            word.reading ?? '',
          )
        : null;
    return { ...word, kanjiumAccent };
  }
  async updateWord(id: number, wordFields: UpdateWordDto): Promise<Word> {
    const word = await this.getWord(id);

    // Fields that were not sent can still be keys with the value undefined.
    const hasValues = Object.values(wordFields).some(
      (value) => value !== undefined,
    );

    // 單字和讀音在每個意思轉成向量的文字裡（見 toEmbeddingText），改了要重算所有意思
    const textChanged =
      wordFields.word !== undefined || wordFields.reading !== undefined;
    const meaningIds = word.meanings.map((meaning) => meaning.id);

    if (hasValues) {
      try {
        // 更新和清掉舊向量在同一個交易：改成已經有的字（409）時一起還原
        await this.dataSource.transaction(async (manager) => {
          await manager.update(
            Word,
            { id, userId: this.authenticationContext.requireUser().id },
            wordFields,
          );
          if (textChanged) {
            await this.embeddingsService.clearEmbeddings(meaningIds, manager);
          }
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new ConflictException('This word already exists');
        } else {
          throw error;
        }
      }
    }
    // 交易外才呼叫 Gemini
    if (textChanged) {
      await this.embeddingsService.embedMeanings(meaningIds);
    }
    return await this.getWord(id);
  }
  /**
   * 整份取代（編輯頁的「儲存」），見 ReplaceWordDto。
   * 用 id 比對、不是全部刪掉重建：意思的 id 變了，連到它的造句練習會被 CASCADE 刪掉
   */
  async replaceWord(id: number, body: ReplaceWordDto): Promise<Word> {
    const word = await this.getWord(id);
    const { links, meanings, ...wordFields } = body;

    for (const { partOfSpeech } of meanings) {
      if (!isPartOfSpeechAllowed(word.language, partOfSpeech)) {
        throw new ConflictException(PART_OF_SPEECH_LANGUAGE_MESSAGE);
      }
    }

    // 先比對完再開交易：有不屬於這個單字的 id 時（404），什麼都還沒改
    const linkDiff = diffById(
      word.links.map((link) => link.id),
      links,
    );
    const meaningDiff = diffById(
      word.meanings.map((meaning) => meaning.id),
      meanings,
    );
    const meaningUpdates = meaningDiff.toUpdate.map(
      ({ id: meaningId, examples, ...fields }) => {
        const current = word.meanings.find((m) => m.id === meaningId)!;
        return {
          meaningId,
          fields,
          exampleDiff: diffById(
            current.examples.map((example) => example.id),
            examples,
          ),
          // 轉成向量的文字有變才重算（見 toEmbeddingText）
          textChanged:
            wordFields.word !== word.word ||
            wordFields.reading !== word.reading ||
            fields.definition !== current.definition ||
            fields.translation !== current.translation ||
            fields.synonyms !== current.synonyms,
        };
      },
    );
    const changedIds = meaningUpdates
      .filter((update) => update.textChanged)
      .map((update) => update.meaningId);

    try {
      const createdIds = await this.dataSource.transaction(async (manager) => {
        await manager.update(Word, { id, userId: word.userId }, wordFields);

        await this.deleteByIds(manager, Link, linkDiff.toDeleteIds);
        for (const { id: linkId, ...fields } of linkDiff.toUpdate) {
          await manager.update(Link, { id: linkId }, fields);
        }
        for (const link of linkDiff.toCreate) {
          await manager.save(Link, { ...link, word: { id } });
        }

        await this.deleteByIds(manager, Meaning, meaningDiff.toDeleteIds);
        for (const { meaningId, fields, exampleDiff } of meaningUpdates) {
          await manager.update(Meaning, { id: meaningId }, fields);
          await this.deleteByIds(manager, Example, exampleDiff.toDeleteIds);
          for (const { id: exampleId, ...example } of exampleDiff.toUpdate) {
            await manager.update(Example, { id: exampleId }, example);
          }
          await this.createExamples(manager, meaningId, exampleDiff.toCreate);
        }
        await this.embeddingsService.clearEmbeddings(changedIds, manager);

        const newIds: number[] = [];
        for (const { examples, ...fields } of meaningDiff.toCreate) {
          const saved = await manager.save(Meaning, {
            ...fields,
            word: { id },
          });
          // 新的意思底下還沒有例句，帶 id 的一定不屬於它（404）
          await this.createExamples(
            manager,
            saved.id,
            diffById([], examples).toCreate,
          );
          newIds.push(saved.id);
        }
        return newIds;
      });
      // 交易外才呼叫 Gemini
      await this.embeddingsService.embedMeanings([
        ...changedIds,
        ...createdIds,
      ]);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('This word already exists');
      }
      throw error;
    }
    return await this.getWord(id);
  }

  private async deleteByIds(
    manager: EntityManager,
    entity: typeof Link | typeof Meaning | typeof Example,
    ids: number[],
  ): Promise<void> {
    if (ids.length > 0) {
      await manager.delete(entity, { id: In(ids) });
    }
  }

  private async createExamples(
    manager: EntityManager,
    meaningId: number,
    examples: ReplaceExampleDto[],
  ): Promise<void> {
    for (const example of examples) {
      await manager.save(Example, { ...example, meaning: { id: meaningId } });
    }
  }

  async deleteWord(id: number) {
    await this.getWord(id);
    await this.wordRepository.delete({
      id,
      userId: this.authenticationContext.requireUser().id,
    });
    return;
  }
  /**
   * 抽 count 個字給單字卡，帶著意思和例句。已學會的字不抽。
   * 到期的先抽，再來沒看過的，最後才是還沒到期的；同一級隨機。
   * 分兩次查：JOIN 之後再 LIMIT，限制的是列數不是字數
   */
  async getRandomWords(
    language: WordLanguage,
    count: number,
    mode: CardMode,
    types?: WordType[],
  ): Promise<Word[]> {
    const userId = this.authenticationContext.requireUser().id;
    // 1. 只查 words 的 id，LIMIT 才是「幾個字」。
    //    用 SQL：ROW_NUMBER 和 ORDER BY 裡的 CASE，TypeORM 寫不出來或更難讀。
    //    到期的規則跟 card-reviews/is-due.ts 一樣，要改就兩邊一起改
    const picked: { id: number }[] = await this.dataSource.query(
      `WITH latest AS (
         SELECT word_id, interval_days, reviewed_at
         FROM (
           SELECT cr.word_id, cr.interval_days, cr.reviewed_at,
             ROW_NUMBER() OVER (
               PARTITION BY cr.word_id
               ORDER BY cr.reviewed_at DESC, cr.id DESC
             ) AS rn
           FROM card_reviews cr
           JOIN words w ON w.id = cr.word_id
           WHERE cr.mode = $3 AND w.user_id = $1
         ) numbered
         WHERE rn = 1
       )
       SELECT w.id
       FROM words w
       LEFT JOIN latest r ON r.word_id = w.id
       WHERE w.user_id = $1
         AND w.language = $2
         AND w.is_learned = false
         AND ($4::text[] IS NULL OR w.type = ANY($4::text[]))
       ORDER BY
         CASE
           WHEN r.word_id IS NULL THEN 2
           WHEN (r.reviewed_at AT TIME ZONE 'Asia/Taipei')::date + r.interval_days
                <= (now() AT TIME ZONE 'Asia/Taipei')::date THEN 1
           ELSE 3
         END,
         RANDOM()
       LIMIT $5`,
      [userId, language, mode, types && types.length > 0 ? types : null, count],
    );
    const ids = picked.map((word) => word.id);
    if (ids.length === 0) {
      return [];
    }

    // 2. 用 id 查出單字、意思、例句
    const words = await this.wordRepository.find({
      where: { id: In(ids), userId },
      relations: { meanings: { examples: true } },
      order: {
        meanings: {
          isPinned: 'DESC',
          createdAt: 'ASC',
          id: 'ASC',
          examples: { createdAt: 'ASC', id: 'ASC' },
        },
      },
    });

    // IN 不保證順序，照 ids 排回抽到的順序
    const position = new Map(ids.map((id, index) => [id, index]));
    return words.sort((a, b) => position.get(a.id)! - position.get(b.id)!);
  }
}
