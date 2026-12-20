import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiConflictResponse, ApiNotFoundResponse } from '@nestjs/swagger';

import { IdRangePipe } from '../common/pipes/id-range.pipe.js';
import { BackfillEmbeddingsQueryDto } from './dto/backfill-embeddings-query.dto.js';
import { CreateMeaningDto } from './dto/create-meaning.dto.js';
import { UpdateMeaningDto } from './dto/update-meaning.dto.js';
import { EmbeddingsService } from './embeddings.service.js';
import { MeaningsService } from './meanings.service.js';

@Controller()
export class MeaningsController {
  constructor(
    private readonly meaningService: MeaningsService,
    private readonly embeddingsService: EmbeddingsService,
  ) {}

  /**
   * 補算意思的向量
   *
   * @remarks 補向量是空的意思（新增時算失敗的、還沒算過的），一次最多 100 個。`remaining` 不是 0 就再呼叫一次。帶 `?all=true` 會先清掉所有向量，從頭重算
   */
  @Post('/meanings/embeddings/backfill')
  @HttpCode(200)
  backfillEmbeddings(@Query() { all }: BackfillEmbeddingsQueryDto) {
    return this.embeddingsService.backfillEmbeddings(all);
  }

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
