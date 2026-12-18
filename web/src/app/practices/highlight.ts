/** 一段文字。marked 為 true 的要標出來 */
export interface Segment {
  text: string;
  marked: boolean;
}

/**
 * 把 text 切成好幾段，parts 出現的地方標出來，用來在句子裡標出寫錯和改正的部分。
 * 每個 part 找第一個還沒被標過的位置；找不到（AI 寫的和句子對不上）就不標
 */
export function highlight(text: string, parts: readonly string[]): Segment[] {
  const ranges: [number, number][] = [];
  for (const part of parts) {
    if (!part) {
      continue;
    }
    let from = 0;
    while (from <= text.length - part.length) {
      const start = text.indexOf(part, from);
      if (start < 0) {
        break;
      }
      const end = start + part.length;
      if (ranges.every(([s, e]) => end <= s || start >= e)) {
        ranges.push([start, end]);
        break;
      }
      from = start + 1;
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);

  const segments: Segment[] = [];
  let cursor = 0;
  for (const [start, end] of ranges) {
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), marked: false });
    }
    segments.push({ text: text.slice(start, end), marked: true });
    cursor = end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), marked: false });
  }
  return segments;
}
