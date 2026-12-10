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
  @IsString()
  @IsOptional()
  partOfSpeech?: string;

  @IsString()
  @IsNotEmpty()
  definition: string;

  @IsString()
  @IsOptional()
  translation?: string;

  @IsString()
  @IsOptional()
  synonyms?: string;

  @IsString()
  @IsOptional()
  antonyms?: string;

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

  @IsString()
  @IsOptional()
  notes?: string;
}
