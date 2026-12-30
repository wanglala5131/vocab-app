import { CardRating } from './card-review.entity.js';

export interface PreviousReview {
  /** 上一次算出來的間隔 */
  intervalDays: number;
  /** 這次評分時到期了沒 */
  isDue: boolean;
}

/**
 * 算這次評分後，幾天後再出現
 *
 * @param previous 上一次的評分，第一次評是 null
 */
export function nextInterval(
  previous: PreviousReview | null,
  rating: CardRating,
): number {
  switch (rating) {
    case CardRating.Fuzzy:
      if (previous === null) {
        return 1;
      } else {
        return previous.intervalDays;
      }
    case CardRating.Known:
      if (previous === null) {
        return 2;
      }
      if (previous.isDue) {
        return previous.intervalDays * 2;
      }
      return previous.intervalDays;
    case CardRating.Unknown:
      return 1;
  }
}
