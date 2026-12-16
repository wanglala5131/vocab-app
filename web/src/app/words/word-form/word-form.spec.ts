import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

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

    page['form'].patchValue({ word: ' 雨 ', reading: 'あめ', pitchAccent: 1, phonetic: '/x/' });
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
      pitchAccent: 1,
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
    expect(navigate).toHaveBeenCalledWith(['/words', 7]);
  });

  it('grammar: does not send reading or pitch accent', () => {
    const { page } = render();
    page['form'].patchValue({
      word: '〜てしまう',
      type: 'grammar',
      reading: 'てしまう',
      pitchAccent: 0,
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

  it('link URL must start with http(s)', () => {
    const { page } = render();
    page['form'].patchValue({ word: '雨' });
    page['addLink']();
    page['links'].at(0).patchValue({ title: 'x', url: 'javascript:alert(1)' });
    page['submit']();
    http.expectNone(baseUrl);
  });
});
