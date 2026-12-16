// 詞性的固定清單，英文、日文各一份（2026-12-16 決定）。存英文代碼，畫面上翻成中文
// 前端 web/src/app/words/word.constants.ts 有同樣的清單和中文名稱，改這裡要一起改

import { WordLanguage } from '../words/entities/word.entity.js';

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

const PARTS_OF_SPEECH_BY_LANGUAGE: Record<WordLanguage, readonly string[]> = {
  [WordLanguage.En]: EN_PARTS_OF_SPEECH,
  [WordLanguage.Ja]: JA_PARTS_OF_SPEECH,
};

/**
 * 詞性能不能用在這個語言的單字上。沒填（undefined、null）一律可以，因為詞性是選填的。
 * 三個寫入詞性的地方共用：POST /words（DTO，400）、POST /words/:wordId/meanings 和 PATCH /meanings/:id（service，409）
 */
export function isPartOfSpeechAllowed(
  language: WordLanguage,
  partOfSpeech: string | null | undefined,
): boolean {
  if (partOfSpeech === undefined || partOfSpeech === null) {
    return true;
  }
  return PARTS_OF_SPEECH_BY_LANGUAGE[language].includes(partOfSpeech);
}

export const PART_OF_SPEECH_LANGUAGE_MESSAGE =
  "Part of speech is not allowed for this word's language";
