import { CardRating } from './card-review.entity.js';
import { nextInterval } from './next-interval.js';

describe('nextInterval', () => {
  it.each([
    { rating: CardRating.Unknown, expected: 1 },
    { rating: CardRating.Fuzzy, expected: 1 },
    { rating: CardRating.Known, expected: 2 },
  ])('first review, $rating: $expected', ({ rating, expected }) => {
    expect(nextInterval(null, rating)).toBe(expected);
  });

  it.each([
    { isDue: true, rating: CardRating.Unknown, expected: 1 },
    { isDue: true, rating: CardRating.Fuzzy, expected: 8 },
    { isDue: true, rating: CardRating.Known, expected: 16 },
    { isDue: false, rating: CardRating.Unknown, expected: 1 },
    { isDue: false, rating: CardRating.Fuzzy, expected: 8 },
    { isDue: false, rating: CardRating.Known, expected: 8 },
  ])(
    'previous 8 days, due $isDue, $rating: $expected',
    ({ isDue, rating, expected }) => {
      expect(nextInterval({ intervalDays: 8, isDue }, rating)).toBe(expected);
    },
  );
});
