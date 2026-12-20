import { Language } from '../words/word.model';
import { ErrorType } from './practice.model';

/**
 * 錯誤類型的選項，英文、日文各一份，順序就是下拉選單的順序。
 * 跟後端 api/src/practices/error-types.ts 的清單一樣，改那邊要一起改
 */
export const ERROR_TYPE_OPTIONS: Record<Language, { value: ErrorType; label: string }[]> = {
  en: [
    { value: 'tense', label: '時態' },
    { value: 'article', label: '冠詞' },
    { value: 'preposition', label: '介系詞' },
    { value: 'number', label: '單複數' },
    { value: 'agreement', label: '主詞動詞一致' },
    { value: 'word-choice', label: '用字' },
    { value: 'collocation', label: '搭配' },
    { value: 'word-order', label: '語序' },
    { value: 'extra-word', label: '多餘的字' },
    { value: 'spelling', label: '拼字' },
    { value: 'other', label: '其他' },
  ],
  ja: [
    { value: 'particle', label: '助詞' },
    { value: 'conjugation', label: '動詞變化' },
    { value: 'tense', label: '時態' },
    { value: 'keigo', label: '敬語' },
    { value: 'word-choice', label: '用字' },
    { value: 'collocation', label: '搭配' },
    { value: 'word-order', label: '語序' },
    { value: 'kanji-kana', label: '漢字假名' },
    { value: 'other', label: '其他' },
  ],
};

/** 錯誤類型的中文名稱。找不到就照原樣顯示 */
export function errorTypeLabel(language: Language, value: string): string {
  return ERROR_TYPE_OPTIONS[language].find((option) => option.value === value)?.label ?? value;
}
