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
import { ApiConflictResponse, ApiNotFoundResponse } from '@nestjs/swagger';

import { IdRangePipe } from '../common/pipes/id-range.pipe.js';
import { CreateWordDto } from './dto/create-word.dto.js';
import { GetRandomWordsDto } from './dto/get-random-words.dto.js';
import { GetWordsDto } from './dto/get-words.dto.js';
import { UpdateWordDto } from './dto/update-word.dto.js';
import { WordsService } from './words.service.js';

@Controller('words')
export class WordsController {
  constructor(private readonly wordsService: WordsService) {}

  /**
   * 列出單字
   *
   * @remarks 只回單字本身的欄位，不含意思、例句、連結。要看完整內容用 GET /words/{id}
   */
  @Get()
  getWords(@Query() query: GetWordsDto) {
    return this.wordsService.getWords(query.language);
  }
  /**
   * 新增單字
   *
   * @remarks 可以一起帶意思（含例句）和連結。全部存成功才算數，其中一個失敗就全部不存
   */
  @Post()
  @ApiConflictResponse({ description: '同一個語言已經有這個字' })
  createWord(@Body() word: CreateWordDto) {
    return this.wordsService.createWord(word);
  }
  /**
   * 隨機抽單字
   *
   * @remarks 給單字卡用。從一個語言隨機抽 count 個，抽到哪些字、什麼順序都是隨機的。每個字帶著全部的意思（置頂的排前面）和例句，單字卡背面要用；不含連結
   */
  @Get('/random')
  getRandomWords(@Query() query: GetRandomWordsDto) {
    const { language, count, type } = query;
    return this.wordsService.getRandomWords(language, count, type);
  }
  /**
   * 查看一個單字
   *
   * @remarks 包含意思（置頂的排前面）、每個意思的例句、連結
   */
  @Get(':id')
  @ApiNotFoundResponse({ description: '找不到這個單字' })
  getWord(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.wordsService.getWord(id);
  }
  /**
   * 修改單字
   *
   * @remarks 只送要改的欄位。只能改單字本身，意思、例句、連結用各自的 API
   */
  @Patch(':id')
  @ApiNotFoundResponse({ description: '找不到這個單字' })
  @ApiConflictResponse({ description: '改完會跟同語言的另一個字重複' })
  updateWord(
    @Param('id', ParseIntPipe, IdRangePipe) id: number,
    @Body() word: UpdateWordDto,
  ) {
    return this.wordsService.updateWord(id, word);
  }
  /**
   * 刪除單字
   *
   * @remarks 底下的意思、例句、連結會一起刪掉
   */
  @Delete(':id')
  @HttpCode(204)
  @ApiNotFoundResponse({ description: '找不到這個單字' })
  deleteWord(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.wordsService.deleteWord(id);
  }
}
