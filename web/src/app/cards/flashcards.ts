import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';

import { formFieldDefaults } from '../shared/form-field-defaults';
import { SpeakButton } from '../shared/speak-button';
import { LanguageStore } from '../language';
import { WordDetailDialog, WordDetailDialogData } from '../words/word-detail/word-detail-dialog';
import { WORD_TYPE_LABELS, partOfSpeechLabel } from '../words/word.constants';
import { Meaning, RandomWord, WordType } from '../words/word.model';
import { WordsApi } from '../words/words-api';

/** 一次可以抽幾張，跟後端 GetRandomWordsDto 的範圍一樣 */
export const MIN_COUNT = 1;
export const MAX_COUNT = 50;
const DEFAULT_COUNT = 5;
const ALL_TYPES = Object.keys(WORD_TYPE_LABELS) as WordType[];

/**
 * 單字卡：選張數和類型 → 後端隨機抽 → 一張一張看，點卡片翻面 → 全部看完。
 * 狀態：setup（選張數和類型）→ playing（看卡）→ done（看完）
 */
@Component({
  selector: 'app-flashcards',
  imports: [
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    SpeakButton,
  ],
  providers: [formFieldDefaults],
  templateUrl: './flashcards.html',
  styleUrl: './flashcards.scss',
  host: {
    // 鍵盤：← → 換張、空白鍵翻面（在輸入框裡打字時不算）
    '(document:keydown)': 'onKeydown($event)',
  },
})
export class FlashcardsPage {
  private readonly api = inject(WordsApi);
  private readonly dialog = inject(MatDialog);
  protected readonly language = inject(LanguageStore).current;
  protected readonly minCount = MIN_COUNT;
  protected readonly maxCount = MAX_COUNT;

  /** 張數用 ngModel 綁在輸入框上，不需要整個 Reactive Form */
  protected count = DEFAULT_COUNT;

  protected readonly typeOptions = ALL_TYPES.map((type) => ({
    value: type,
    label: WORD_TYPE_LABELS[type],
  }));
  protected readonly selectedTypes = signal<WordType[]>(ALL_TYPES);
  protected readonly hasSelectedType = computed(() => this.selectedTypes().length > 0);
  private readonly allTypesSelected = computed(
    () => this.selectedTypes().length === ALL_TYPES.length,
  );

  protected readonly state = signal<'setup' | 'loading' | 'playing' | 'done'>('setup');
  protected readonly cards = signal<RandomWord[]>([]);
  protected readonly index = signal(0);
  protected readonly flipped = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly current = computed(() => this.cards()[this.index()]);
  protected readonly isLast = computed(() => this.index() === this.cards().length - 1);

  constructor() {
    // 看卡看到一半切換語言：回到選張數，不然畫面上是另一個語言的卡
    effect(() => {
      this.language();
      untracked(() => this.backToSetup());
    });
  }

  protected countIsValid(): boolean {
    return Number.isInteger(this.count) && this.count >= MIN_COUNT && this.count <= MAX_COUNT;
  }

  protected toggleType(type: WordType, checked: boolean): void {
    this.selectedTypes.update((types) =>
      checked ? [...types, type] : types.filter((selected) => selected !== type),
    );
  }

  protected start(): void {
    if (!this.countIsValid() || !this.hasSelectedType() || this.state() === 'loading') {
      return;
    }
    this.state.set('loading');
    this.errorMessage.set(null);

    // 全勾時不帶 type，網址比較短，後端也是當成全部
    const types = this.allTypesSelected() ? undefined : this.selectedTypes();
    this.api.getRandomWords(this.language(), this.count, types).subscribe({
      next: (words) => {
        this.cards.set(words);
        this.index.set(0);
        this.flipped.set(false);
        // 0 張：留在選張數。全勾時是這個語言完全沒有字，有篩類型時只是那些類型沒有
        this.state.set(words.length > 0 ? 'playing' : 'setup');
        if (words.length === 0) {
          this.errorMessage.set(
            types
              ? '選的類型沒有可以抽的單字（已學會的不會抽）。'
              : '這個語言沒有可以抽的單字（已學會的不會抽）。',
          );
        }
      },
      error: (error: HttpErrorResponse) => {
        this.state.set('setup');
        this.errorMessage.set(
          error.status === 0 ? '連不到伺服器，請確認後端有開。' : '抽卡失敗，請稍後再試。',
        );
      },
    });
  }

  protected flip(): void {
    this.flipped.update((value) => !value);
  }

  protected next(): void {
    if (this.isLast()) {
      this.state.set('done');
      return;
    }
    this.index.update((i) => i + 1);
    this.flipped.set(false);
  }

  protected previous(): void {
    if (this.index() > 0) {
      this.index.update((i) => i - 1);
      this.flipped.set(false);
    }
  }

  protected backToSetup(): void {
    this.state.set('setup');
    this.cards.set([]);
    this.errorMessage.set(null);
  }

  /** 在 modal 裡看完整的單字，不離開這一頁，關掉後接著看卡 */
  protected openWord(id: number): void {
    this.dialog.open<WordDetailDialog, WordDetailDialogData>(WordDetailDialog, {
      data: { id },
      width: '640px',
      maxWidth: '95vw',
      maxHeight: '90vh',
    });
  }

  /** 背面要顯示的例句：置頂意思的第一句（後端已經把置頂的排在前面） */
  protected exampleOf(word: RandomWord): string | undefined {
    return word.meanings.find((meaning) => meaning.isPinned)?.examples[0]?.sentence;
  }

  protected partOfSpeech(word: RandomWord, meaning: Meaning): string | null {
    return meaning.partOfSpeech ? partOfSpeechLabel(word.language, meaning.partOfSpeech) : null;
  }

  protected onKeydown(event: KeyboardEvent): void {
    // modal 開著時不換卡（不然按 ← → 會換到後面那張）
    if (
      this.state() !== 'playing' ||
      this.dialog.openDialogs.length > 0 ||
      event.target instanceof HTMLInputElement
    ) {
      return;
    }
    if (event.key === 'ArrowRight') {
      this.next();
    } else if (event.key === 'ArrowLeft') {
      this.previous();
    } else if (event.key === ' ') {
      // 卡片是 <button>，按空白鍵瀏覽器本來就會觸發 click；這裡只處理焦點不在卡片上的情況
      if (!(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        this.flip();
      }
    }
  }
}
