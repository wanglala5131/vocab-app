import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiNotFoundResponse,
  ApiServiceUnavailableResponse,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';

import { IdRangePipe } from '../common/pipes/id-range.pipe.js';
import { AiReviewService } from './ai-review.service.js';
import { CreatePracticeDto } from './dto/create-practice.dto.js';
import { PracticesService } from './practices.service.js';

@Controller()
export class PracticesController {
  constructor(
    private readonly practicesService: PracticesService,
    private readonly aiReviewService: AiReviewService,
  ) {}

  /**
   * AI 批改
   *
   * @remarks 已經批改過的也可以再批一次，新的批改取代舊的。AI 失敗時句子不變，可以再試
   */
  @Post('/practices/:id/ai-review')
  @HttpCode(200)
  @ApiNotFoundResponse({ description: '找不到這句練習' })
  @ApiTooManyRequestsResponse({ description: 'AI 額度用完' })
  @ApiBadGatewayResponse({ description: 'AI 回答的格式不對' })
  @ApiServiceUnavailableResponse({ description: 'AI 太忙、逾時或連不上' })
  aiReview(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.aiReviewService.review(id);
  }

  /**
   * 寫一句造句
   *
   * @remarks 存起來，狀態是 pending（等待批改）
   */
  @Post('/practices')
  @ApiNotFoundResponse({ description: '找不到這個單字' })
  createPractice(@Body() practice: CreatePracticeDto) {
    return this.practicesService.createPractice(practice);
  }

  /**
   * 列出一個字的練習
   *
   * @remarks 包含每一句的錯誤
   */
  @Get('/words/:wordId/practices')
  @ApiNotFoundResponse({ description: '找不到這個單字' })
  getWordPractices(@Param('wordId', ParseIntPipe, IdRangePipe) wordId: number) {
    return this.practicesService.getWordPractices(wordId);
  }
}
