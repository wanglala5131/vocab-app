import { AuthenticationContext } from '@nestjs/authentication';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { LessThan, Repository } from 'typeorm';

import { Word } from '../words/entities/word.entity.js';
import { CardMode, CardReview } from './card-review.entity.js';
import { CreateCardReviewDto } from './dto/create-card-review.dto.js';
import { UpdateCardReviewDto } from './dto/update-card-review.dto.js';
import { isDue } from './is-due.js';
import { nextInterval, type PreviousReview } from './next-interval.js';

@Injectable()
export class CardReviewsService {
  constructor(
    @InjectRepository(CardReview)
    private readonly reviewRepository: Repository<CardReview>,
    @InjectRepository(Word)
    private readonly wordRepository: Repository<Word>,
    private readonly authenticationContext: AuthenticationContext,
  ) {}

  async createReview(
    wordId: number,
    { mode, rating }: CreateCardReviewDto,
  ): Promise<CardReview> {
    const isOwnWord = await this.wordRepository.existsBy({
      id: wordId,
      userId: this.authenticationContext.requireUser().id,
    });
    if (!isOwnWord) {
      throw new NotFoundException('Word not found');
    }

    const previous = await this.getPrevious(wordId, mode, new Date());
    const { id } = await this.reviewRepository.save({
      word: { id: wordId },
      mode,
      rating,
      intervalDays: nextInterval(previous, rating),
    });
    return this.reviewRepository.findOneByOrFail({ id });
  }

  /** 改評分：從再前一次的間隔重新算，不會多加倍一次 */
  async updateReview(
    id: number,
    { rating }: UpdateCardReviewDto,
  ): Promise<CardReview> {
    const review = await this.reviewRepository.findOne({
      where: {
        id,
        word: { userId: this.authenticationContext.requireUser().id },
      },
      relations: { word: true },
    });
    if (!review) {
      throw new NotFoundException('Card review not found');
    }

    const previous = await this.getPrevious(
      review.word.id,
      review.mode,
      review.reviewedAt,
      id,
    );
    await this.reviewRepository.update(id, {
      rating,
      intervalDays: nextInterval(previous, rating),
    });
    return this.reviewRepository.findOneByOrFail({ id });
  }

  /**
   * 這個字在這個模式最近一次的評分，沒評過是 null。有 beforeId 就只看比它早的
   *
   * @param at 這次評分的時間，用來判斷到期了沒
   */
  private async getPrevious(
    wordId: number,
    mode: CardMode,
    at: Date,
    beforeId?: number,
  ): Promise<PreviousReview | null> {
    const previous = await this.reviewRepository.findOne({
      where: {
        word: { id: wordId },
        mode,
        ...(beforeId !== undefined && { id: LessThan(beforeId) }),
      },
      order: { id: 'DESC' },
    });
    if (!previous) {
      return null;
    }
    const { intervalDays, reviewedAt } = previous;
    return { intervalDays, isDue: isDue(reviewedAt, intervalDays, at) };
  }
}
