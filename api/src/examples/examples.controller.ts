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
import { CreateExampleDto } from '../meanings/dto/create-meaning.dto.js';
import { UpdateExampleDto } from './dto/update-example.dto.js';
import { ExamplesService } from './examples.service.js';

@Controller()
export class ExamplesController {
  constructor(private readonly examplesService: ExamplesService) {}

  @Post('/meanings/:meaningId/examples')
  createExample(
    @Param('meaningId', ParseIntPipe, IdRangePipe) meaningId: number,
    @Body() example: CreateExampleDto,
  ) {
    return this.examplesService.createExample(example, meaningId);
  }

  @Patch('/examples/:id')
  updateExample(
    @Param('id', ParseIntPipe, IdRangePipe) id: number,
    @Body() example: UpdateExampleDto,
  ) {
    return this.examplesService.updateExample(id, example);
  }

  @Delete('/examples/:id')
  @HttpCode(204)
  deleteExample(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.examplesService.deleteExample(id);
  }
}
