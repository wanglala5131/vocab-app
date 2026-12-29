import { MatDialog } from '@angular/material/dialog';
import { Observable, map } from 'rxjs';

import { ConfirmDialog, ConfirmDialogData } from '../shared/confirm-dialog';
import { Word } from './word.model';

/** 刪除單字前的確認視窗，單字頁和列表共用。按「刪除」是 true，其他方式關掉是 false */
export function confirmDeleteWord(dialog: MatDialog, word: Word): Observable<boolean> {
  return dialog
    .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: {
        message: `刪除「${word.word}」？意思、例句、連結和練習過的句子會一起刪掉，不能復原。`,
        confirmText: '刪除',
      },
    })
    .afterClosed()
    .pipe(map((confirmed) => confirmed === true));
}
