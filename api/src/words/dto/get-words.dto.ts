import { IsEnum, IsOptional } from 'class-validator';

import { WordLanguage } from '../entities/word.entity.js';

export class GetWordsDto {
  @IsEnum(WordLanguage)
  @IsOptional()
  language?: WordLanguage;
}
