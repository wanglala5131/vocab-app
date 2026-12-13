import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { ApiNotFoundResponse } from '@nestjs/swagger';

import { IdRangePipe } from '../common/pipes/id-range.pipe.js';
import { CreateLinkDto } from '../words/dto/create-word.dto.js';
import { LinksService } from './links.service.js';

@Controller()
export class LinksController {
  constructor(private readonly linksService: LinksService) {}

  /** 新增連結 */
  @Post('/words/:wordId/links')
  @ApiNotFoundResponse({ description: '找不到這個單字' })
  createLink(
    @Param('wordId', ParseIntPipe, IdRangePipe) wordId: number,
    @Body() link: CreateLinkDto,
  ) {
    return this.linksService.createLink(link, wordId);
  }

  /** 刪除連結 */
  @Delete('/links/:id')
  @HttpCode(204)
  @ApiNotFoundResponse({ description: '找不到這個連結' })
  deleteLink(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.linksService.deleteLink(id);
  }
}
