import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

import { CreateMeaningDto } from '../../meanings/dto/create-meaning.dto.js';
import { JlptLevel, WordLanguage } from '../entities/word.entity.js';

export class CreateWordDto {
  @IsString()
  @IsNotEmpty()
  word: string;

  @IsEnum(WordLanguage)
  language: WordLanguage;

  @IsString()
  @IsOptional()
  phonetic?: string;

  @IsString()
  @IsOptional()
  reading?: string;

  @IsInt()
  @IsOptional()
  pitchAccent?: number;

  @IsEnum(JlptLevel)
  @IsOptional()
  jlptLevel?: JlptLevel;

  @IsString()
  @IsOptional()
  conjugation?: string;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsArray()
  @ValidateNested()
  @Type(() => CreateLinkDto)
  @IsOptional()
  links?: CreateLinkDto[];

  @IsArray()
  @ValidateNested()
  @Type(() => CreateMeaningDto)
  @IsOptional()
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
