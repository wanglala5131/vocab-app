import { AuthenticationContext } from '@nestjs/authentication';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { DataSource, Repository } from 'typeorm';

import { Meaning, Word, WordLanguage } from '../words/entities/word.entity.js';
import { CreatePracticeDto } from './dto/create-practice.dto.js';
import { ReviewPracticeDto } from './dto/review-practice.dto.js';
import { UpdatePracticeDto } from './dto/update-practice.dto.js';
import {
  Practice,
  PracticeError,
  PracticeStatus,
  ReviewedBy,
} from './entities/practice.entity.js';
import {
  ERROR_TYPE_LANGUAGE_MESSAGE,
  isErrorTypeAllowed,
  type ErrorType,
} from './error-types.js';

/** 要存的一份批改。AI 批改和自己填都整理成這個樣子，再交給 saveReview */
export interface Review {
  correctedSentence: string;
  naturalSentence: string | null;
  naturalExplanation: string | null;
  errors: {
    original: string;
    correction: string;
    explanation: string | null;
    errorType: ErrorType;
    aiErrorType: string | null;
  }[];
}

@Injectable()
export class PracticesService {
  constructor(
    @InjectRepository(Practice)
    private practiceRepository: Repository<Practice>,
    @InjectRepository(Word)
    private wordRepository: Repository<Word>,
    @InjectRepository(Meaning)
    private meaningRepository: Repository<Meaning>,
    @InjectRepository(PracticeError)
    private errorRepository: Repository<PracticeError>,
    private dataSource: DataSource,
    private readonly authenticationContext: AuthenticationContext,
  ) {}

  async createPractice({ wordId, meaningId, sentence }: CreatePracticeDto) {
    const word = await this.getOwnWord(wordId);

    if (meaningId) {
      const meaning = await this.meaningRepository.findOne({
        where: { id: meaningId, word: { id: wordId } },
      });
      if (!meaning) {
        throw new NotFoundException('Meaning not found');
      }
    }

    const { id } = await this.practiceRepository.save({
      word,
      meaning: meaningId ? { id: meaningId } : null,
      sentence,
    });
    return this.getPractice(id);
  }

  async getWordPractices(wordId: number) {
    await this.getOwnWord(wordId);

    return await this.practiceRepository.find({
      where: { word: { id: wordId } },
      relations: { errors: true, meaning: true },
      order: {
        createdAt: 'DESC',
        id: 'DESC',
        errors: {
          id: 'ASC',
        },
      },
    });
  }

  /** 自己填批改。新的批改取代舊的 */
  async reviewManually(id: number, body: ReviewPracticeDto) {
    const practice = await this.practiceRepository.findOne({
      where: {
        id,
        word: { userId: this.authenticationContext.requireUser().id },
      },
      relations: { word: true },
    });
    if (!practice) {
      throw new NotFoundException('Practice not found');
    }
    // 語言在資料庫的單字上，body 裡沒有 → 409（跟詞性一樣）
    if (
      body.errors.some(
        (error) => !isErrorTypeAllowed(practice.word.language, error.errorType),
      )
    ) {
      throw new ConflictException(ERROR_TYPE_LANGUAGE_MESSAGE);
    }

    await this.saveReview(
      id,
      {
        correctedSentence: body.correctedSentence,
        naturalSentence: body.naturalSentence ?? null,
        naturalExplanation: body.naturalExplanation ?? null,
        errors: body.errors.map((error) => ({
          original: error.original,
          correction: error.correction,
          explanation: error.explanation ?? null,
          errorType: error.errorType,
          aiErrorType: null,
        })),
      },
      ReviewedBy.Manual,
      practice.sentence,
    );
    return this.getPractice(id);
  }

  /**
   * 用交易存一份批改：刪掉舊的錯誤 → 更新練習 → 存新的錯誤
   */
  async saveReview(
    id: number,
    review: Review,
    reviewedBy: ReviewedBy,
    oriSentence: string,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(PracticeError, { practice: { id } });

      const res = await manager.update(
        Practice,
        { id, sentence: oriSentence },
        {
          status: PracticeStatus.Reviewed,
          reviewedBy,
          correctedSentence: review.correctedSentence,
          naturalSentence: review.naturalSentence,
          naturalExplanation: review.naturalExplanation,
          reviewedAt: new Date(),
        },
      );

      if (res.affected === 0) {
        throw new ConflictException('Sentence has changed since it was read');
      }

      await manager.save(
        PracticeError,
        review.errors.map((error) => ({ ...error, practice: { id } })),
      );
    });
  }

  /** 改句子。舊的批改對不上新句子，清掉回到 pending */
  async updatePractice(id: number, { sentence }: UpdatePracticeDto) {
    const practice = await this.getPractice(id);
    if (practice.sentence === sentence) {
      return practice;
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(PracticeError, { practice: { id } });

      await manager.update(Practice, id, {
        sentence,
        status: PracticeStatus.Pending,
        reviewedBy: null,
        correctedSentence: null,
        naturalSentence: null,
        naturalExplanation: null,
        reviewedAt: null,
      });
    });
    return this.getPractice(id);
  }

  /** 錯誤統計：最近 days 天寫的句子裡，每種錯誤犯了幾次，多的排前面 */
  async getErrorStats(
    language: WordLanguage,
    days: number,
  ): Promise<{ errorType: ErrorType; count: number }[]> {
    const rows: { errorType: ErrorType; count: string }[] =
      await this.errorRepository
        .createQueryBuilder('errors')
        .innerJoin('errors.practice', 'practices')
        .innerJoin('practices.word', 'words')
        .where('words.language = :language', { language })
        .andWhere('words.userId = :userId', {
          userId: this.authenticationContext.requireUser().id,
        })
        .andWhere("practices.createdAt >= now() - :days * interval '1 day'", {
          days,
        })
        .groupBy('errors.errorType')
        .select('errors.errorType', 'errorType')
        .addSelect('COUNT(*)', 'count')
        .orderBy('count', 'DESC')
        .addOrderBy('errors.errorType', 'ASC')
        .getRawMany();

    // PostgreSQL 的 COUNT 是 bigint，pg 套件會轉成字串，怕超過 JavaScript 數字的範圍
    return rows.map((row) => ({
      errorType: row.errorType,
      count: Number(row.count),
    }));
  }

  async deletePractice(id: number): Promise<void> {
    // 確認是自己的；錯誤靠 ON DELETE CASCADE 一起刪
    await this.getPractice(id);
    await this.practiceRepository.delete({ id });
  }

  async getPractice(id: number): Promise<Practice> {
    const practice = await this.practiceRepository.findOne({
      where: {
        id,
        word: { userId: this.authenticationContext.requireUser().id },
      },
      relations: { meaning: true, errors: true },
      order: { errors: { id: 'ASC' } },
    });
    if (!practice) {
      throw new NotFoundException('Practice not found');
    }
    return practice;
  }

  private async getOwnWord(id: number): Promise<Word> {
    const word = await this.wordRepository.findOne({
      where: { id, userId: this.authenticationContext.requireUser().id },
    });
    if (!word) {
      throw new NotFoundException('Word not found');
    }
    return word;
  }
}
