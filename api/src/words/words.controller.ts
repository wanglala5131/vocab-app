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
  Query,
} from '@nestjs/common';

import { IdRangePipe } from '../common/pipes/id-range.pipe.js';
import { CreateWordDto } from './dto/create-word.dto.js';
import { GetWordsDto } from './dto/get-words.dto.js';
import { UpdateWordDto } from './dto/update-word.dto.js';
import { WordsService } from './words.service.js';

@Controller('words')
export class WordsController {
  constructor(private readonly wordsService: WordsService) {}

  @Get()
  getWords(@Query() query: GetWordsDto) {
    return this.wordsService.getWords(query.language);
  }
  @Post()
  createWord(@Body() word: CreateWordDto) {
    return this.wordsService.createWord(word);
  }
  @Get(':id')
  getWord(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.wordsService.getWord(id);
  }
  @Patch(':id')
  updateWord(
    @Param('id', ParseIntPipe, IdRangePipe) id: number,
    @Body() word: UpdateWordDto,
  ) {
    return this.wordsService.updateWord(id, word);
  }
  @Delete(':id')
  @HttpCode(204)
  deleteWord(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.wordsService.deleteWord(id);
  }
}
