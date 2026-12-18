import { ApiProperty } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { ALL_ERROR_TYPES, type ErrorType } from '../error-types.js';

export class ReviewErrorDto {
  /** 原句裡寫錯的部分 */
  @IsString()
  @IsNotEmpty()
  original: string;

  /** 改成什麼 */
  @IsString()
  @IsNotEmpty()
  correction: string;

  /** 為什麼錯。顯而易見的錯誤可以不寫 */
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  explanation?: string;

  /** 錯誤類型，要在這個字的語言的清單裡（見 error-types.ts） */
  @ApiProperty({ enum: ALL_ERROR_TYPES })
  @IsIn(ALL_ERROR_TYPES)
  errorType: ErrorType;
}

export class ReviewPracticeDto {
  /** 改正後的句子。完全正確就跟原句一樣 */
  @IsString()
  @IsNotEmpty()
  correctedSentence: string;

  /** 更自然的說法 */
  @IsString()
  @IsNotEmpty()
  // 選填，但有說明時一定要有（資料庫的 CHECK 也會擋）
  @ValidateIf(
    (review: ReviewPracticeDto) =>
      review.naturalSentence !== undefined ||
      review.naturalExplanation !== undefined,
  )
  naturalSentence?: string;

  /** 為什麼更自然的說法比較自然。要有 naturalSentence 才能填 */
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  naturalExplanation?: string;

  /** 錯誤，完全正確就是空陣列 */
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReviewErrorDto)
  errors: ReviewErrorDto[];
}
