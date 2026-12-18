import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { Language, Meaning } from '../../words/word.model';
import { Practice } from '../practice.model';
import { removePractice, replacePractice } from '../practice-list';
import { PracticeItem } from '../practice-item/practice-item';
import { PracticesApi } from '../practices-api';
import { WritePractice } from '../write-practice/write-practice';

/** 單字頁的「練習過的句子」：寫一句、列出這個字的練習（新的在前面） */
@Component({
  selector: 'app-word-practices',
  imports: [MatButtonModule, MatIconModule, MatProgressBarModule, PracticeItem, WritePractice],
  templateUrl: './word-practices.html',
  styleUrl: './word-practices.scss',
})
export class WordPractices {
  private readonly api = inject(PracticesApi);

  readonly wordId = input.required<number>();
  readonly word = input.required<string>();
  readonly language = input.required<Language>();
  readonly meanings = input.required<readonly Meaning[]>();

  protected readonly writing = signal(false);

  private readonly loaded = rxResource({
    params: () => this.wordId(),
    stream: ({ params }) => this.api.getWordPractices(params),
  });
  protected readonly loading = this.loaded.isLoading;
  protected readonly loadError = this.loaded.error;

  /** 抓回來的清單。寫一句、批改、刪除後直接改這份，不用重抓整個清單 */
  protected readonly practices = linkedSignal<Practice[]>(() =>
    this.loaded.hasValue() ? this.loaded.value() : [],
  );

  protected reload(): void {
    this.loaded.reload();
  }

  protected onCreated(practice: Practice): void {
    this.practices.update((list) => [practice, ...list]);
    this.writing.set(false);
  }

  protected onChanged(practice: Practice): void {
    this.practices.update((list) => replacePractice(list, practice));
  }

  protected onDeleted(id: number): void {
    this.practices.update((list) => removePractice(list, id));
  }
}
