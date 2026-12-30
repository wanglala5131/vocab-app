import {
  Body,
  Controller,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiNotFoundResponse } from '@nestjs/swagger';

import { IdRangePipe } from '../common/pipes/id-range.pipe.js';
import { CardReviewsService } from './card-reviews.service.js';
import { CreateCardReviewDto } from './dto/create-card-review.dto.js';
import { UpdateCardReviewDto } from './dto/update-card-review.dto.js';

@Controller()
export class CardReviewsController {
  constructor(private readonly cardReviewsService: CardReviewsService) {}

  /**
   * 評一張單字卡
   *
   * @remarks 依照上一次的間隔和這次的評分，算出幾天後再出現（intervalDays）。看字和聽聲音分開算
   */
  @Post('/words/:wordId/card-reviews')
  @ApiNotFoundResponse({ description: '找不到這個單字' })
  createReview(
    @Param('wordId', ParseIntPipe, IdRangePipe) wordId: number,
    @Body() body: CreateCardReviewDto,
  ) {
    return this.cardReviewsService.createReview(wordId, body);
  }

  /**
   * 改評分
   *
   * @remarks 回上一張改評分時用。間隔會重新算
   */
  @Patch('/card-reviews/:id')
  @ApiNotFoundResponse({ description: '找不到這次評分' })
  updateReview(
    @Param('id', ParseIntPipe, IdRangePipe) id: number,
    @Body() body: UpdateCardReviewDto,
  ) {
    return this.cardReviewsService.updateReview(id, body);
  }
}
