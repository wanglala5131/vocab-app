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
import { CreateExampleDto } from '../meanings/dto/create-meaning.dto.js';
import { UpdateExampleDto } from './dto/update-example.dto.js';
import { ExamplesService } from './examples.service.js';

@Controller()
export class ExamplesController {
  constructor(private readonly examplesService: ExamplesService) {}

  /** 新增例句 */
  @Post('/meanings/:meaningId/examples')
  @ApiNotFoundResponse({ description: '找不到這個意思' })
  createExample(
    @Param('meaningId', ParseIntPipe, IdRangePipe) meaningId: number,
    @Body() example: CreateExampleDto,
  ) {
    return this.examplesService.createExample(example, meaningId);
  }

  /**
   * 修改例句
   *
   * @remarks 只送要改的欄位
   */
  @Patch('/examples/:id')
  @ApiNotFoundResponse({ description: '找不到這個例句' })
  updateExample(
    @Param('id', ParseIntPipe, IdRangePipe) id: number,
    @Body() example: UpdateExampleDto,
  ) {
    return this.examplesService.updateExample(id, example);
  }

  /** 刪除例句 */
  @Delete('/examples/:id')
  @HttpCode(204)
  @ApiNotFoundResponse({ description: '找不到這個例句' })
  @ApiConflictResponse({ description: '這是置頂意思的最後一句例句，不能刪' })
  deleteExample(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.examplesService.deleteExample(id);
  }
}
