import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { ApiNotFoundResponse } from '@nestjs/swagger';

import { IdRangePipe } from '../common/pipes/id-range.pipe.js';
import { CreatePracticeDto } from './dto/create-practice.dto.js';
import { PracticesService } from './practices.service.js';

@Controller()
export class PracticesController {
  constructor(private readonly practicesService: PracticesService) {}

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
