// 錯誤類型的固定清單，英文、日文各一份（2026-12-16 決定，見 design.md〈常犯錯誤統計〉）。
// 跟 db/practice_errors.sql 的 CHECK 一樣，改這裡要一起改

import { WordLanguage } from '../words/entities/word.entity.js';

export const EN_ERROR_TYPES = [
  'tense',
  'article',
  'preposition',
  'number',
  'agreement',
  'word-choice',
  'collocation',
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
  'collocation',
  'word-order',
  'kanji-kana',
  'other',
] as const;

export const ALL_ERROR_TYPES = [
  ...new Set([...EN_ERROR_TYPES, ...JA_ERROR_TYPES]),
];

export type ErrorType =
  (typeof EN_ERROR_TYPES)[number] | (typeof JA_ERROR_TYPES)[number];

const ERROR_TYPES_BY_LANGUAGE: Record<WordLanguage, readonly string[]> = {
  [WordLanguage.En]: EN_ERROR_TYPES,
  [WordLanguage.Ja]: JA_ERROR_TYPES,
};

/**
 * 整理 AI 給的錯誤類型：去掉空白、轉小寫，在這個語言的清單裡就照用；不在的話歸到 other，原本的放在 aiErrorType
 */
export function normalizeErrorType(
  language: WordLanguage,
  aiType: string,
): { errorType: ErrorType; aiErrorType: string | null } {
  const cleanedAiType = aiType.trim().toLowerCase();
  const existedErrorTypes = ERROR_TYPES_BY_LANGUAGE[language];
  if (existedErrorTypes.includes(cleanedAiType)) {
    return { errorType: cleanedAiType as ErrorType, aiErrorType: null };
  }
  return { errorType: 'other', aiErrorType: cleanedAiType };
}

/** 這個錯誤類型能不能用在這個語言。自己填批改時用，不在清單就擋（AI 批改則是歸到 other） */
export function isErrorTypeAllowed(
  language: WordLanguage,
  errorType: string,
): boolean {
  return ERROR_TYPES_BY_LANGUAGE[language].includes(errorType);
}

export const ERROR_TYPE_LANGUAGE_MESSAGE =
  "Error type is not allowed for this word's language";
