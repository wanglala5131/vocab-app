// 詞性的固定清單，英文、日文各一份（2026-12-16 決定）。存英文代碼，畫面上翻成中文
// 前端 web/src/app/words/word.constants.ts 有同樣的清單和中文名稱，改這裡要一起改

export const EN_PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'preposition',
  'conjunction',
  'interjection',
  'other',
] as const;

export const JA_PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'i-adjective',
  'na-adjective',
  'adverb',
  'particle',
  'auxiliary-verb',
  'conjunction',
  'interjection',
  'adnominal',
  'other',
] as const;

/**
 * 英日合起來的清單（去掉重複）。DTO 只看得到 body，不一定知道單字是哪個語言，
 * 所以 DTO 先用這份擋掉完全不存在的值；依語言的檢查另外做
 */
export const ALL_PARTS_OF_SPEECH = [
  ...new Set([...EN_PARTS_OF_SPEECH, ...JA_PARTS_OF_SPEECH]),
];

export type PartOfSpeech =
  (typeof EN_PARTS_OF_SPEECH)[number] | (typeof JA_PARTS_OF_SPEECH)[number];
