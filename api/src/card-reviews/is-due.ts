const DAY_MS = 24 * 60 * 60 * 1000;
const TAIWAN_OFFSET_MS = 8 * 60 * 60 * 1000;

/** 從 1970-01-01 起算，台灣日期的第幾天 */
function taiwanDay(date: Date): number {
  return Math.floor((date.getTime() + TAIWAN_OFFSET_MS) / DAY_MS);
}

/** 到期了沒。照台灣的日期算，不看幾點：昨天晚上評的、間隔 1 天，今天早上就到期。
 * WordsService.getRandomWords 的 SQL 有一樣的規則 */
export function isDue(
  reviewedAt: Date,
  intervalDays: number,
  now: Date,
): boolean {
  return taiwanDay(now) >= taiwanDay(reviewedAt) + intervalDays;
}
