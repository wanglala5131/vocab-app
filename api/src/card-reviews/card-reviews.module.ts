import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Word } from '../words/entities/word.entity.js';
import { CardReview } from './card-review.entity.js';
import { CardReviewsController } from './card-reviews.controller.js';
import { CardReviewsService } from './card-reviews.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([CardReview, Word])],
  controllers: [CardReviewsController],
  providers: [CardReviewsService],
})
export class CardReviewsModule {}
