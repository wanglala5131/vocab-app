import { PickType } from '@nestjs/swagger';

import { IsEnum } from 'class-validator';

import { WordType } from '../entities/word.entity.js';
import { CreateWordDto } from './create-word.dto.js';

export class AiFillDto extends PickType(CreateWordDto, [
  'word',
  'language',
] as const) {
  /** 類型。這裡必填，因為不同類型要 AI 填的欄位不一樣 */
  @IsEnum(WordType)
  type: WordType;
}
