import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';

import { LanguageStore } from '../../language';
import { httpStatusOf } from '../../shared/http-error';
import { WORD_TYPE_LABELS } from '../word.constants';
import { WordsApi } from '../words-api';

/** 單字列表：只列出目前語言的字，切換語言就重新抓 */
@Component({
  selector: 'app-word-list',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatListModule,
    MatPaginatorModule,
    MatProgressBarModule,
  ],
  templateUrl: './word-list.html',
  styleUrl: './word-list.scss',
})
export class WordListPage {
  private readonly api = inject(WordsApi);
  protected readonly language = inject(LanguageStore);
  protected readonly typeLabels = WORD_TYPE_LABELS;

  protected readonly pageSizeOptions = [20, 50, 100];
  protected readonly pageSize = signal(20);
  /** 第幾頁，從 0 開始（mat-paginator 的算法，送給後端時 +1）。換語言回到第一頁 */
  protected readonly pageIndex = linkedSignal(() => {
    this.language.current();
    return 0;
  });

  /**
   * params 讀了語言、頁數這些 signal，任何一個變了就重新呼叫 stream。
   * 上一個請求還沒回來的話會被取消（unsubscribe），不會出現「舊的結果晚到、蓋掉新的」。
   */
  protected readonly words = rxResource({
    params: () => ({
      language: this.language.current(),
      page: this.pageIndex() + 1,
      pageSize: this.pageSize(),
    }),
    stream: ({ params }) => this.api.getWords(params),
    defaultValue: { items: [], total: 0 },
  });

  protected readonly errorStatus = computed(() => httpStatusOf(this.words.error()));

  protected changePage(event: PageEvent): void {
    this.pageSize.set(event.pageSize);
    this.pageIndex.set(event.pageIndex);
  }
}
