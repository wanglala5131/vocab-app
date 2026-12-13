import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiConflictResponse, ApiNotFoundResponse } from '@nestjs/swagger';

import { IdRangePipe } from '../common/pipes/id-range.pipe.js';
import { CreateMeaningDto } from './dto/create-meaning.dto.js';
import { UpdateMeaningDto } from './dto/update-meaning.dto.js';
import { MeaningsService } from './meanings.service.js';

@Controller()
export class MeaningsController {
  constructor(private readonly meaningService: MeaningsService) {}

  /**
   * 刪除意思
   *
   * @remarks 底下的例句會一起刪掉
   */
  @Delete('/meanings/:id')
  @HttpCode(204)
  @ApiNotFoundResponse({ description: '找不到這個意思' })
  deleteMeaning(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.meaningService.deleteMeaning(id);
  }

  /**
   * 新增意思
   *
   * @remarks 可以一起帶例句
   */
  @Post('/words/:wordId/meanings')
  @ApiNotFoundResponse({ description: '找不到這個單字' })
  createMeaning(
    @Param('wordId', ParseIntPipe, IdRangePipe) wordId: number,
    @Body() meaning: CreateMeaningDto,
  ) {
    return this.meaningService.createMeaning(meaning, wordId);
  }

  /**
   * 修改意思
   *
   * @remarks 只送要改的欄位。例句用例句的 API
   */
  @Patch('/meanings/:id')
  @ApiNotFoundResponse({ description: '找不到這個意思' })
  @ApiConflictResponse({
    description: '要設成置頂，但這個意思還沒有例句',
  })
  updateMeaning(
    @Param('id', ParseIntPipe, IdRangePipe) id: number,
    @Body() meaning: UpdateMeaningDto,
  ) {
    return this.meaningService.updateMeaning(id, meaning);
  }
}
