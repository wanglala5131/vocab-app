import { Component, OnDestroy, linkedSignal, model } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

import { formFieldDefaults } from '../../shared/form-field-defaults';
import { SearchMode } from '../word.model';

export interface WordQuery {
  /** 去掉前後空白；空字串代表沒在搜尋 */
  q: string;
  mode: SearchMode;
}

export const EMPTY_QUERY: WordQuery = { q: '', mode: 'text' };

/** 用文字搜尋時，停止打字多久才搜 */
export const SEARCH_DEBOUNCE_MS = 300;

/**
 * 搜尋框＋「文字／意思」切換。用 [(query)] 雙向綁定，搜尋條件定下來才更新 query：
 * 文字打字停 0.3 秒就搜；意思每搜一次會呼叫 AI，所以按 Enter 才搜
 */
@Component({
  selector: 'app-word-search',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  providers: [formFieldDefaults],
  templateUrl: './word-search.html',
  styleUrl: './word-search.scss',
})
export class WordSearch implements OnDestroy {
  readonly query = model<WordQuery>(EMPTY_QUERY);

  protected readonly mode = linkedSignal(() => this.query().mode);
  /**
   * 輸入框裡的字。query 從外面被改掉時跟著換；
   * 但 query 是自己剛送出去的（只差前後空白）就保留原樣，不然打到一半的空白會被吃掉
   */
  protected readonly text = linkedSignal<WordQuery, string>({
    source: this.query,
    computation: (query, previous) =>
      previous && previous.value.trim() === query.q ? previous.value : query.q,
  });

  private timer: ReturnType<typeof setTimeout> | undefined;

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }

  protected onInput(value: string): void {
    this.text.set(value);
    clearTimeout(this.timer);
    // 清空的話馬上回到列表；用意思搜尋時其他情況等按 Enter
    if (value.trim() === '') {
      this.apply();
    } else if (this.mode() === 'text') {
      this.timer = setTimeout(() => this.apply(), SEARCH_DEBOUNCE_MS);
    }
  }

  protected onEnter(): void {
    clearTimeout(this.timer);
    this.apply();
  }

  protected onModeChange(mode: SearchMode): void {
    this.mode.set(mode);
    clearTimeout(this.timer);
    // 已經有字的話，切換就當作要用新的方式搜一次
    if (this.text().trim() !== '') {
      this.apply();
    }
  }

  protected clear(): void {
    clearTimeout(this.timer);
    this.text.set('');
    this.apply();
  }

  private apply(): void {
    const next: WordQuery = { q: this.text().trim(), mode: this.mode() };
    const current = this.query();
    // 沒在搜尋時只切換模式，不用通知外面（不然列表會重新抓一次）
    if (next.q === '' && current.q === '') {
      return;
    }
    if (next.q !== current.q || next.mode !== current.mode) {
      this.query.set(next);
    }
  }
}
