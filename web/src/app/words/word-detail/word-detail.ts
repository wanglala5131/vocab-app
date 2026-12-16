import { Component, computed, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import { WordDetailContent } from './word-detail-content';

/** 單字頁 /words/:id：返回列表的連結＋單字內容 */
@Component({
  selector: 'app-word-detail',
  imports: [RouterLink, MatButtonModule, MatIconModule, WordDetailContent],
  templateUrl: './word-detail.html',
})
export class WordDetailPage {
  /** 網址 /words/:id 的 id。app.config 開了 withComponentInputBinding()，路由參數會自動放進同名的 input。網址一定是字串 */
  readonly id = input.required<string>();
  /** 不是數字的話是 NaN，後端回 400，內容元件顯示「找不到」 */
  protected readonly wordId = computed(() => Number(this.id()));
}
