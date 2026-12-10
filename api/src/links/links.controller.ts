import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';

import { IdRangePipe } from '../common/pipes/id-range.pipe.js';
import { CreateLinkDto } from '../words/dto/create-word.dto.js';
import { LinksService } from './links.service.js';

@Controller()
export class LinksController {
  constructor(private readonly linksService: LinksService) {}

  @Post('/words/:wordId/links')
  createLink(
    @Param('wordId', ParseIntPipe, IdRangePipe) wordId: number,
    @Body() link: CreateLinkDto,
  ) {
    return this.linksService.createLink(link, wordId);
  }

  @Delete('/links/:id')
  @HttpCode(204)
  deleteLink(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.linksService.deleteLink(id);
  }
}
