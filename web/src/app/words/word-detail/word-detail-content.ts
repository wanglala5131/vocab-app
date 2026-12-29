import { Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';

import { WordPractices } from '../../practices/word-practices/word-practices';
import { httpStatusOf } from '../../shared/http-error';
import { SpeakButton } from '../../shared/speak-button';
import { confirmDeleteWord } from '../confirm-delete-word';
import { WORD_TYPE_LABELS, partOfSpeechLabel } from '../word.constants';
import { WordDetail } from '../word.model';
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
    RouterLink,
    SpeakButton,
    WordPractices,
  ],
  templateUrl: './word-detail-content.html',
  styleUrl: './word-detail-content.scss',
})
export class WordDetailContent {
  private readonly api = inject(WordsApi);
  private readonly dialog = inject(MatDialog);
  protected readonly typeLabels = WORD_TYPE_LABELS;
  protected readonly partOfSpeechLabel = partOfSpeechLabel;

  readonly id = input.required<number>();
  /** 顯示「練習過的句子」。單字頁要，單字卡的 modal 不要 */
  readonly withPractices = input(false);
  /** 顯示「編輯」「刪除」。單字頁要，單字卡的 modal 不要 */
  readonly withEdit = input(false);
  /** 刪除成功。要去哪一頁由外面決定 */
  readonly deleted = output<void>();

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

  /** 正在送出哪個動作，按鈕顯示「…中」、不能再按。換單字時清掉 */
  protected readonly busy = linkedSignal<number, 'learned' | 'delete' | null>({
    source: this.id,
    computation: () => null,
  });
  protected readonly actionError = linkedSignal<number, string | null>({
    source: this.id,
    computation: () => null,
  });

  protected toggleLearned(word: WordDetail): void {
    this.busy.set('learned');
    this.actionError.set(null);
    this.api.setLearned(word.id, !word.isLearned).subscribe({
      next: ({ isLearned }) => {
        // 送出後可能已經換到別的單字
        if (this.id() !== word.id) {
          return;
        }
        this.busy.set(null);
        // 只改這個欄位，不重新讀取：整頁閃一下，寫到一半的造句也會不見
        this.word.update((current) => current && { ...current, isLearned });
      },
      error: () => this.actionFailed(word.id, '更新失敗，請稍後再試。'),
    });
  }

  protected delete(word: WordDetail): void {
    confirmDeleteWord(this.dialog, word).subscribe((confirmed) => {
      if (!confirmed) {
        return;
      }
      this.busy.set('delete');
      this.actionError.set(null);
      this.api.deleteWord(word.id).subscribe({
        next: () => this.deleted.emit(),
        error: () => this.actionFailed(word.id, '刪除失敗，請稍後再試。'),
      });
    });
  }

  private actionFailed(id: number, message: string): void {
    if (this.id() === id) {
      this.busy.set(null);
      this.actionError.set(message);
    }
  }
}
