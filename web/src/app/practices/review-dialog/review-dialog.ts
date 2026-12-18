import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import {
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { formFieldDefaults } from '../../shared/form-field-defaults';
import { notBlank } from '../../shared/validators';
import { Language } from '../../words/word.model';
import { ERROR_TYPE_OPTIONS } from '../practice.constants';
import { ErrorType, Practice, PracticeError, ReviewRequest } from '../practice.model';
import { PracticesApi } from '../practices-api';

type ErrorForm = FormGroup<{
  original: FormControl<string>;
  correction: FormControl<string>;
  explanation: FormControl<string>;
  errorType: FormControl<ErrorType | null>;
}>;

export interface ReviewDialogData {
  practice: Practice;
  language: Language;
}

/**
 * 自己填批改的 modal。已經批改過的話，帶入目前的批改來改。
 * 送出成功才關掉，回傳批改後的練習；失敗留在 modal 裡顯示原因
 */
@Component({
  selector: 'app-review-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
  ],
  providers: [formFieldDefaults],
  templateUrl: './review-dialog.html',
  styleUrl: './review-dialog.scss',
})
export class ReviewDialog {
  private readonly api = inject(PracticesApi);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogRef = inject<MatDialogRef<ReviewDialog, Practice>>(MatDialogRef);
  protected readonly data = inject<ReviewDialogData>(MAT_DIALOG_DATA);
  protected readonly typeOptions = ERROR_TYPE_OPTIONS[this.data.language];

  protected readonly form = this.fb.group({
    // 還沒批改過：從原句開始改
    correctedSentence: [
      this.data.practice.correctedSentence ?? this.data.practice.sentence,
      notBlank,
    ],
    naturalSentence: [this.data.practice.naturalSentence ?? ''],
    naturalExplanation: [this.data.practice.naturalExplanation ?? ''],
    errors: this.fb.array(this.data.practice.errors.map((error) => this.errorForm(error))),
  });

  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected get errors(): FormArray<ErrorForm> {
    return this.form.controls.errors;
  }

  protected addError(): void {
    this.errors.push(this.errorForm());
  }

  protected removeError(index: number): void {
    this.errors.removeAt(index);
  }

  /** 寫了說明，就要有更自然的說法（後端也會擋） */
  protected readonly explanationWithoutSentence = signal(false);

  protected save(): void {
    const { naturalSentence, naturalExplanation } = this.form.getRawValue();
    this.explanationWithoutSentence.set(!!naturalExplanation.trim() && !naturalSentence.trim());
    if (this.form.invalid || this.explanationWithoutSentence()) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    // 空的欄位不送：後端的選填欄位不接受空字串
    const body: ReviewRequest = {
      correctedSentence: value.correctedSentence.trim(),
      naturalSentence: value.naturalSentence.trim() || undefined,
      naturalExplanation: value.naturalExplanation.trim() || undefined,
      errors: value.errors.map((error) => ({
        original: error.original.trim(),
        correction: error.correction.trim(),
        explanation: error.explanation.trim() || undefined,
        // 送出前已經檢查過必填
        errorType: error.errorType!,
      })),
    };

    this.saving.set(true);
    this.errorMessage.set(null);
    this.api.review(this.data.practice.id, body).subscribe({
      next: (practice) => this.dialogRef.close(practice),
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.errorMessage.set(
          error.status === 0 ? '連不到伺服器，請確認後端有開。' : '儲存失敗，請稍後再試。',
        );
      },
    });
  }

  private errorForm(error?: PracticeError): ErrorForm {
    return this.fb.group({
      original: [error?.original ?? '', notBlank],
      correction: [error?.correction ?? '', notBlank],
      explanation: [error?.explanation ?? ''],
      // 清單外的類型（舊資料）選不到，要重選
      errorType: new FormControl<ErrorType | null>(
        this.typeOptions.some((option) => option.value === error?.errorType)
          ? error!.errorType
          : null,
        { validators: (control) => (control.value ? null : { required: true }) },
      ),
    });
  }
}
