import { Injectable, signal } from '@angular/core';

import { Language } from './words/word.model';

const STORAGE_KEY = 'language';

/** 目前選的語言（英文／日文）。整個 app 共用一份，重新整理後還記得 */
@Injectable({ providedIn: 'root' })
export class LanguageStore {
  private readonly _current = signal<Language>(readSaved());
  /** 外面只能讀，要改得透過 set()，這樣每次改都會存到 localStorage */
  readonly current = this._current.asReadonly();

  set(language: Language): void {
    this._current.set(language);
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // 無痕模式等情況可能不能寫，不影響使用
    }
  }
}

function readSaved(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'ja') {
      return saved;
    }
  } catch {
    // 同上
  }
  return 'ja';
}
