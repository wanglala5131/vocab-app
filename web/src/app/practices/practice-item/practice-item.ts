import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { aiErrorMessage } from '../../shared/ai-error-message';
import { ConfirmDialog, ConfirmDialogData } from '../../shared/confirm-dialog';
import { Language } from '../../words/word.model';
import { errorTypeLabel } from '../practice.constants';
import { Practice } from '../practice.model';
import { PracticesApi } from '../practices-api';
import { highlight } from '../highlight';
import { ReviewDialog, ReviewDialogData } from '../review-dialog/review-dialog';

/**
 * 一句練習：原句、批改結果（寫錯和改正的地方標出來）、錯誤說明（收合）、
 * AI 批改／自己填批改／刪除。改了或刪了用 output 通知外面，外面負責更新清單
 */
@Component({
  selector: 'app-practice-item',
  imports: [DatePipe, MatButtonModule, MatProgressSpinnerModule],
  templateUrl: './practice-item.html',
  styleUrl: './practice-item.scss',
})
export class PracticeItem {
  private readonly api = inject(PracticesApi);
  private readonly dialog = inject(MatDialog);

  readonly practice = input.required<Practice>();
  readonly language = input.required<Language>();
  /** 練習頁一次練好幾個字，要顯示是哪個字；單字頁不用 */
  readonly word = input<string>();

  readonly changed = output<Practice>();
  readonly deleted = output<number>();

  protected readonly aiReviewing = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly reviewed = computed(() => this.practice().status === 'reviewed');
  protected readonly original = computed(() =>
    highlight(
      this.practice().sentence,
      this.practice().errors.map((error) => error.original),
    ),
  );
  protected readonly corrected = computed(() =>
    highlight(
      this.practice().correctedSentence ?? '',
      this.practice().errors.map((error) => error.correction),
    ),
  );
  /** 收合時顯示的摘要，例如「助詞、動詞變化」。同一種只列一次 */
  protected readonly errorSummary = computed(() =>
    [...new Set(this.practice().errors.map((error) => this.typeLabel(error.errorType)))].join('、'),
  );

  protected typeLabel(type: string): string {
    return errorTypeLabel(this.language(), type);
  }

  protected aiReview(): void {
    this.aiReviewing.set(true);
    this.errorMessage.set(null);
    this.api.aiReview(this.practice().id).subscribe({
      next: (practice) => {
        this.aiReviewing.set(false);
        this.changed.emit(practice);
      },
      error: (error: unknown) => {
        this.aiReviewing.set(false);
        this.errorMessage.set(aiErrorMessage(error, '批改'));
      },
    });
  }

  protected openReview(): void {
    this.dialog
      .open<ReviewDialog, ReviewDialogData, Practice>(ReviewDialog, {
        data: { practice: this.practice(), language: this.language() },
        width: '640px',
        maxWidth: '95vw',
        maxHeight: '90vh',
      })
      .afterClosed()
      .subscribe((practice) => {
        if (practice) {
          this.changed.emit(practice);
        }
      });
  }

  protected delete(): void {
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
        data: { message: '刪除這句練習和它的批改？', confirmText: '刪除' },
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }
        this.errorMessage.set(null);
        this.api.deletePractice(this.practice().id).subscribe({
          next: () => this.deleted.emit(this.practice().id),
          error: () => this.errorMessage.set('刪除失敗，請稍後再試。'),
        });
      });
  }
}
