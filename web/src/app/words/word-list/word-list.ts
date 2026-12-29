import { PercentPipe } from '@angular/common';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

import { LanguageStore } from '../../language';
import { httpStatusOf } from '../../shared/http-error';
import { confirmDeleteWord } from '../confirm-delete-word';
import { WORD_TYPE_LABELS } from '../word.constants';
import { Word } from '../word.model';
import { MissingEmbeddings } from '../word-search/missing-embeddings';
import { wordListResource } from '../word-search/word-list-source';
import { WordsApi } from '../words-api';
import { EMPTY_QUERY, WordQuery, WordSearch } from '../word-search/word-search';

/** 單字列表：目前語言的字，分成「學習中」「已學會」兩個 tab。搜尋時不分 tab，兩種都找 */
@Component({
  selector: 'app-word-list',
  imports: [
    PercentPipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatListModule,
    MatMenuModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatTabsModule,
    MissingEmbeddings,
    WordSearch,
  ],
  templateUrl: './word-list.html',
  styleUrl: './word-list.scss',
})
export class WordListPage {
  private readonly api = inject(WordsApi);
  private readonly dialog = inject(MatDialog);
  protected readonly language = inject(LanguageStore);
  protected readonly typeLabels = WORD_TYPE_LABELS;

  /** 目前的 tab：false 學習中、true 已學會 */
  protected readonly learnedTab = signal(false);
  protected readonly query = signal<WordQuery>(EMPTY_QUERY);
  protected readonly isSearching = computed(() => this.query().q !== '');
  /** 用意思搜尋只回前 10 個，不分頁 */
  protected readonly paged = computed(() => !this.isSearching() || this.query().mode === 'text');

  protected readonly pageSizeOptions = [20, 50, 100];
  protected readonly pageSize = signal(20);
  /** 第幾頁，從 0 開始（mat-paginator 的算法，送給後端時 +1）。換語言、tab 或搜尋時回到第一頁 */
  protected readonly pageIndex = linkedSignal(() => {
    this.language.current();
    this.query();
    this.learnedTab();
    return 0;
  });

  /**
   * params 讀了語言、搜尋、頁數這些 signal，任何一個變了就重新抓。
   * 上一個請求還沒回來的話會被取消（unsubscribe），不會出現「舊的結果晚到、蓋掉新的」。
   */
  protected readonly words = wordListResource(() => ({
    language: this.language.current(),
    query: this.query(),
    learned: this.learnedTab(),
    page: this.pageIndex() + 1,
    pageSize: this.pageSize(),
  }));

  protected readonly errorStatus = computed(() => httpStatusOf(this.words.error()));

  /** 標記、刪除之後重新抓時，原本的列表先留著，不要整個換成進度條 */
  protected readonly showProgress = computed(
    () =>
      this.words.isLoading() &&
      !(this.words.status() === 'reloading' && this.words.value().items.length > 0),
  );

  /** 正在標記或刪除，選單先不能按 */
  protected readonly saving = signal(false);
  protected readonly actionError = signal<string | null>(null);

  protected toggleLearned(word: Word): void {
    this.run(this.api.setLearned(word.id, !word.isLearned), word, '更新失敗，請稍後再試。');
  }

  protected delete(word: Word): void {
    confirmDeleteWord(this.dialog, word).subscribe((confirmed) => {
      if (confirmed) {
        this.run(this.api.deleteWord(word.id), word, '刪除失敗，請稍後再試。');
      }
    });
  }

  private run(request: Observable<unknown>, word: Word, failedMessage: string): void {
    this.saving.set(true);
    this.actionError.set(null);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.refreshAfter(word);
      },
      error: () => {
        this.saving.set(false);
        this.actionError.set(failedMessage);
      },
    });
  }

  /** 這一頁只剩這個字時回上一頁，不然會停在空的頁面。頁數變了會自己重新抓 */
  private refreshAfter(word: Word): void {
    const items = this.words.hasValue() ? this.words.value().items : [];
    const wasOnlyItem = items.length === 1 && items[0].word.id === word.id;
    if (wasOnlyItem && this.pageIndex() > 0) {
      this.pageIndex.update((index) => index - 1);
    } else {
      this.words.reload();
    }
  }

  protected changePage(event: PageEvent): void {
    this.pageSize.set(event.pageSize);
    this.pageIndex.set(event.pageIndex);
  }
}
