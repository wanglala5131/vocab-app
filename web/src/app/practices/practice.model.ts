// 對應後端 API 回傳的 JSON（api/src/practices/entities/practice.entity.ts）

import { Meaning } from '../words/word.model';

export type PracticeStatus = 'pending' | 'reviewed';
export type ReviewedBy = 'ai' | 'manual';
/** 英日合起來的錯誤類型代碼，各語言能用哪些見 practice.constants.ts */
export type ErrorType =
  | 'tense'
  | 'article'
  | 'preposition'
  | 'number'
  | 'agreement'
  | 'word-choice'
  | 'collocation'
  | 'word-order'
  | 'extra-word'
  | 'spelling'
  | 'particle'
  | 'conjugation'
  | 'keigo'
  | 'kanji-kana'
  | 'other';

/** 一句練習。等待批改時，批改的欄位都是 null、errors 是空陣列 */
export interface Practice {
  id: number;
  sentence: string;
  status: PracticeStatus;
  reviewedBy: ReviewedBy | null;
  correctedSentence: string | null;
  naturalSentence: string | null;
  /** 為什麼更自然的說法比較自然。有它就一定有 naturalSentence */
  naturalExplanation: string | null;
  createdAt: string;
  reviewedAt: string | null;
  /** 練習時指定的意思，沒指定是 null。不含例句 */
  meaning: Omit<Meaning, 'examples'> | null;
  errors: PracticeError[];
}

export interface PracticeError {
  id: number;
  original: string;
  correction: string;
  /** 自己填批改時可以不寫 */
  explanation: string | null;
  errorType: ErrorType;
  /** AI 給的類型不在清單裡時，存它原本寫的 */
  aiErrorType: string | null;
}

/** POST /practices 的 body */
export interface CreatePracticeRequest {
  wordId: number;
  meaningId?: number;
  sentence: string;
}

/** PUT /practices/:id/review 的 body：整份批改，取代舊的 */
export interface ReviewRequest {
  correctedSentence: string;
  naturalSentence?: string;
  /** 要有 naturalSentence 才能送 */
  naturalExplanation?: string;
  errors: {
    original: string;
    correction: string;
    explanation?: string;
    errorType: ErrorType;
  }[];
}

/** GET /practices/error-stats 的每一筆 */
export interface ErrorStat {
  errorType: ErrorType;
  count: number;
}
