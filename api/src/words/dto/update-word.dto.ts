import { OmitType, PartialType } from '@nestjs/mapped-types';

import { CreateWordDto } from './create-word.dto.js';

// Only the word's own fields. Meanings, examples and links have their own APIs.
export class UpdateWordDto extends PartialType(
  OmitType(CreateWordDto, ['meanings', 'links']),
) {}
