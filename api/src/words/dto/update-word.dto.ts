import { OmitType, PartialType } from '@nestjs/swagger';

import { IsBoolean } from 'class-validator';

import { OptionalNotNull } from '../../common/decorators/optional-not-null.decorator.js';
import { CreateWordDto } from './create-word.dto.js';

// Only the word's own fields. Meanings, examples and links have their own APIs.
export class UpdateWordDto extends PartialType(
  OmitType(CreateWordDto, ['meanings', 'links']),
  // 預設連 null 也跳過檢查，word、language 會到資料庫的 NOT NULL 才失敗（500）
  { skipNullProperties: false },
) {
  /**
   * 已學會。true 的字不會被 GET /words/random 抽到
   */
  @OptionalNotNull()
  @IsBoolean()
  isLearned?: boolean;
}
