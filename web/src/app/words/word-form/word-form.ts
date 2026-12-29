import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';
import { of, tap } from 'rxjs';

import { AuthService } from '../../auth/auth';
import { ConfirmDialog, ConfirmDialogData } from '../../shared/confirm-dialog';
import { formFieldDefaults } from '../../shared/form-field-defaults';
import { httpStatusOf } from '../../shared/http-error';
import { LanguageStore } from '../../language';
import { notBlank } from '../../shared/validators';
import { AiFillDialog, AiFillDialogData, AiFillSelection } from '../ai-fill/ai-fill-dialog';
import { PART_OF_SPEECH_OPTIONS, WORD_TYPE_LABELS } from '../word.constants';
import { JlptLevel, PartOfSpeech, ReplaceWordRequest, WordDetail, WordType } from '../word.model';
import { WordsApi } from '../words-api';

// 表單的型別。用 NonNullableFormBuilder 建立，reset() 會回到初始值而不是 null。
// id 沒有對應的輸入框：編輯時記著是資料庫的哪一筆，null 是新加的
type ExampleForm = FormGroup<{
  id: FormControl<number | null>;
  sentence: FormControl<string>;
  notes: FormControl<string>;
}>;

type MeaningForm = FormGroup<{
  id: FormControl<number | null>;
  definition: FormControl<string>;
  partOfSpeech: FormControl<PartOfSpeech | null>;
  translation: FormControl<string>;
  synonyms: FormControl<string>;
  antonyms: FormControl<string>;
  collocations: FormControl<string>;
  isPinned: FormControl<boolean>;
  examples: FormArray<ExampleForm>;
}>;

type LinkForm = FormGroup<{
  id: FormControl<number | null>;
  title: FormControl<string>;
  url: FormControl<string>;
}>;

/**
 * 置頂的意思至少要有一句例句。後端也會檢查（400），前端先擋是為了馬上提示，不用送出才知道。
 * 掛在「意思」這個 group 上，因為要同時看 isPinned 和 examples 兩個欄位
 */
function pinnedNeedsExample(group: AbstractControl): ValidationErrors | null {
  const meaning = group as MeaningForm;
  const isPinned = meaning.controls.isPinned.value;
  return isPinned && meaning.controls.examples.length === 0 ? { pinnedNeedsExample: true } : null;
}

/**
 * 新增單字（/words/new）和編輯單字（/words/:id/edit）共用。
 * 單字本身、意思（含例句）、參考連結一次送出（後端用交易一起存）
 */
@Component({
  selector: 'app-word-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
  ],
  providers: [formFieldDefaults],
  templateUrl: './word-form.html',
  styleUrl: './word-form.scss',
})
export class WordFormPage {
  /** 編輯時是網址裡的單字 id，新增時沒有 */
  readonly id = input<string>();
  protected readonly editing = computed(() => this.id() !== undefined);

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(WordsApi);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  /** 試用帳號的 AI 補字剩幾次；一般使用者是 null（沒有限制） */
  private readonly auth = inject(AuthService);
  protected readonly aiFillLeft = computed(() => this.auth.aiRemaining()?.fill ?? null);

  /**
   * 新增時語言用打開這一頁時 toolbar 選的，之後固定不變（這一頁的語言切換是鎖住的，見 app.routes.ts）。
   * 用 signal() 存一份當下的值，而不是直接用 LanguageStore 的 signal，就算有別的地方改了語言，表單也不受影響。
   * 編輯時用單字自己的語言
   */
  protected readonly language = signal(inject(LanguageStore).current());
  protected readonly typeOptions = Object.entries(WORD_TYPE_LABELS) as [WordType, string][];
  protected readonly jlptLevels: JlptLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];
  protected readonly partOfSpeechOptions = computed(() => PART_OF_SPEECH_OPTIONS[this.language()]);

  protected readonly form = this.fb.group({
    word: ['', notBlank],
    type: this.fb.control<WordType>('word'),
    phonetic: [''],
    reading: [''],
    // 可以有好幾個，例如 0,2；照重音資料原樣存文字
    pitchAccent: [''],
    jlptLevel: this.fb.control<JlptLevel | null>(null),
    conjugation: [''],
    notes: [''],
    meanings: this.fb.array<MeaningForm>([]),
    links: this.fb.array<LinkForm>([]),
  });

  /**
   * 表單的值不是 signal，模板要跟著「類型」切換顯示的欄位，所以把 valueChanges 轉成 signal。
   * 文法沒有音標、讀音、重音
   */
  private readonly type = toSignal(this.form.controls.type.valueChanges, {
    initialValue: this.form.controls.type.value,
  });
  protected readonly showPronunciation = computed(() => this.type() !== 'grammar');

  /** 編輯時先讀出原本的單字，填進表單 */
  protected readonly original = rxResource({
    params: () => this.id(),
    stream: ({ params }) => this.api.getWord(Number(params)).pipe(tap((word) => this.fill(word))),
  });
  /** id 不是數字時後端回 400，不存在回 404 */
  protected readonly notFound = computed(() => {
    const status = httpStatusOf(this.original.error());
    return status === 400 || status === 404;
  });

  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected get meanings(): FormArray<MeaningForm> {
    return this.form.controls.meanings;
  }

  protected get links(): FormArray<LinkForm> {
    return this.form.controls.links;
  }

  protected addMeaning(): void {
    this.meanings.push(
      this.fb.group(
        {
          id: this.fb.control<number | null>(null),
          definition: ['', notBlank],
          partOfSpeech: this.fb.control<PartOfSpeech | null>(null),
          translation: [''],
          synonyms: [''],
          antonyms: [''],
          collocations: [''],
          isPinned: [false],
          examples: this.fb.array<ExampleForm>([]),
        },
        { validators: pinnedNeedsExample },
      ),
    );
  }

  protected removeMeaning(index: number): void {
    this.meanings.removeAt(index);
  }

  protected addExample(meaning: MeaningForm): void {
    meaning.controls.examples.push(
      this.fb.group({
        id: this.fb.control<number | null>(null),
        sentence: ['', notBlank],
        notes: [''],
      }),
    );
  }

  protected removeExample(meaning: MeaningForm, index: number): void {
    meaning.controls.examples.removeAt(index);
  }

  protected addLink(): void {
    this.links.push(
      this.fb.group({
        id: this.fb.control<number | null>(null),
        title: ['', notBlank],
        // 只收 http(s)，連結會用在 <a href>
        url: ['', [notBlank, Validators.pattern(/^https?:\/\/\S+$/)]],
      }),
    );
  }

  protected removeLink(index: number): void {
    this.links.removeAt(index);
  }

  /** 把原本的單字填進表單 */
  private fill(word: WordDetail): void {
    this.language.set(word.language);
    this.meanings.clear();
    this.links.clear();
    this.form.patchValue({
      word: word.word,
      type: word.type,
      phonetic: word.phonetic ?? '',
      reading: word.reading ?? '',
      pitchAccent: word.pitchAccent ?? '',
      jlptLevel: word.jlptLevel,
      conjugation: word.conjugation ?? '',
      notes: word.notes ?? '',
    });
    for (const meaning of word.meanings) {
      this.addMeaning();
      const meaningForm = this.meanings.at(-1);
      meaningForm.patchValue({
        id: meaning.id,
        definition: meaning.definition,
        partOfSpeech: meaning.partOfSpeech,
        translation: meaning.translation ?? '',
        synonyms: meaning.synonyms ?? '',
        antonyms: meaning.antonyms ?? '',
        collocations: meaning.collocations ?? '',
        isPinned: meaning.isPinned,
      });
      for (const { id, sentence, notes } of meaning.examples) {
        this.addExample(meaningForm);
        meaningForm.controls.examples.at(-1).patchValue({ id, sentence, notes: notes ?? '' });
      }
    }
    for (const { id, title, url } of word.links) {
      this.addLink();
      this.links.at(-1).patchValue({ id, title, url });
    }
  }

  /** 打開 AI 補字的 modal，關掉後把勾選的內容填進表單 */
  protected openAiFill(): void {
    const word = this.form.controls.word;
    if (word.invalid) {
      word.markAsTouched();
      return;
    }
    const value = this.form.getRawValue();

    this.dialog
      .open<AiFillDialog, AiFillDialogData, AiFillSelection>(AiFillDialog, {
        data: {
          word: value.word.trim(),
          language: this.language(),
          type: value.type,
          current: {
            phonetic: value.phonetic,
            reading: value.reading,
            pitchAccent: value.pitchAccent,
            conjugation: value.conjugation,
            notes: value.notes,
            definitions: value.meanings.map((meaning) => meaning.definition),
          },
        },
        width: '640px',
        maxWidth: '95vw',
        maxHeight: '90vh',
      })
      .afterClosed()
      .subscribe((selection) => {
        // 按取消、按 Esc 或點旁邊關掉時是 undefined
        if (selection) {
          this.applyAiFill(selection);
        }
      });
  }

  /** 欄位用取代的，意思加在原本的後面 */
  private applyAiFill({ fields, meanings }: AiFillSelection): void {
    this.form.patchValue(fields);

    for (const meaning of meanings) {
      this.addMeaning();
      const meaningForm = this.meanings.at(-1);
      meaningForm.patchValue({
        definition: meaning.definition,
        partOfSpeech: meaning.partOfSpeech,
        synonyms: meaning.synonyms ?? '',
        antonyms: meaning.antonyms ?? '',
        collocations: meaning.collocations ?? '',
      });
      for (const { sentence } of meaning.examples) {
        this.addExample(meaningForm);
        meaningForm.controls.examples.at(-1).patchValue({ sentence });
      }
    }
  }

  protected submit(): void {
    if (this.form.invalid) {
      // 讓還沒碰過的欄位也顯示錯誤
      this.form.markAllAsTouched();
      return;
    }
    // 送出中再按一次不會重送（按鈕也會 disabled）
    if (this.saving()) {
      return;
    }
    this.confirmRemovedMeanings().subscribe((confirmed) => {
      if (confirmed) {
        this.save();
      }
    });
  }

  /** 刪掉原本的意思時，連到它的造句練習也會一起刪掉，先問過。沒刪就直接通過 */
  private confirmRemovedMeanings() {
    const original = this.original.hasValue() ? this.original.value().meanings : [];
    const kept = this.meanings.getRawValue().map((meaning) => meaning.id);
    const removed = original.filter((meaning) => !kept.includes(meaning.id));
    if (removed.length === 0) {
      return of(true);
    }
    return this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
        data: {
          message: `你刪掉了 ${removed.length} 個意思。儲存後，練習那個意思寫的句子也會一起刪掉，不能復原。`,
          confirmText: '儲存',
        },
      })
      .afterClosed();
  }

  private save(): void {
    this.saving.set(true);
    this.errorMessage.set(null);

    const body = this.toRequest();
    const id = this.id();
    const request =
      id === undefined
        ? this.api.createWord({ ...body, language: this.language() })
        : this.api.replaceWord(Number(id), body);
    request.subscribe({
      // 編輯完按上一頁，不要又回到編輯頁
      next: (word) => this.router.navigate(['/words', word.id], { replaceUrl: this.editing() }),
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.errorMessage.set(messageFor(error));
      },
    });
  }

  /**
   * 表單的值 → API 的 body，新增和編輯共用（新增時 id 都是空的，不會送）。
   * 空字串不送（送空字串會存成 ''，不是 null；編輯時沒送就是清空）；
   * 跟目前語言、類型無關的欄位也不送（例如切到英文前填過的讀音）
   */
  private toRequest(): ReplaceWordRequest {
    const value = this.form.getRawValue();
    const isJa = this.language() === 'ja';
    const pronunciation = this.showPronunciation();

    return {
      word: value.word.trim(),
      type: value.type,
      phonetic: !isJa && pronunciation ? optional(value.phonetic) : undefined,
      reading: isJa && pronunciation ? optional(value.reading) : undefined,
      pitchAccent: isJa && pronunciation ? optional(value.pitchAccent) : undefined,
      jlptLevel: isJa ? (value.jlptLevel ?? undefined) : undefined,
      conjugation: optional(value.conjugation),
      notes: optional(value.notes),
      meanings: value.meanings.map((meaning) => ({
        id: meaning.id ?? undefined,
        definition: meaning.definition.trim(),
        partOfSpeech: meaning.partOfSpeech ?? undefined,
        translation: optional(meaning.translation),
        synonyms: optional(meaning.synonyms),
        antonyms: optional(meaning.antonyms),
        collocations: optional(meaning.collocations),
        isPinned: meaning.isPinned,
        examples: meaning.examples.map((example) => ({
          id: example.id ?? undefined,
          sentence: example.sentence.trim(),
          notes: optional(example.notes),
        })),
      })),
      links: value.links.map((link) => ({
        id: link.id ?? undefined,
        title: link.title.trim(),
        url: link.url.trim(),
      })),
    };
  }
}

/** 去掉前後空白，空的就不送（undefined 在 JSON.stringify 時會被拿掉） */
function optional(value: string): string | undefined {
  return value.trim() || undefined;
}

function messageFor(error: HttpErrorResponse): string {
  switch (error.status) {
    case 0:
      return '連不到伺服器，請確認後端有開。';
    case 404:
      return '這個單字在別的地方改過或刪掉了，請重新整理再編輯。';
    case 409:
      return '這個單字已經存在。';
    case 400: {
      // Nest 的驗證錯誤：{ message: string[] | string }。前端已經先擋過，會到這裡通常是前後端規則不一致
      const message: unknown = error.error?.message;
      const detail = Array.isArray(message) ? message.join('、') : message;
      return `有欄位格式不對${detail ? `：${detail}` : '。'}`;
    }
    default:
      return '儲存失敗，請稍後再試。';
  }
}
