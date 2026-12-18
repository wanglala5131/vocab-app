import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Language } from '../../words/word.model';
import { errorTypeLabel } from '../practice.constants';
import { PracticesApi } from '../practices-api';

const DAY_OPTIONS = [7, 30, 90];

/** 常犯的錯誤：最近幾天寫的句子裡，每種錯誤幾次，用長條圖顯示 */
@Component({
  selector: 'app-error-stats',
  templateUrl: './error-stats.html',
  styleUrl: './error-stats.scss',
})
export class ErrorStats {
  private readonly api = inject(PracticesApi);

  readonly language = input.required<Language>();

  protected readonly dayOptions = DAY_OPTIONS;
  protected readonly days = signal(30);

  protected readonly stats = rxResource({
    params: () => ({ language: this.language(), days: this.days() }),
    stream: ({ params }) => this.api.getErrorStats(params.language, params.days),
  });

  /** 長條的長度用最多的那種當 100% */
  protected readonly bars = computed(() => {
    const stats = this.stats.hasValue() ? this.stats.value() : [];
    const max = Math.max(1, ...stats.map((stat) => stat.count));
    return stats.map((stat) => ({
      label: errorTypeLabel(this.language(), stat.errorType),
      count: stat.count,
      percent: (stat.count / max) * 100,
    }));
  });
}
