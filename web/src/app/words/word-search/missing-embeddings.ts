import { Component, inject, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

import { WordsApi } from '../words-api';

/** 用意思搜尋時，還有意思沒有向量（搜不到）的提醒，可以按按鈕補算 */
@Component({
  selector: 'app-missing-embeddings',
  imports: [MatButtonModule],
  template: `
    <div class="notice">
      <span>有 {{ count() }} 個意思還沒有向量，用意思搜尋時找不到。</span>
      <button mat-stroked-button type="button" [disabled]="running()" (click)="backfill()">
        {{ running() ? '補向量中…' : '補向量' }}
      </button>
    </div>
    @if (failed()) {
      <p class="error">補向量失敗，請稍後再試。</p>
    }
  `,
  styles: `
    .notice {
      display: flex;
      align-items: center;
      gap: 12px;
      color: var(--mat-sys-on-surface-variant);
    }
    .error {
      color: var(--mat-sys-error);
    }
  `,
})
export class MissingEmbeddings {
  private readonly api = inject(WordsApi);

  readonly count = input.required<number>();
  /** 補完了，外面重新搜一次 */
  readonly done = output<void>();

  protected readonly running = signal(false);
  protected readonly failed = signal(false);

  protected backfill(): void {
    this.running.set(true);
    this.failed.set(false);
    this.api.backfillEmbeddings().subscribe({
      next: () => {
        this.running.set(false);
        this.done.emit();
      },
      error: () => {
        this.running.set(false);
        this.failed.set(true);
      },
    });
  }
}
