import { PartialType } from '@nestjs/swagger';

import { CreateExampleDto } from '../../meanings/dto/create-meaning.dto.js';

export class UpdateExampleDto extends PartialType(CreateExampleDto, {
  // 預設連 null 也跳過檢查，sentence 會到資料庫的 NOT NULL 才失敗（500）
  skipNullProperties: false,
}) {}
