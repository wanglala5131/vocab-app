import { IsEnum } from 'class-validator';

import { CardMode, CardRating } from '../card-review.entity.js';

export class CreateCardReviewDto {
  /** 看字（read）或聽聲音（listen） */
  @IsEnum(CardMode)
  mode: CardMode;

  /** 不認得、模糊、認得 */
  @IsEnum(CardRating)
  rating: CardRating;
}
