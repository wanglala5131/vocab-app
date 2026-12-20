import { PercentPipe } from '@angular/common';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';

import { LanguageStore } from '../../language';
import { httpStatusOf } from '../../shared/http-error';
import { WORD_TYPE_LABELS } from '../word.constants';
import { MissingEmbeddings } from '../word-search/missing-embeddings';
import { wordListResource } from '../word-search/word-list-source';
import { EMPTY_QUERY, WordQuery, WordSearch } from '../word-search/word-search';

/** 單字列表：只列出目前語言的字，可以搜尋，切換語言就重新抓 */
@Component({
  selector: 'app-word-list',
  imports: [
    PercentPipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatListModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MissingEmbeddings,
    WordSearch,
  ],
  templateUrl: './word-list.html',
  styleUrl: './word-list.scss',
})
export class WordListPage {
  protected readonly language = inject(LanguageStore);
  protected readonly typeLabels = WORD_TYPE_LABELS;

  protected readonly query = signal<WordQuery>(EMPTY_QUERY);
  protected readonly isSearching = computed(() => this.query().q !== '');
  /** 用意思搜尋只回前 10 個，不分頁 */
  protected readonly paged = computed(() => !this.isSearching() || this.query().mode === 'text');

  protected readonly pageSizeOptions = [20, 50, 100];
  protected readonly pageSize = signal(20);
  /** 第幾頁，從 0 開始（mat-paginator 的算法，送給後端時 +1）。換語言或換搜尋回到第一頁 */
  protected readonly pageIndex = linkedSignal(() => {
    this.language.current();
    this.query();
    return 0;
  });

  /**
   * params 讀了語言、搜尋、頁數這些 signal，任何一個變了就重新抓。
   * 上一個請求還沒回來的話會被取消（unsubscribe），不會出現「舊的結果晚到、蓋掉新的」。
   */
  protected readonly words = wordListResource(() => ({
    language: this.language.current(),
    query: this.query(),
    page: this.pageIndex() + 1,
    pageSize: this.pageSize(),
  }));

  protected readonly errorStatus = computed(() => httpStatusOf(this.words.error()));

  protected changePage(event: PageEvent): void {
    this.pageSize.set(event.pageSize);
    this.pageIndex.set(event.pageIndex);
  }
}
