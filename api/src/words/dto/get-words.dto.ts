import { ApiPropertyOptional } from '@nestjs/swagger';

import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

import { WordLanguage } from '../entities/word.entity.js';

export class GetWordsDto {
  /** 只列出這個語言的單字，不帶就列出全部 */
  @IsEnum(WordLanguage)
  @IsOptional()
  language?: WordLanguage;

  /**
   * `true` 只列已學會的，`false` 只列還沒學會的，不帶就列出全部
   *
   * @remarks 網址裡的值都是字串，只轉 `true`、`false`，其他的留給 `@IsBoolean` 回 400
   */
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  learned?: boolean;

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
