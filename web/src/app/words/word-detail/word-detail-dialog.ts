import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

import { WordDetailContent } from './word-detail-content';

export interface WordDetailDialogData {
  id: number;
}

/** 在 modal 裡看一個單字。單字卡用：不離開頁面，關掉後接著看卡 */
@Component({
  selector: 'app-word-detail-dialog',
  imports: [MatButtonModule, MatDialogModule, MatIconModule, WordDetailContent],
  template: `
    <button mat-icon-button class="close" mat-dialog-close aria-label="關閉">
      <mat-icon>close</mat-icon>
    </button>
    <mat-dialog-content>
      <app-word-detail-content [id]="data.id" />
    </mat-dialog-content>
  `,
  styles: `
    .close {
      position: absolute;
      top: 8px;
      right: 8px;
      z-index: 1;
    }
  `,
})
export class WordDetailDialog {
  /** dialog.open(WordDetailDialog, { data: { id } }) 傳進來的資料 */
  protected readonly data = inject<WordDetailDialogData>(MAT_DIALOG_DATA);
}
