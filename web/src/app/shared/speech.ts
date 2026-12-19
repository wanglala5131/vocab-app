import { Injectable } from '@angular/core';

import { Language } from '../words/word.model';

const VOICE_LANG: Record<Language, string> = { en: 'en-US', ja: 'ja-JP' };

/**
 * 依序找第一個有的語音。只設 lang 的話，Chrome 會拿清單裡第一個該語言的語音，
 * Mac 上英文第一個是 Albert 這種特效語音，念起來很怪，所以要自己指定
 */
const PREFERRED_VOICES: Record<Language, string[]> = {
  en: ['Samantha', 'Google US English'],
  ja: ['Kyoko', 'Google 日本語'],
};

/** 用瀏覽器內建語音（Web Speech API）念出文字。不支援的瀏覽器 supported 是 false */
@Injectable({ providedIn: 'root' })
export class Speech {
  readonly supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  constructor() {
    // 語音清單是非同步載入的，第一次呼叫 getVoices() 常常是空的。先叫它載入，按的時候通常就有了
    if (this.supported) {
      speechSynthesis.getVoices();
    }
  }

  speak(text: string, language: Language): void {
    if (!this.supported || !text.trim()) {
      return;
    }
    // 上一段還沒念完就按下一個，先停掉，不要排隊
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = VOICE_LANG[language];
    const voice = findVoice(speechSynthesis.getVoices(), language);
    if (voice) {
      utterance.voice = voice;
    }
    utterance.rate = 0.9;
    speechSynthesis.speak(utterance);
  }
}

/** 找不到偏好的語音就回傳 undefined，交給瀏覽器照 lang 選 */
export function findVoice(
  voices: SpeechSynthesisVoice[],
  language: Language,
): SpeechSynthesisVoice | undefined {
  for (const name of PREFERRED_VOICES[language]) {
    const voice = voices.find((v) => v.name === name && v.lang === VOICE_LANG[language]);
    if (voice) {
      return voice;
    }
  }
  return undefined;
}
