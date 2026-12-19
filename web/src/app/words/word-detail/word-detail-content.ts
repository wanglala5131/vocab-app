import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { WordPractices } from '../../practices/word-practices/word-practices';
import { httpStatusOf } from '../../shared/http-error';
import { SpeakButton } from '../../shared/speak-button';
import { WORD_TYPE_LABELS, partOfSpeechLabel } from '../word.constants';
import { WordsApi } from '../words-api';

/**
 * 一個單字的完整內容：讀取、錯誤、單字本身、意思（置頂的在前面）、例句、連結。
 * 單字頁（WordDetailPage）和單字卡的 modal（WordDetailDialog）共用
 */
@Component({
  selector: 'app-word-detail-content',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatProgressBarModule,
    SpeakButton,
    WordPractices,
  ],
  templateUrl: './word-detail-content.html',
  styleUrl: './word-detail-content.scss',
})
export class WordDetailContent {
  private readonly api = inject(WordsApi);
  protected readonly typeLabels = WORD_TYPE_LABELS;
  protected readonly partOfSpeechLabel = partOfSpeechLabel;

  readonly id = input.required<number>();
  /** 顯示「練習過的句子」。單字頁要，單字卡的 modal 不要 */
  readonly withPractices = input(false);

  /** id 變了就重新抓 */
  protected readonly word = rxResource({
    params: () => this.id(),
    stream: ({ params }) => this.api.getWord(params),
  });

  /** id 不是數字時後端回 400（ParseIntPipe），不存在回 404，對使用者來說都是「找不到」 */
  protected readonly notFound = computed(() => {
    const status = httpStatusOf(this.word.error());
    return status === 400 || status === 404;
  });
}
