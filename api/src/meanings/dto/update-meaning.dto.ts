import { OmitType, PartialType } from '@nestjs/swagger';

import { IsBoolean, IsOptional } from 'class-validator';

import { CreateMeaningDto } from './create-meaning.dto.js';

export class UpdateMeaningDto extends PartialType(
  OmitType(CreateMeaningDto, ['examples', 'isPinned']),
) {
  // Not inherited: on update the examples are in the database, not the body,
  // so the pinned rule is checked in MeaningsService.updateMeaning (409).
  /** 置頂。設成 true 時，這個意思在資料庫裡至少要有一句例句，否則回 409 */
  @IsBoolean()
  @IsOptional()
  isPinned?: boolean;
}
