import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Validate,
  ValidateNested,
} from 'class-validator';

import { PinnedNeedsExamples } from '../validators/pinned-needs-example.validator.js';

export class CreateMeaningDto {
  /** 詞性，自由填寫，例如 noun、名詞 */
  @IsString()
  @IsOptional()
  partOfSpeech?: string;

  /** 解釋，任何語言都可以 */
  @IsString()
  @IsNotEmpty()
  definition: string;

  /** 中文翻譯 */
  @IsString()
  @IsOptional()
  translation?: string;

  /** 同義詞，一個字串，自由填寫（不是陣列） */
  @IsString()
  @IsOptional()
  synonyms?: string;

  /** 反義詞，一個字串，自由填寫（不是陣列） */
  @IsString()
  @IsOptional()
  antonyms?: string;

  /** 置頂，預設 false。設成 true 時，examples 至少要有一句，否則回 400 */
  @IsBoolean()
  @IsOptional()
  @Validate(PinnedNeedsExamples, {
    message: 'A pinned meaning must have at least one example',
  })
  isPinned?: boolean;

  @IsArray()
  @ValidateNested()
  @Type(() => CreateExampleDto)
  @IsOptional()
  examples?: CreateExampleDto[];
}

export class CreateExampleDto {
  @IsString()
  @IsNotEmpty()
  sentence: string;

  /** 筆記，例如翻譯或補充說明 */
  @IsString()
  @IsOptional()
  notes?: string;
}
