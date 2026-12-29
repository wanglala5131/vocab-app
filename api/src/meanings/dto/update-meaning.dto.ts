import { OmitType, PartialType } from '@nestjs/swagger';

import { IsBoolean } from 'class-validator';

import { OptionalNotNull } from '../../common/decorators/optional-not-null.decorator.js';
import { CreateMeaningDto } from './create-meaning.dto.js';

export class UpdateMeaningDto extends PartialType(
  OmitType(CreateMeaningDto, ['examples', 'isPinned']),
  // 預設連 null 也跳過檢查，definition 會到資料庫的 NOT NULL 才失敗（500）
  { skipNullProperties: false },
) {
  // Not inherited: on update the examples are in the database, not the body,
  // so the pinned rule is checked in MeaningsService.updateMeaning (409).
  /** 置頂。設成 true 時，這個意思在資料庫裡至少要有一句例句，否則回 409 */
  @IsBoolean()
  @OptionalNotNull()
  isPinned?: boolean;
}
