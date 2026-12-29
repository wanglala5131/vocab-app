import { Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';

import { WordDetailContent } from './word-detail-content';

/** 單字頁 /words/:id：返回列表的連結＋單字內容 */
@Component({
  selector: 'app-word-detail',
  imports: [RouterLink, MatButtonModule, MatIconModule, WordDetailContent],
  templateUrl: './word-detail.html',
})
export class WordDetailPage {
  private readonly router = inject(Router);
  /** 網址 /words/:id 的 id。app.config 開了 withComponentInputBinding()，路由參數會自動放進同名的 input。網址一定是字串 */
  readonly id = input.required<string>();
  /** 不是數字的話是 NaN，後端回 400，內容元件顯示「找不到」 */
  protected readonly wordId = computed(() => Number(this.id()));

  /** 刪除後回列表。replaceUrl：按上一頁不會回到已經刪掉的單字 */
  protected backToList(): void {
    void this.router.navigateByUrl('/words', { replaceUrl: true });
  }
}
