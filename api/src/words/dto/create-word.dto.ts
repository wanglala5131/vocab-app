import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Validate,
  ValidateNested,
} from 'class-validator';

import { OptionalNotNull } from '../../common/decorators/optional-not-null.decorator.js';
import { CreateMeaningDto } from '../../meanings/dto/create-meaning.dto.js';
import { PART_OF_SPEECH_LANGUAGE_MESSAGE } from '../../meanings/part-of-speech.js';
import { PartOfSpeechMatchesLanguage } from '../../meanings/validators/part-of-speech-matches-language.validator.js';
import { JlptLevel, WordLanguage, WordType } from '../entities/word.entity.js';

export class CreateWordDto {
  @IsString()
  @IsNotEmpty()
  word: string;

  @IsEnum(WordLanguage)
  language: WordLanguage;

  /** 類型：word 單字、phrase 片語、grammar 文法。不帶就是 word */
  @IsEnum(WordType)
  @OptionalNotNull()
  type?: WordType;

  /** 英文：音標，例如 /rʌn/ */
  @IsString()
  @IsOptional()
  phonetic?: string;

  /** 日文：讀音（假名），例如 あめ */
  @IsString()
  @IsOptional()
  reading?: string;

  /** 日文：重音。音調在第幾拍之後下降，0 是不下降（平板型）。例如 雨 あめ 1、飴 あめ 0。有好幾個就用逗號隔開，例如 0,2 */
  @IsString()
  @IsOptional()
  pitchAccent?: string;

  /** 日文：JLPT 等級 */
  @IsEnum(JlptLevel)
  @IsOptional()
  jlptLevel?: JlptLevel;

  /** 動詞變化，英日都可以，自由填寫。例如 ran, run／書かない */
  @IsString()
  @IsOptional()
  conjugation?: string;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsArray()
  @ValidateNested()
  @Type(() => CreateLinkDto)
  @OptionalNotNull()
  links?: CreateLinkDto[];

  /** 每個意思的詞性都要在這個語言的清單裡，否則回 400 */
  @IsArray()
  @ValidateNested()
  @Type(() => CreateMeaningDto)
  @Validate(PartOfSpeechMatchesLanguage, {
    message: PART_OF_SPEECH_LANGUAGE_MESSAGE,
  })
  @OptionalNotNull()
  meanings?: CreateMeaningDto[];
}

export class CreateLinkDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  url: string;
}
