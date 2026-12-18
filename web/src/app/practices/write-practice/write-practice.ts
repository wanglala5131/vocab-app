import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { formFieldDefaults } from '../../shared/form-field-defaults';
import { Meaning } from '../../words/word.model';
import { Practice } from '../practice.model';
import { PracticesApi } from '../practices-api';

/** 寫一句：選意思（可以不選）、寫句子、送出。單字頁和練習頁共用 */
@Component({
  selector: 'app-write-practice',
  imports: [FormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  providers: [formFieldDefaults],
  template: `
    <form (ngSubmit)="submit()">
      @if (meanings().length > 0) {
        <mat-form-field>
          <mat-label>要練的意思</mat-label>
          <mat-select name="meaningId" [(ngModel)]="meaningId">
            <mat-option [value]="null">不指定</mat-option>
            @for (meaning of meanings(); track meaning.id) {
              <mat-option [value]="meaning.id">{{ meaning.definition }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }
      <mat-form-field>
        <mat-label>用「{{ word() }}」寫一句</mat-label>
        <textarea matInput name="sentence" rows="2" [(ngModel)]="sentence"></textarea>
      </mat-form-field>
      @if (errorMessage(); as message) {
        <p class="error" role="alert">{{ message }}</p>
      }
      <div class="actions">
        <ng-content />
        <button mat-flat-button type="submit" [disabled]="!sentence().trim() || saving()">
          送出
        </button>
      </div>
    </form>
  `,
  styles: `
    form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .error {
      color: var(--mat-sys-error);
    }
  `,
})
export class WritePractice {
  private readonly api = inject(PracticesApi);

  readonly wordId = input.required<number>();
  readonly word = input.required<string>();
  readonly meanings = input<readonly Meaning[]>([]);

  readonly created = output<Practice>();

  // 換字時清空（練習頁一個接一個寫，元件不會重新建立）
  protected readonly sentence = linkedSignal(() => {
    this.wordId();
    return '';
  });
  protected readonly meaningId = linkedSignal<number | null>(() => {
    this.wordId();
    return null;
  });
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected submit(): void {
    const sentence = this.sentence().trim();
    if (!sentence || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.errorMessage.set(null);
    this.api
      .createPractice({ wordId: this.wordId(), meaningId: this.meaningId() ?? undefined, sentence })
      .subscribe({
        next: (practice) => {
          this.saving.set(false);
          this.sentence.set('');
          this.created.emit(practice);
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.errorMessage.set(
            error.status === 0 ? '連不到伺服器，請確認後端有開。' : '送出失敗，請稍後再試。',
          );
        },
      });
  }
}
