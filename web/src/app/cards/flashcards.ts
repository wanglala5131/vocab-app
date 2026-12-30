import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { formFieldDefaults } from '../shared/form-field-defaults';
import { SpeakButton } from '../shared/speak-button';
import { Speech } from '../shared/speech';
import { LanguageStore } from '../language';
import { WordDetailDialog, WordDetailDialogData } from '../words/word-detail/word-detail-dialog';
import { WORD_TYPE_LABELS, partOfSpeechLabel } from '../words/word.constants';
import { Meaning, RandomWord, WordType } from '../words/word.model';
import { WordsApi } from '../words/words-api';
import { CardMode, CardRating, CardReview, CardReviewsApi } from './card-reviews-api';

/** 一次可以抽幾張，跟後端 GetRandomWordsDto 的範圍一樣 */
export const MIN_COUNT = 1;
export const MAX_COUNT = 50;
const DEFAULT_COUNT = 5;
const ALL_TYPES = Object.keys(WORD_TYPE_LABELS) as WordType[];

/** 順序就是畫面上的順序，也是鍵盤的 1、2、3 */
const RATINGS: { value: CardRating; label: string }[] = [
  { value: 'unknown', label: '不認得' },
  { value: 'fuzzy', label: '模糊' },
  { value: 'known', label: '認得' },
];

/** 這一輪裡的一張卡 */
interface CardEntry {
  word: RandomWord;
  /** 按了「不認得」，這一輪最後再出現一次的 */
  isRetry: boolean;
  /** 還沒評是 null */
  review: CardReview | null;
}

/**
 * 單字卡：選張數、類型、看字或聽聲音 → 後端抽 → 一張一張看，翻面後評熟悉度 → 全部看完。
 * 狀態：setup（選張數和類型）→ playing（看卡）→ done（看完）
 */
@Component({
  selector: 'app-flashcards',
  imports: [
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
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
    // 鍵盤：← → 換張、空白鍵翻面、翻面後 1 2 3 評熟悉度（在輸入框裡打字時不算）
    '(document:keydown)': 'onKeydown($event)',
  },
})
export class FlashcardsPage {
  private readonly api = inject(WordsApi);
  private readonly reviewsApi = inject(CardReviewsApi);
  protected readonly speech = inject(Speech);
  private readonly dialog = inject(MatDialog);
  protected readonly language = inject(LanguageStore).current;
  protected readonly minCount = MIN_COUNT;
  protected readonly maxCount = MAX_COUNT;
  protected readonly ratings = RATINGS;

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
  protected readonly mode = signal<CardMode>('read');
  protected readonly cards = signal<CardEntry[]>([]);
  protected readonly index = signal(0);
  protected readonly flipped = signal(false);
  /** 正在存評分。這時不能換張，也不能再評 */
  protected readonly saving = signal(false);
  private savingRequest?: Subscription;
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly current = computed(() => this.cards()[this.index()]);
  protected readonly isLast = computed(() => this.index() === this.cards().length - 1);

  /** 不含再出現的那幾張 */
  protected readonly wordCount = computed(
    () => this.cards().filter((card) => !card.isRetry).length,
  );
  /** 看完時的統計：每一級幾個字，照第一次的評分算 */
  protected readonly summary = computed(() =>
    RATINGS.map(({ value, label }) => ({
      label,
      count: this.cards().filter((card) => !card.isRetry && card.review?.rating === value).length,
    })).filter(({ count }) => count > 0),
  );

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
    this.api.getRandomWords(this.language(), this.count, types, this.mode()).subscribe({
      next: (words) => {
        this.cards.set(words.map((word) => ({ word, isRetry: false, review: null })));
        // 0 張：留在選張數。全勾時是這個語言完全沒有字，有篩類型時只是那些類型沒有
        this.state.set(words.length > 0 ? 'playing' : 'setup');
        if (words.length === 0) {
          this.errorMessage.set(
            types
              ? '選的類型沒有可以抽的單字（已學會的不會抽）。'
              : '這個語言沒有可以抽的單字（已學會的不會抽）。',
          );
          return;
        }
        this.show(0);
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

  /** 換到第 index 張的正面。聽聲音時自動念一次 */
  private show(index: number): void {
    this.index.set(index);
    this.flipped.set(false);
    this.errorMessage.set(null);
    if (this.mode() === 'listen') {
      const { word } = this.current();
      this.speech.speak(word.word, word.language);
    }
  }

  /** 存熟悉度，存好才換下一張。評過的（回上一張）改原本那筆 */
  protected rate(rating: CardRating): void {
    if (this.saving() || !this.flipped()) {
      return;
    }
    const { word, review } = this.current();
    if (review?.rating === rating) {
      this.next();
      return;
    }
    this.saving.set(true);
    this.errorMessage.set(null);
    const request = review
      ? this.reviewsApi.update(review.id, rating)
      : this.reviewsApi.create(word.id, this.mode(), rating);
    this.savingRequest = request.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.applyReview(saved);
        this.next();
      },
      error: () => {
        this.saving.set(false);
        this.errorMessage.set('熟悉度沒有存成功，請再按一次。');
      },
    });
  }

  /** 記下這張的評分。不認得的排到這一輪最後再出現一次；改成別的就拿掉還沒評的那張 */
  private applyReview(review: CardReview): void {
    const { word, isRetry } = this.current();
    this.cards.update((cards) => {
      const updated = cards.map((card, i) => (i === this.index() ? { ...card, review } : card));
      if (isRetry) {
        return updated;
      }
      const isRetryOfThis = (card: CardEntry) => card.isRetry && card.word.id === word.id;
      if (review.rating !== 'unknown') {
        return updated.filter((card) => !isRetryOfThis(card) || card.review);
      }
      return updated.some(isRetryOfThis)
        ? updated
        : [...updated, { word, isRetry: true, review: null }];
    });
  }

  protected next(): void {
    if (this.saving()) {
      return;
    }
    if (this.isLast()) {
      this.state.set('done');
      return;
    }
    this.show(this.index() + 1);
  }

  protected previous(): void {
    if (this.index() > 0 && !this.saving()) {
      this.show(this.index() - 1);
    }
  }

  protected backToSetup(): void {
    this.savingRequest?.unsubscribe();
    this.saving.set(false);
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
    } else if (['1', '2', '3'].includes(event.key)) {
      this.rate(RATINGS[Number(event.key) - 1].value);
    } else if (event.key === ' ') {
      // 卡片是 <button>，按空白鍵瀏覽器本來就會觸發 click；這裡只處理焦點不在卡片上的情況
      if (!(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        this.flip();
      }
    }
  }
}
