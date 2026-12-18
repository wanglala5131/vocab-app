// 錯誤類型的固定清單，英文、日文各一份（2026-12-16 決定，見 design.md〈常犯錯誤統計〉）。
// 跟 db/practice_errors.sql 的 CHECK 一樣，改這裡要一起改

export const EN_ERROR_TYPES = [
  'tense',
  'article',
  'preposition',
  'number',
  'agreement',
  'word-choice',
  'word-order',
  'extra-word',
  'spelling',
  'other',
] as const;

export const JA_ERROR_TYPES = [
  'particle',
  'conjugation',
  'tense',
  'keigo',
  'word-choice',
  'word-order',
  'kanji-kana',
  'other',
] as const;

export const ALL_ERROR_TYPES = [
  ...new Set([...EN_ERROR_TYPES, ...JA_ERROR_TYPES]),
];

export type ErrorType =
  (typeof EN_ERROR_TYPES)[number] | (typeof JA_ERROR_TYPES)[number];
