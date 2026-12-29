import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AuthService } from '../../auth/auth';
import { environment } from '../../../environments/environment';
import { LanguageStore } from '../../language';
import { WordFormPage } from './word-form';

const baseUrl = `${environment.apiUrl}/words`;

// 用元件的 protected 成員直接操作表單（page['form']），比在測試裡模擬打字、點 mat-select 簡單穩定。
// TypeScript 允許用 [] 讀 protected 成員，型別檢查照樣有效。畫面上的錯誤訊息另外用 DOM 檢查
describe('WordFormPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function render() {
    const fixture = TestBed.createComponent(WordFormPage);
    TestBed.tick();
    return { fixture, page: fixture.componentInstance };
  }

  it('sends only filled fields, trimmed, and opens the new word', async () => {
    const { fixture, page } = render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    page['form'].patchValue({
      word: ' 雨 ',
      reading: 'あめ',
      pitchAccent: ' 0,2 ',
      phonetic: '/x/',
    });
    page['addMeaning']();
    page['meanings'].at(0).patchValue({ definition: 'rain', partOfSpeech: 'noun', isPinned: true });
    page['addExample'](page['meanings'].at(0));
    page['meanings'].at(0).controls.examples.at(0).patchValue({ sentence: '雨が降る。' });
    page['submit']();

    const req = http.expectOne(baseUrl);
    expect(req.request.method).toBe('POST');
    // 日文：不送音標；空白的欄位不送；前後空白去掉
    expect(req.request.body).toEqual({
      word: '雨',
      language: 'ja',
      type: 'word',
      reading: 'あめ',
      pitchAccent: '0,2',
      meanings: [
        {
          definition: 'rain',
          partOfSpeech: 'noun',
          isPinned: true,
          examples: [{ sentence: '雨が降る。' }],
        },
      ],
      links: [],
    });
    req.flush({ id: 7 });
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/words', 7], { replaceUrl: false });
  });

  it('grammar: does not send reading or pitch accent', () => {
    const { page } = render();
    page['form'].patchValue({
      word: '〜てしまう',
      type: 'grammar',
      reading: 'てしまう',
      pitchAccent: '0',
    });
    page['submit']();

    const body = http.expectOne(baseUrl).request.body;
    expect(body.reading).toBeUndefined();
    expect(body.pitchAccent).toBeUndefined();
  });

  it('does not send when the word is blank', () => {
    const { page } = render();
    page['form'].patchValue({ word: '   ' });
    page['submit']();
    http.expectNone(baseUrl);
  });

  it('pinned meaning without examples: shows the rule and does not send', () => {
    const { fixture, page } = render();
    page['form'].patchValue({ word: '雨' });
    page['addMeaning']();
    page['meanings'].at(0).patchValue({ definition: 'rain', isPinned: true });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('置頂的意思至少要有一句例句');
    page['submit']();
    http.expectNone(baseUrl);
  });

  it('uses the language chosen when the page opened, even if it changes later', () => {
    TestBed.inject(LanguageStore).set('en');
    const { page } = render();
    TestBed.inject(LanguageStore).set('ja');
    TestBed.tick();

    page['form'].patchValue({ word: 'rain', phonetic: '/reɪn/' });
    page['submit']();
    const body = http.expectOne(baseUrl).request.body;
    expect(body.language).toBe('en');
    expect(body.phonetic).toBe('/reɪn/');
  });

  it('409: shows "already exists" and lets you try again', async () => {
    const { fixture, page } = render();
    page['form'].patchValue({ word: '雨' });
    page['submit']();
    http
      .expectOne(baseUrl)
      .flush({ message: 'This word already exists' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('這個單字已經存在');
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(false);
  });

  it('AI fill: does not open when the word is blank', () => {
    const { page } = render();
    const open = vi.spyOn(TestBed.inject(MatDialog), 'open');
    page['openAiFill']();
    expect(open).not.toHaveBeenCalled();
    expect(page['form'].controls.word.touched).toBe(true);
  });

  it('AI fill: replaces the chosen fields and adds meanings after the existing ones', () => {
    const { page } = render();
    const open = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue({
      afterClosed: () =>
        of({
          fields: { reading: 'あめ' },
          meanings: [
            {
              partOfSpeech: 'noun',
              definition: '空から降る水',
              synonyms: null,
              antonyms: '晴れ',
              collocations: '雨が降る, 雨がやむ',
              examples: [{ sentence: '雨が降る。' }, { sentence: '雨がやむ。' }],
            },
          ],
        }),
    } as MatDialogRef<unknown>);
    page['form'].patchValue({ word: ' 雨 ', reading: 'x', notes: 'mine' });
    page['addMeaning']();
    page['meanings'].at(0).patchValue({ definition: 'rain' });
    page['openAiFill']();

    expect(open.mock.calls[0][1]?.data).toMatchObject({
      word: '雨',
      language: 'ja',
      type: 'word',
      current: { reading: 'x', notes: 'mine', definitions: ['rain'] },
    });
    const value = page['form'].getRawValue();
    expect(value.reading).toBe('あめ');
    expect(value.notes).toBe('mine');
    expect(value.meanings.map((meaning) => meaning.definition)).toEqual(['rain', '空から降る水']);
    expect(value.meanings[1]).toMatchObject({
      partOfSpeech: 'noun',
      synonyms: '',
      antonyms: '晴れ',
      collocations: '雨が降る, 雨がやむ',
    });
    expect(value.meanings[1].examples.map((example) => example.sentence)).toEqual([
      '雨が降る。',
      '雨がやむ。',
    ]);
    http.expectNone(baseUrl);
  });

  it('AI fill: cancelling changes nothing', () => {
    const { page } = render();
    vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue({
      afterClosed: () => of(undefined),
    } as MatDialogRef<unknown>);
    page['form'].patchValue({ word: '雨', notes: 'mine' });
    const before = page['form'].getRawValue();
    page['openAiFill']();
    expect(page['form'].getRawValue()).toEqual(before);
  });

  describe('editing', () => {
    const saved = {
      id: 7,
      word: '雨',
      language: 'ja',
      type: 'word',
      phonetic: null,
      reading: 'あめ',
      pitchAccent: '1',
      jlptLevel: 'N5',
      conjugation: null,
      notes: 'old',
      isLearned: false,
      kanjiumAccent: '1',
      meanings: [
        {
          id: 10,
          partOfSpeech: 'noun',
          definition: 'rain',
          translation: '雨',
          synonyms: null,
          antonyms: null,
          collocations: null,
          isPinned: true,
          examples: [
            { id: 100, sentence: '雨が降る。', notes: null },
            { id: 101, sentence: '雨がやむ。', notes: '停' },
          ],
        },
        {
          id: 11,
          partOfSpeech: null,
          definition: 'rainy weather',
          translation: null,
          synonyms: null,
          antonyms: null,
          collocations: null,
          isPinned: false,
          examples: [],
        },
      ],
      links: [{ id: 5, title: 'jisho', url: 'https://jisho.org' }],
    };

    async function renderEditing() {
      // toolbar 選的是英文，編輯時要用單字自己的語言
      TestBed.inject(LanguageStore).set('en');
      const fixture = TestBed.createComponent(WordFormPage);
      fixture.componentRef.setInput('id', '7');
      TestBed.tick();
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
      http.expectOne(`${baseUrl}/7`).flush(saved);
      await fixture.whenStable();
      return { fixture, page: fixture.componentInstance };
    }

    it('fills the form, and sends ids for saved items and none for new ones', async () => {
      const { fixture, page } = await renderEditing();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      expect(fixture.nativeElement.querySelector('h1').textContent).toContain('編輯日文單字');

      page['form'].patchValue({ notes: '' });
      page['removeExample'](page['meanings'].at(0), 1);
      page['addExample'](page['meanings'].at(0));
      page['meanings'].at(0).controls.examples.at(1).patchValue({ sentence: '大雨。' });
      page['submit']();

      const req = http.expectOne({ method: 'PUT', url: `${baseUrl}/7` });
      expect(JSON.parse(JSON.stringify(req.request.body))).toEqual({
        word: '雨',
        type: 'word',
        reading: 'あめ',
        pitchAccent: '1',
        jlptLevel: 'N5',
        meanings: [
          {
            id: 10,
            definition: 'rain',
            partOfSpeech: 'noun',
            translation: '雨',
            isPinned: true,
            examples: [{ id: 100, sentence: '雨が降る。' }, { sentence: '大雨。' }],
          },
          { id: 11, definition: 'rainy weather', isPinned: false, examples: [] },
        ],
        links: [{ id: 5, title: 'jisho', url: 'https://jisho.org' }],
      });
      req.flush({ id: 7 });
      await fixture.whenStable();
      expect(navigate).toHaveBeenCalledWith(['/words', 7], { replaceUrl: true });
    });

    it('asks before saving when a saved meaning was removed', async () => {
      const { page } = await renderEditing();
      const open = vi
        .spyOn(TestBed.inject(MatDialog), 'open')
        .mockReturnValue({ afterClosed: () => of(undefined) } as MatDialogRef<unknown>);
      page['removeMeaning'](1);
      page['submit']();
      expect(open).toHaveBeenCalled();
      http.expectNone({ method: 'PUT', url: `${baseUrl}/7` });

      open.mockReturnValue({ afterClosed: () => of(true) } as MatDialogRef<unknown>);
      page['submit']();
      const req = http.expectOne({ method: 'PUT', url: `${baseUrl}/7` });
      expect(req.request.body.meanings).toHaveLength(1);
    });

    it('404 when saving: says it was changed elsewhere, and keeps the form', async () => {
      const { fixture, page } = await renderEditing();
      page['submit']();
      http
        .expectOne({ method: 'PUT', url: `${baseUrl}/7` })
        .flush(null, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();
      expect(fixture.nativeElement.textContent).toContain('在別的地方改過或刪掉了');
      expect(fixture.nativeElement.querySelector('form')).not.toBeNull();
    });

    it('word not found: no form', async () => {
      const fixture = TestBed.createComponent(WordFormPage);
      fixture.componentRef.setInput('id', '999');
      TestBed.tick();
      http.expectOne(`${baseUrl}/999`).flush(null, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();
      expect(fixture.nativeElement.textContent).toContain('找不到這個單字');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
    });
  });

  it('link URL must start with http(s)', () => {
    const { page } = render();
    page['form'].patchValue({ word: '雨' });
    page['addLink']();
    page['links'].at(0).patchValue({ title: 'x', url: 'javascript:alert(1)' });
    page['submit']();
    http.expectNone(baseUrl);
  });

  it('demo user: shows how many AI fills are left, and disables AI fill at 0', async () => {
    const auth = TestBed.inject(AuthService);
    const result = auth.ensureUser();
    http.expectOne(`${environment.apiUrl}/auth/me`).flush({
      id: 42,
      email: 'demo-x@demo.invalid',
      demoExpiresAt: '2026-12-22T08:00:00.000Z',
      aiUsage: { fill: { used: 5, limit: 5 }, grade: { used: 0, limit: 5 } },
    });
    await result;

    const { fixture } = render();
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button.ai-fill',
    )!;
    expect(button.textContent).toContain('（剩 0 次）');
    expect(button.disabled).toBe(true);
  });
});
