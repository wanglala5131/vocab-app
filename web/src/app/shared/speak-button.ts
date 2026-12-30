import { Component, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { Language } from '../words/word.model';
import { Speech } from './speech';

/** 喇叭按鈕，點了念出 text。瀏覽器不支援語音就不顯示 */
@Component({
  selector: 'app-speak-button',
  imports: [MatButtonModule, MatIconModule],
  template: `
    @if (speech.supported) {
      <button
        mat-icon-button
        type="button"
        [attr.aria-label]="label() ?? '念出「' + text() + '」'"
        (click)="speak($event)"
      >
        <mat-icon>volume_up</mat-icon>
      </button>
    }
  `,
  styles: `
    // 放在文字旁邊，縮小一點才不會把那一行撐高。
    // 其他地方要大一點時，從外面設 --speak-button-size、--speak-button-icon-size
    :host {
      --size: var(--speak-button-size, 32px);
      --icon-size: var(--speak-button-icon-size, 20px);
      display: inline-flex;
      // middle 是對齊小寫 x 的中間，漢字和 white 這種字看起來會偏低，再往上移一點
      vertical-align: middle;
      position: relative;
      top: -0.1em;
      --mat-icon-button-state-layer-size: var(--size);
      --mat-icon-button-touch-target-size: var(--size);
      --mat-icon-button-icon-color: var(--mat-sys-on-surface-variant);
    }

    // 圖示預設 24px，按鈕縮小後會往右下偏，所以圖示的大小也要設，上下左右留一樣的空間。
    // 圖示是 inline-block、對齊文字基線，下面會多出空隙，改用 flex 置中
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: calc((var(--size) - var(--icon-size)) / 2);
    }

    mat-icon {
      width: var(--icon-size);
      height: var(--icon-size);
      font-size: var(--icon-size);
    }
  `,
})
export class SpeakButton {
  protected readonly speech = inject(Speech);

  readonly text = input.required<string>();
  readonly language = input.required<Language>();
  /** 按鈕的說明，預設會包含 text。聽聲音的單字卡不能先說出答案，所以要換掉 */
  readonly label = input<string>();

  protected speak(event: Event): void {
    // 放在可以點的區塊裡時，不要連外面一起觸發
    event.stopPropagation();
    this.speech.speak(this.text(), this.language());
  }
}
