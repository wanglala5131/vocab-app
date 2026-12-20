import { ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

import { WordLanguage } from '../entities/word.entity.js';

export class GetWordsDto {
  /** 只列出這個語言的單字，不帶就列出全部 */
  @IsEnum(WordLanguage)
  @IsOptional()
  language?: WordLanguage;

  /** 第幾頁，從 1 開始。超過最後一頁時 items 是空陣列 */
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page: number = 1;

  /** 每頁幾個字，1–100 */
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Max(100)
  @Min(1)
  @Type(() => Number)
  pageSize: number = 20;
}
