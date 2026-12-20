import { ApiPropertyOptional } from '@nestjs/swagger';

import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { WordLanguage } from '../entities/word.entity.js';

export const SEARCH_MODES = ['text', 'meaning'] as const;
export type SearchMode = (typeof SEARCH_MODES)[number];

export class SearchWordsDto {
  /** 搜尋的文字，前後空白會去掉 */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  q: string;

  /** 只搜這個語言的單字 */
  @IsEnum(WordLanguage)
  language: WordLanguage;

  /**
   * `text`：文字有出現在單字、讀音、解釋、中文翻譯、同義詞裡（不呼叫 AI）。
   * `meaning`：用意思找（呼叫 AI 算搜尋文字的向量），只回最像的前 10 個，不分頁
   */
  @ApiPropertyOptional({ enum: SEARCH_MODES })
  @IsOptional()
  @IsIn(SEARCH_MODES)
  mode: SearchMode = 'text';

  /** 第幾頁，從 1 開始（只有 text 會分頁） */
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page: number = 1;

  /** 每頁幾個字，1–100（只有 text 會分頁） */
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Max(100)
  @Min(1)
  @Type(() => Number)
  pageSize: number = 20;
}
