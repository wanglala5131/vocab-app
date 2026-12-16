import { Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';

import { LanguageStore } from '../../language';
import { httpStatusOf } from '../../shared/http-error';
import { WORD_TYPE_LABELS } from '../word.constants';
import { WordsApi } from '../words-api';

/** 單字列表：只列出目前語言的字，切換語言就重新抓 */
@Component({
  selector: 'app-word-list',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatListModule, MatProgressBarModule],
  templateUrl: './word-list.html',
  styleUrl: './word-list.scss',
})
export class WordListPage {
  private readonly api = inject(WordsApi);
  protected readonly language = inject(LanguageStore);
  protected readonly typeLabels = WORD_TYPE_LABELS;

  /**
   * params 讀了 language.current() 這個 signal，所以語言一變就重新呼叫 stream。
   * 上一個請求還沒回來的話會被取消（unsubscribe），不會出現「舊語言的結果晚到、蓋掉新的」。
   */
  protected readonly words = rxResource({
    params: () => this.language.current(),
    stream: ({ params }) => this.api.getWords(params),
    defaultValue: [],
  });

  protected readonly errorStatus = computed(() => httpStatusOf(this.words.error()));
}
