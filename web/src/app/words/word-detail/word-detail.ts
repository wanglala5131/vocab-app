import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';

import { httpStatusOf } from '../../shared/http-error';
import { WORD_TYPE_LABELS, partOfSpeechLabel } from '../word.constants';
import { WordsApi } from '../words-api';

/** 查看一個單字：單字本身的欄位、意思（置頂的在前面，後端排好）、例句、連結 */
@Component({
  selector: 'app-word-detail',
  imports: [RouterLink, MatButtonModule, MatCardModule, MatIconModule, MatProgressBarModule],
  templateUrl: './word-detail.html',
  styleUrl: './word-detail.scss',
})
export class WordDetailPage {
  private readonly api = inject(WordsApi);
  protected readonly typeLabels = WORD_TYPE_LABELS;
  protected readonly partOfSpeechLabel = partOfSpeechLabel;

  /** 網址 /words/:id 的 id。app.config 開了 withComponentInputBinding()，路由參數會自動放進同名的 input。網址一定是字串 */
  readonly id = input.required<string>();

  /** id 變了（例如之後從一個字連到另一個字）就重新抓 */
  protected readonly word = rxResource({
    params: () => Number(this.id()),
    stream: ({ params }) => this.api.getWord(params),
  });

  /** id 不是數字時後端回 400（ParseIntPipe），不存在回 404，對使用者來說都是「找不到」 */
  protected readonly notFound = computed(() => {
    const status = httpStatusOf(this.word.error());
    return status === 400 || status === 404;
  });
}
