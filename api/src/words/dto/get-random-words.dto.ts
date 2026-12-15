import { ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

import { WordLanguage } from '../entities/word.entity.js';

export class GetRandomWordsDto {
  /** 要從哪個語言抽 */
  @IsEnum(WordLanguage)
  language: WordLanguage;

  /** 要抽幾個字，1–50。單字不夠時有幾個回幾個 */
  @IsInt()
  @ApiPropertyOptional()
  @IsOptional()
  @Max(50)
  @Min(1)
  @Type(() => Number)
  count: number = 5;
}
