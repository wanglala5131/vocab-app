import { ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  Validate,
  ValidateNested,
} from 'class-validator';

import { INTEGER_MAX } from '../../common/constants.js';
import { OptionalNotNull } from '../../common/decorators/optional-not-null.decorator.js';
import {
  ALL_PARTS_OF_SPEECH,
  type PartOfSpeech,
} from '../../meanings/part-of-speech.js';
import { PinnedNeedsExamples } from '../../meanings/validators/pinned-needs-example.validator.js';
import { JlptLevel, WordType } from '../entities/word.entity.js';

/** 同一個 id 不能出現兩次。沒有 id 的（新增的）不算重複 */
const idOrSelf = (item: { id?: number } | null) => item?.id ?? item;

class ReplaceItemDto {
  /** 帶 id 是更新原本的，不帶是新增 */
  @IsInt()
  @Min(1)
  @Max(INTEGER_MAX)
  @OptionalNotNull()
  id?: number;
}

export class ReplaceLinkDto extends ReplaceItemDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  url: string;
}

export class ReplaceExampleDto extends ReplaceItemDto {
  @IsString()
  @IsNotEmpty()
  sentence: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsString()
  @IsOptional()
  notes: string | null = null;
}

export class ReplaceMeaningDto extends ReplaceItemDto {
  /** 要在這個單字的語言的清單裡，否則回 409 */
  @ApiPropertyOptional({ enum: ALL_PARTS_OF_SPEECH, nullable: true })
  @IsIn(ALL_PARTS_OF_SPEECH)
  @IsOptional()
  partOfSpeech: PartOfSpeech | null = null;

  @IsString()
  @IsNotEmpty()
  definition: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsString()
  @IsOptional()
  translation: string | null = null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsString()
  @IsOptional()
  synonyms: string | null = null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsString()
  @IsOptional()
  antonyms: string | null = null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsString()
  @IsOptional()
  collocations: string | null = null;

  /** 設成 true 時，examples 至少要有一句，否則回 400 */
  @IsBoolean()
  @Validate(PinnedNeedsExamples, {
    message: 'A pinned meaning must have at least one example',
  })
  isPinned: boolean;

  /** 這個意思全部的例句，沒列出來的會刪掉 */
  @IsArray()
  @ArrayUnique(idOrSelf)
  @ValidateNested({ each: true })
  @Type(() => ReplaceExampleDto)
  examples: ReplaceExampleDto[];
}

/**
 * 整份取代：選填的欄位沒送就是清空（null），陣列裡沒列出來的就是刪掉。
 * 陣列一定要送，少送不能當成「全部刪掉」。語言不能改，所以沒有 language
 */
export class ReplaceWordDto {
  @IsString()
  @IsNotEmpty()
  word: string;

  @IsEnum(WordType)
  type: WordType;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsString()
  @IsOptional()
  phonetic: string | null = null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsString()
  @IsOptional()
  reading: string | null = null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsString()
  @IsOptional()
  pitchAccent: string | null = null;

  @ApiPropertyOptional({ enum: JlptLevel, nullable: true })
  @IsEnum(JlptLevel)
  @IsOptional()
  jlptLevel: JlptLevel | null = null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsString()
  @IsOptional()
  conjugation: string | null = null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsString()
  @IsOptional()
  notes: string | null = null;

  /** 全部的連結，沒列出來的會刪掉 */
  @IsArray()
  @ArrayUnique(idOrSelf)
  @ValidateNested({ each: true })
  @Type(() => ReplaceLinkDto)
  links: ReplaceLinkDto[];

  /** 全部的意思，沒列出來的會刪掉，連到它的造句練習也會一起刪掉 */
  @IsArray()
  @ArrayUnique(idOrSelf)
  @ValidateNested({ each: true })
  @Type(() => ReplaceMeaningDto)
  meanings: ReplaceMeaningDto[];
}
