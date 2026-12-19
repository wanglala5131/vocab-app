import { PickType } from '@nestjs/swagger';

import { CreatePracticeDto } from './create-practice.dto.js';

/** 只能改句子。要換字或換意思就刪掉重寫 */
export class UpdatePracticeDto extends PickType(CreatePracticeDto, [
  'sentence',
]) {}
