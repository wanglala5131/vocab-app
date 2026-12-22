import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { AuthService } from '../../auth/auth';
import { aiErrorMessage } from '../../shared/ai-error-message';
import { ConfirmDialog, ConfirmDialogData } from '../../shared/confirm-dialog';
import { formFieldDefaults } from '../../shared/form-field-defaults';
import { Language } from '../../words/word.model';
import { errorTypeLabel } from '../practice.constants';
import { Practice } from '../practice.model';
import { PracticesApi } from '../practices-api';
import { highlight } from '../highlight';
import { ReviewDialog, ReviewDialogData } from '../review-dialog/review-dialog';

/**
 * 一句練習：原句、批改結果（寫錯和改正的地方標出來）、錯誤說明（收合）、
 * 改句子／AI 批改／自己填批改／刪除。改了或刪了用 output 通知外面，外面負責更新清單
 */
@Component({
  selector: 'app-practice-item',
  imports: [
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  providers: [formFieldDefaults],
  templateUrl: './practice-item.html',
  styleUrl: './practice-item.scss',
})
export class PracticeItem {
  private readonly api = inject(PracticesApi);
  private readonly dialog = inject(MatDialog);
  private readonly auth = inject(AuthService);
  /** 試用帳號的 AI 批改剩幾次；一般使用者是 null（沒有限制） */
  protected readonly aiReviewLeft = computed(() => this.auth.aiRemaining()?.grade ?? null);

  readonly practice = input.required<Practice>();
  readonly language = input.required<Language>();
  /** 練習頁一次練好幾個字，要顯示是哪個字；單字頁不用 */
  readonly word = input<string>();

  readonly changed = output<Practice>();
  readonly deleted = output<number>();

  protected readonly aiReviewing = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  /** 改句子時輸入框的內容；null 是沒在改 */
  protected readonly draft = signal<string | null>(null);
  protected readonly saving = signal(false);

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

  protected startEdit(): void {
    this.errorMessage.set(null);
    this.draft.set(this.practice().sentence);
  }

  protected cancelEdit(): void {
    this.draft.set(null);
  }

  protected saveEdit(): void {
    const sentence = this.draft()?.trim();
    if (!sentence || this.saving()) {
      return;
    }
    // 沒改就不送，批改照樣留著
    if (sentence === this.practice().sentence) {
      this.draft.set(null);
      return;
    }
    this.saving.set(true);
    this.errorMessage.set(null);
    this.api.updatePractice(this.practice().id, sentence).subscribe({
      next: (practice) => {
        this.saving.set(false);
        this.draft.set(null);
        this.changed.emit(practice);
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.errorMessage.set(
          error.status === 0 ? '連不到伺服器，請確認後端有開。' : '儲存失敗，請稍後再試。',
        );
      },
    });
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
        // 409：等 AI 的時候句子在別的地方被改掉了，這份批改沒存
        this.errorMessage.set(
          error instanceof HttpErrorResponse && error.status === 409
            ? '批改時句子被改過了，請重新整理頁面再批改。'
            : aiErrorMessage(error, '批改'),
        );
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
