import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { AuthService } from '../../auth/auth';
import { aiErrorMessage } from '../../shared/ai-error-message';
import { PART_OF_SPEECH_OPTIONS, partOfSpeechLabel } from '../word.constants';
import { AiFillMeaning, AiFillRequest } from '../word.model';
import { WordsApi } from '../words-api';

const FIELD_LABELS = {
  phonetic: '音標',
  reading: '讀音',
  pitchAccent: '重音',
  conjugation: '動詞變化',
  notes: '筆記',
};
type FieldKey = keyof typeof FIELD_LABELS;
type Fields = Record<FieldKey, string>;

/** 這個語言用不到的欄位：日文沒有音標，英文沒有讀音和重音 */
const UNUSED_FIELDS: Record<AiFillRequest['language'], FieldKey[]> = {
  ja: ['phonetic'],
  en: ['reading', 'pitchAccent'],
};

const SOURCE_LABELS = { kanjium: 'Kanjium' };

export interface AiFillDialogData extends AiFillRequest {
  /** 表單目前的內容，用來決定預設勾不勾、顯示會取代掉什麼 */
  current: Fields & { definitions: string[] };
}

/** 勾選的內容。沒勾的欄位不會有那個 key */
export interface AiFillSelection {
  fields: Partial<Fields>;
  meanings: AiFillMeaning[];
}

/** AI 補字的 modal：打開就問 AI，勾選要的，按「填入」把勾選的內容交回表單。不會存進資料庫 */
@Component({
  selector: 'app-ai-fill-dialog',
  imports: [MatButtonModule, MatCheckboxModule, MatDialogModule, MatProgressBarModule],
  templateUrl: './ai-fill-dialog.html',
  styleUrl: './ai-fill-dialog.scss',
})
export class AiFillDialog {
  private readonly api = inject(WordsApi);
  private readonly auth = inject(AuthService);
  /** 試用帳號的 AI 補字用完了：「重新產生」也算一次，所以停用 */
  protected readonly noFillLeft = computed(() => this.auth.aiRemaining()?.fill === 0);
  private readonly dialogRef = inject<MatDialogRef<AiFillDialog, AiFillSelection>>(MatDialogRef);
  protected readonly data = inject<AiFillDialogData>(MAT_DIALOG_DATA);

  /** 按了幾次「重新產生」。每按一次數字就變，resource 會重新送請求 */
  private readonly refetchCount = signal(0);

  /** modal 關掉時元件會被銷毀，還沒回來的請求會自動取消 */
  protected readonly result = rxResource({
    params: () => this.refetchCount(),
    stream: ({ params: count }) => {
      const { word, language, type } = this.data;
      return this.api.aiFill({ word, language, type }, count > 0);
    },
  });

  /** 可以勾的欄位。AI 沒填的、這個語言用不到的、跟表單一樣的都不列 */
  protected readonly fields = computed(() => {
    if (!this.result.hasValue()) {
      return [];
    }
    const response = this.result.value();
    const unused = UNUSED_FIELDS[this.data.language];
    const source = response.pitchAccentSource;
    return (Object.keys(FIELD_LABELS) as FieldKey[])
      .filter((key) => !unused.includes(key))
      .map((key) => ({
        key,
        label: FIELD_LABELS[key],
        value: response[key]?.trim() ?? '',
        current: this.data.current[key].trim(),
        // 重音不是 AI 給的，標出資料來源
        source: key === 'pitchAccent' && source ? SOURCE_LABELS[source] : null,
      }))
      .filter((field) => field.value && field.value !== field.current);
  });

  /** 詞性不在這個語言的清單裡就清掉，不然下拉選單選不到、後端也會回 400 */
  protected readonly meanings = computed<AiFillMeaning[]>(() => {
    if (!this.result.hasValue()) {
      return [];
    }
    const allowed = PART_OF_SPEECH_OPTIONS[this.data.language].map((option) => option.value);
    return this.result.value().meanings.map((meaning) => ({
      ...meaning,
      partOfSpeech:
        meaning.partOfSpeech && allowed.includes(meaning.partOfSpeech)
          ? meaning.partOfSpeech
          : null,
    }));
  });

  /** 預設勾選：表單還是空的欄位。AI 的結果一換就重算 */
  protected readonly selectedFields = linkedSignal<ReadonlySet<FieldKey>>(
    () =>
      new Set(
        this.fields()
          .filter((field) => !field.current)
          .map((field) => field.key),
      ),
  );

  /** 預設勾選：表單裡還沒有的解釋。存的是第幾個意思 */
  protected readonly selectedMeanings = linkedSignal<ReadonlySet<number>>(
    () =>
      new Set(
        this.meanings().flatMap((meaning, index) => (this.alreadyInForm(meaning) ? [] : [index])),
      ),
  );

  protected readonly nothingSelected = computed(
    () => this.selectedFields().size === 0 && this.selectedMeanings().size === 0,
  );

  /** 讀音在重音資料裡查不到時提醒。AI 給的讀音是空的就不提醒（沒有東西可以確認） */
  protected readonly readingWarning = computed(() => {
    if (!this.result.hasValue()) {
      return null;
    }
    const { readingWarning, reading } = this.result.value();
    return readingWarning && reading ? reading : null;
  });

  protected readonly errorMessage = computed(() => aiErrorMessage(this.result.error(), '補字'));

  protected readonly partOfSpeechLabel = partOfSpeechLabel;

  protected alreadyInForm(meaning: AiFillMeaning): boolean {
    return this.data.current.definitions.some(
      (definition) => definition.trim() === meaning.definition.trim(),
    );
  }

  /** 不用快取，重問 AI。勾選會依新的答案重算 */
  protected refetch(): void {
    this.refetchCount.update((count) => count + 1);
  }

  protected toggleField(key: FieldKey): void {
    this.selectedFields.update((selected) => toggled(selected, key));
  }

  protected toggleMeaning(index: number): void {
    this.selectedMeanings.update((selected) => toggled(selected, index));
  }

  protected apply(): void {
    const fields: Partial<Fields> = {};
    for (const { key, value } of this.fields()) {
      if (this.selectedFields().has(key)) {
        fields[key] = value;
      }
    }
    this.dialogRef.close({
      fields,
      meanings: this.meanings().filter((_, index) => this.selectedMeanings().has(index)),
    });
  }
}

/** 回傳新的 Set：signal 用 === 判斷有沒有變，直接改原本的 Set 畫面不會更新 */
function toggled<T>(selected: ReadonlySet<T>, item: T): ReadonlySet<T> {
  const next = new Set(selected);
  if (!next.delete(item)) {
    next.add(item);
  }
  return next;
}
