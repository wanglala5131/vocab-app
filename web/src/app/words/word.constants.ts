// words 功能用到的常數都放這裡（類型名稱、之後的下拉選單選項等）

import { Language, PartOfSpeech, WordType } from './word.model';

/** 畫面上顯示的類型名稱 */
export const WORD_TYPE_LABELS: Record<WordType, string> = {
  word: '單字',
  phrase: '片語',
  grammar: '文法',
};

/**
 * 詞性的選項，英文、日文各一份，順序就是下拉選單的順序。
 * 跟後端 api/src/meanings/part-of-speech.ts 的清單一樣，改那邊要一起改。
 * 同一個代碼在兩個語言的中文名稱可能不同（conjunction：連接詞／接續詞）
 */
export const PART_OF_SPEECH_OPTIONS: Record<Language, { value: PartOfSpeech; label: string }[]> = {
  en: [
    { value: 'noun', label: '名詞' },
    { value: 'verb', label: '動詞' },
    { value: 'adjective', label: '形容詞' },
    { value: 'adverb', label: '副詞' },
    { value: 'pronoun', label: '代名詞' },
    { value: 'preposition', label: '介系詞' },
    { value: 'conjunction', label: '連接詞' },
    { value: 'interjection', label: '感嘆詞' },
    { value: 'other', label: '其他' },
  ],
  ja: [
    { value: 'noun', label: '名詞' },
    { value: 'verb', label: '動詞' },
    { value: 'i-adjective', label: 'い形容詞' },
    { value: 'na-adjective', label: 'な形容詞' },
    { value: 'adverb', label: '副詞' },
    { value: 'particle', label: '助詞' },
    { value: 'auxiliary-verb', label: '助動詞' },
    { value: 'conjunction', label: '接續詞' },
    { value: 'interjection', label: '感動詞' },
    { value: 'adnominal', label: '連體詞' },
    { value: 'other', label: '其他' },
  ],
};

/** 詞性的中文名稱。找不到（例如舊資料）就照原樣顯示 */
export function partOfSpeechLabel(language: Language, value: string): string {
  return PART_OF_SPEECH_OPTIONS[language].find((option) => option.value === value)?.label ?? value;
}
