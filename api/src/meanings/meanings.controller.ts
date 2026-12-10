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

import { IdRangePipe } from '../common/pipes/id-range.pipe.js';
import { CreateMeaningDto } from './dto/create-meaning.dto.js';
import { UpdateMeaningDto } from './dto/update-meaning.dto.js';
import { MeaningsService } from './meanings.service.js';

@Controller()
export class MeaningsController {
  constructor(private readonly meaningService: MeaningsService) {}

  @Delete('/meanings/:id')
  @HttpCode(204)
  deleteMeaning(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.meaningService.deleteMeaning(id);
  }

  @Post('/words/:wordId/meanings')
  createMeaning(
    @Param('wordId', ParseIntPipe, IdRangePipe) wordId: number,
    @Body() meaning: CreateMeaningDto,
  ) {
    return this.meaningService.createMeaning(meaning, wordId);
  }

  @Patch('/meanings/:id')
  updateMeaning(
    @Param('id', ParseIntPipe, IdRangePipe) id: number,
    @Body() meaning: UpdateMeaningDto,
  ) {
    return this.meaningService.updateMeaning(id, meaning);
  }
}
