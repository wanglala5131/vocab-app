import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { LanguageStore } from '../../language';
import { formFieldDefaults } from '../../shared/form-field-defaults';
import { Word } from '../../words/word.model';
import { WordsApi } from '../../words/words-api';
import { ErrorStats } from '../error-stats/error-stats';
import { Practice } from '../practice.model';
import { PracticeItem } from '../practice-item/practice-item';
import { WritePractice } from '../write-practice/write-practice';

/**
 * 練習頁：常犯的錯誤 → 勾選要練的字 → 一個接一個寫 → 看這次寫的句子。
 * 狀態：setup（選字）→ writing（寫）→ done（寫完）
 */
@Component({
  selector: 'app-practice-page',
  imports: [
    RouterLink,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    ErrorStats,
    PracticeItem,
    WritePractice,
  ],
  providers: [formFieldDefaults],
  templateUrl: './practice-page.html',
  styleUrl: './practice-page.scss',
})
export class PracticePage {
  private readonly api = inject(WordsApi);
  protected readonly language = inject(LanguageStore).current;

  protected readonly state = signal<'setup' | 'writing' | 'done'>('setup');

  protected readonly words = rxResource({
    params: () => this.language(),
    // 暫時一次拿 100 個（後端的上限），第 6 步改成跟單字列表一樣搜尋＋分頁
    stream: ({ params }) =>
      this.api.getWords({ language: params, pageSize: 100 }).pipe(map((page) => page.items)),
    defaultValue: [],
  });

  protected readonly search = signal('');
  protected readonly filteredWords = computed(() => {
    const keyword = this.search().trim().toLowerCase();
    const words = this.words.value();
    return keyword
      ? words.filter(
          (word) => word.word.toLowerCase().includes(keyword) || word.reading?.includes(keyword),
        )
      : words;
  });

  /** 勾選的字，照勾選的順序。換語言就清空 */
  protected readonly selected = linkedSignal<Word[]>(() => {
    this.language();
    return [];
  });
  protected readonly selectedIds = computed(() => new Set(this.selected().map((w) => w.id)));

  protected readonly index = signal(0);
  protected readonly current = computed(() => this.selected()[this.index()]);
  protected readonly isLast = computed(() => this.index() === this.selected().length - 1);

  /** 目前這個字的意思，寫句子時可以選要練哪個 */
  protected readonly currentDetail = rxResource({
    params: () => (this.state() === 'writing' ? this.current()?.id : undefined),
    stream: ({ params }) => this.api.getWord(params),
  });

  /** 這一輪寫的句子，每句記著是哪個字 */
  protected readonly written = signal<{ wordId: number; word: string; practice: Practice }[]>([]);
  /** 目前這個字剛寫的句子，顯示在輸入框下面，可以馬上請 AI 批改 */
  protected readonly currentWritten = computed(() =>
    this.written().filter((item) => item.wordId === this.current()?.id),
  );

  constructor() {
    // 寫到一半切換語言：回到選字，不然畫面上是另一個語言的字
    effect(() => {
      this.language();
      untracked(() => this.backToSetup());
    });
  }

  protected toggle(word: Word, checked: boolean): void {
    this.selected.update((list) =>
      checked ? [...list, word] : list.filter((item) => item.id !== word.id),
    );
  }

  protected start(): void {
    if (this.selected().length === 0) {
      return;
    }
    this.index.set(0);
    this.written.set([]);
    this.state.set('writing');
  }

  protected next(): void {
    if (this.isLast()) {
      this.state.set('done');
      return;
    }
    this.index.update((i) => i + 1);
  }

  protected previous(): void {
    if (this.index() > 0) {
      this.index.update((i) => i - 1);
    }
  }

  protected onCreated(practice: Practice): void {
    const { id, word } = this.current();
    this.written.update((list) => [...list, { wordId: id, word, practice }]);
  }

  protected onChanged(practice: Practice): void {
    this.written.update((list) =>
      list.map((item) => (item.practice.id === practice.id ? { ...item, practice } : item)),
    );
  }

  protected onDeleted(id: number): void {
    this.written.update((list) => list.filter((item) => item.practice.id !== id));
  }

  protected backToSetup(): void {
    this.state.set('setup');
    this.index.set(0);
    this.written.set([]);
  }
}
