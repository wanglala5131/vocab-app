import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiServiceUnavailableResponse,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';

import { IdRangePipe } from '../common/pipes/id-range.pipe.js';
import { DemoAiLimit } from '../demo/demo-ai-limit.decorator.js';
import { AiReviewService } from './ai-review.service.js';
import { CreatePracticeDto } from './dto/create-practice.dto.js';
import { ErrorStatsQueryDto } from './dto/error-stats-query.dto.js';
import { ReviewPracticeDto } from './dto/review-practice.dto.js';
import { UpdatePracticeDto } from './dto/update-practice.dto.js';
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
  @DemoAiLimit('grade')
  @ApiNotFoundResponse({ description: '找不到這句練習' })
  @ApiTooManyRequestsResponse({
    description: 'AI 額度用完，或 demo user 的次數用完',
  })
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
   * 改句子
   *
   * @remarks 句子有變就清掉批改，回到 pending；跟原本一樣就不動
   */
  @Patch('/practices/:id')
  @ApiNotFoundResponse({ description: '找不到這句練習' })
  updatePractice(
    @Param('id', ParseIntPipe, IdRangePipe) id: number,
    @Body() body: UpdatePracticeDto,
  ) {
    return this.practicesService.updatePractice(id, body);
  }

  /**
   * 自己填批改
   *
   * @remarks 例如從別的地方拿到的修改。新的批改取代舊的
   */
  @Put('/practices/:id/review')
  @ApiNotFoundResponse({ description: '找不到這句練習' })
  @ApiConflictResponse({ description: '錯誤類型不能用在這個字的語言' })
  reviewManually(
    @Param('id', ParseIntPipe, IdRangePipe) id: number,
    @Body() body: ReviewPracticeDto,
  ) {
    return this.practicesService.reviewManually(id, body);
  }

  /**
   * 錯誤統計
   *
   * @remarks 最近 days 天寫的句子裡，每種錯誤犯了幾次，多的排前面。只算有錯誤的類型
   */
  @Get('/practices/error-stats')
  getErrorStats(@Query() { language, days }: ErrorStatsQueryDto) {
    return this.practicesService.getErrorStats(language, days);
  }

  /** 刪除一句練習，它的錯誤一起刪掉 */
  @Delete('/practices/:id')
  @HttpCode(204)
  @ApiNotFoundResponse({ description: '找不到這句練習' })
  deletePractice(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.practicesService.deletePractice(id);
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
