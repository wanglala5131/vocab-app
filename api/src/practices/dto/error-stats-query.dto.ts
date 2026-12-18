import { ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

import { WordLanguage } from '../../words/entities/word.entity.js';

export class ErrorStatsQueryDto {
  @IsEnum(WordLanguage)
  language: WordLanguage;

  /** 最近幾天寫的句子，1–365 */
  @ApiPropertyOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  @Type(() => Number)
  @IsOptional()
  days: number = 30;
}
