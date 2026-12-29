import { AuthenticationContext } from '@nestjs/authentication';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { DataSource, In, Repository } from 'typeorm';

import { isUniqueViolation } from '../common/database-errors.js';
import { EmbeddingsService } from '../meanings/embeddings.service.js';
import { MeaningsService } from '../meanings/meanings.service.js';
import { CreateWordDto } from './dto/create-word.dto.js';
import { GetWordsDto } from './dto/get-words.dto.js';
import { UpdateWordDto } from './dto/update-word.dto.js';
import { Link, Word, WordLanguage, WordType } from './entities/word.entity.js';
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
  async deleteWord(id: number) {
    await this.getWord(id);
    await this.wordRepository.delete({
      id,
      userId: this.authenticationContext.requireUser().id,
    });
    return;
  }
  /**
   * 隨機抽 count 個字，帶著意思和例句。已學會的字不抽。
   * 分兩次查：JOIN 之後再 LIMIT，限制的是列數不是字數
   */
  async getRandomWords(
    language: WordLanguage,
    count: number,
    types?: WordType[],
  ): Promise<Word[]> {
    const userId = this.authenticationContext.requireUser().id;
    // 1. 只查 words，LIMIT 才是「幾個字」
    const query = this.wordRepository
      .createQueryBuilder('words')
      .select('words.id')
      .where('words.userId = :userId', { userId })
      .andWhere('words.language = :language', { language })
      .andWhere('words.isLearned = false');
    if (types && types.length > 0) {
      query.andWhere('words.type IN (:...types)', { types });
    }
    const picked = await query.orderBy('RANDOM()').limit(count).getMany();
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

    // IN 不保證順序，照 ids 排回隨機的順序
    const position = new Map(ids.map((id, index) => [id, index]));
    return words.sort((a, b) => position.get(a.id)! - position.get(b.id)!);
  }
}
