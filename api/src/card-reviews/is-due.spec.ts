import { isDue } from './is-due.js';

describe('isDue', () => {
  const reviewedAt = new Date('2026-12-30T22:00:00+08:00');

  it.each([
    ['same day', '2026-12-30T23:59:00+08:00', 1, false],
    ['next day in Taiwan', '2026-12-31T00:00:00+08:00', 1, true],
    ['one day early', '2026-12-31T23:59:00+08:00', 2, false],
    ['overdue', '2027-01-05T08:00:00+08:00', 2, true],
  ])('%s', (_name, now, intervalDays, expected) => {
    expect(isDue(reviewedAt, intervalDays, new Date(now))).toBe(expected);
  });
});
