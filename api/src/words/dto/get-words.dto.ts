import { IsEnum, IsOptional } from 'class-validator';

import { WordLanguage } from '../entities/word.entity.js';

export class GetWordsDto {
  /** 只列出這個語言的單字，不帶就列出全部 */
  @IsEnum(WordLanguage)
  @IsOptional()
  language?: WordLanguage;
}
