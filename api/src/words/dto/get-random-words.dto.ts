import { ApiPropertyOptional } from '@nestjs/swagger';

import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

import { CardMode } from '../../card-reviews/card-review.entity.js';
import { WordLanguage, WordType } from '../entities/word.entity.js';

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

  /** 看字（read）或聽聲音（listen），兩種的熟悉度分開算 */
  @ApiPropertyOptional({ enum: CardMode })
  @IsOptional()
  @IsEnum(CardMode)
  mode: CardMode = CardMode.Read;

  /**
   * 只從這些類型抽，可以多選：`?type=word&type=phrase`。不傳就是全部類型
   *
   * @remarks 網址裡同名參數出現兩次以上才是陣列，只有一個時是字串，所以先統一轉成陣列
   */
  @ApiPropertyOptional({ enum: WordType, isArray: true })
  @IsOptional()
  @IsEnum(WordType, { each: true })
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value) ? value : [value],
  )
  type?: WordType[];
}
