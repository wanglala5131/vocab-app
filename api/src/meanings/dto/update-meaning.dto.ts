import { OmitType, PartialType } from '@nestjs/mapped-types';

import { IsBoolean, IsOptional } from 'class-validator';

import { CreateMeaningDto } from './create-meaning.dto.js';

export class UpdateMeaningDto extends PartialType(
  OmitType(CreateMeaningDto, ['examples', 'isPinned']),
) {
  // Not inherited: on update the examples are in the database, not the body,
  // so the pinned rule is checked in MeaningsService.updateMeaning (409).
  @IsBoolean()
  @IsOptional()
  isPinned?: boolean;
}
