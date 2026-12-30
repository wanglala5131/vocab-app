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
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiServiceUnavailableResponse,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';

import { IdRangePipe } from '../common/pipes/id-range.pipe.js';
import { DemoAiLimit } from '../demo/demo-ai-limit.decorator.js';
import { AiFillService } from './ai-fill.service.js';
import { AiFillQueryDto } from './dto/ai-fill-query.dto.js';
import { AiFillDto } from './dto/ai-fill.dto.js';
import { CreateWordDto } from './dto/create-word.dto.js';
import { GetRandomWordsDto } from './dto/get-random-words.dto.js';
import { GetWordsDto } from './dto/get-words.dto.js';
import { ReplaceWordDto } from './dto/replace-word.dto.js';
import { SearchWordsDto } from './dto/search-words.dto.js';
import { UpdateWordDto } from './dto/update-word.dto.js';
import { SearchService } from './search.service.js';
import { WordsService } from './words.service.js';

@Controller('words')
export class WordsController {
  constructor(
    private readonly wordsService: WordsService,
    private readonly aiFillService: AiFillService,
    private readonly searchService: SearchService,
  ) {}

  /**
   * 搜尋單字
   *
   * @remarks `mode=text`（預設）找文字有出現的字，分頁；`mode=meaning` 用意思找，只回最像的前 10 個，會呼叫 AI。要寫在 `GET /words/{id}` 前面，不然 `search` 會被當成 id
   */
  @Get('search')
  @ApiTooManyRequestsResponse({ description: 'mode=meaning：AI 額度用完' })
  @ApiServiceUnavailableResponse({
    description: 'mode=meaning：AI 太忙或逾時',
  })
  search(@Query() query: SearchWordsDto) {
    return this.searchService.search(query);
  }

  /**
   * 列出單字
   *
   * @remarks 只回單字本身的欄位，不含意思、例句、連結。要看完整內容用 GET /words/{id}
   */
  @Get()
  getWords(@Query() query: GetWordsDto) {
    return this.wordsService.getWords(query);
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
   * AI 補字
   *
   * @remarks 請 AI 產生讀音、意思、例句等建議內容。只回傳，不會存進單字；確認後再用 POST /words 新增。同一個字、語言、類型補過就用快取，帶 `?refetch=true` 會重問 AI 並取代快取
   */
  @Post('ai-fill')
  @HttpCode(200)
  @DemoAiLimit('fill')
  @ApiTooManyRequestsResponse({
    description: 'AI 額度用完，或 demo user 的次數用完',
  })
  @ApiBadGatewayResponse({ description: 'AI 回答的格式不對' })
  @ApiServiceUnavailableResponse({ description: 'AI 太忙、逾時或連不上' })
  aiFill(@Body() body: AiFillDto, @Query() { refetch }: AiFillQueryDto) {
    return this.aiFillService.fill(body, refetch);
  }
  /**
   * 抽單字
   *
   * @remarks 給單字卡用。從一個語言抽 count 個，已學會的字不抽。照 mode（看字或聽聲音）的評分，到期的先抽，再來沒看過的，還不夠才抽沒到期的；同一級隨機。每個字帶著全部的意思（置頂的排前面）和例句，單字卡背面要用；不含連結
   */
  @Get('/random')
  getRandomWords(@Query() query: GetRandomWordsDto) {
    const { language, count, mode, type } = query;
    return this.wordsService.getRandomWords(language, count, mode, type);
  }
  /**
   * 查看一個單字
   *
   * @remarks 包含意思（置頂的排前面）、每個意思的例句、連結，日文多帶 Kanjium 的重音（kanjiumAccent，查不到是 null）
   */
  @Get(':id')
  @ApiNotFoundResponse({ description: '找不到這個單字' })
  getWord(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.wordsService.getWordWithKanjiumAccent(id);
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
   * 儲存整個單字（編輯頁用）
   *
   * @remarks 整份取代，在同一個交易裡完成。意思、例句、連結帶 id 是更新、不帶是新增、沒列出來的會刪掉
   */
  @Put(':id')
  @ApiNotFoundResponse({
    description: '找不到這個單字，或裡面的 id 不屬於這個單字',
  })
  @ApiConflictResponse({
    description: '改完會跟同語言的另一個字重複，或詞性不符合單字的語言',
  })
  replaceWord(
    @Param('id', ParseIntPipe, IdRangePipe) id: number,
    @Body() word: ReplaceWordDto,
  ) {
    return this.wordsService.replaceWord(id, word);
  }
  /**
   * 刪除單字
   *
   * @remarks 底下的意思、例句、連結、練習過的句子、單字卡的評分會一起刪掉
   */
  @Delete(':id')
  @HttpCode(204)
  @ApiNotFoundResponse({ description: '找不到這個單字' })
  deleteWord(@Param('id', ParseIntPipe, IdRangePipe) id: number) {
    return this.wordsService.deleteWord(id);
  }
}
