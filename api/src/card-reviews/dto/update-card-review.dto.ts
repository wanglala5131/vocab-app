import { PickType } from '@nestjs/swagger';

import { CreateCardReviewDto } from './create-card-review.dto.js';

export class UpdateCardReviewDto extends PickType(CreateCardReviewDto, [
  'rating',
]) {}
