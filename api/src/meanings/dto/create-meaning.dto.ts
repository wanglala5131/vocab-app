import { ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Validate,
  ValidateNested,
} from 'class-validator';

import { OptionalNotNull } from '../../common/decorators/optional-not-null.decorator.js';
import { ALL_PARTS_OF_SPEECH, type PartOfSpeech } from '../part-of-speech.js';
import { PinnedNeedsExamples } from '../validators/pinned-needs-example.validator.js';

export class CreateMeaningDto {
  /** 詞性，從固定清單選。英文、日文的清單不同（見 part-of-speech.ts），可以不填 */
  @ApiPropertyOptional({ enum: ALL_PARTS_OF_SPEECH })
  @IsIn(ALL_PARTS_OF_SPEECH)
  @IsOptional()
  partOfSpeech?: PartOfSpeech;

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

  /** 常見搭配，一個字串，自由填寫（不是陣列） */
  @IsString()
  @IsOptional()
  collocations?: string;

  /** 置頂，預設 false。設成 true 時，examples 至少要有一句，否則回 400 */
  @IsBoolean()
  @OptionalNotNull()
  @Validate(PinnedNeedsExamples, {
    message: 'A pinned meaning must have at least one example',
  })
  isPinned?: boolean;

  @IsArray()
  @ValidateNested()
  @Type(() => CreateExampleDto)
  @OptionalNotNull()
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
