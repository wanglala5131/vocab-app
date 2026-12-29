import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { environment } from '../../../environments/environment';
import { LanguageStore } from '../../language';
import { Word } from '../../words/word.model';
import { pending } from '../practice-item/practice.mock';
import { PracticePage } from './practice-page';

const api = environment.apiUrl;

const word = (id: number, text: string): Word => ({
  id,
  word: text,
  language: 'ja',
  type: 'word',
  phonetic: null,
  reading: null,
  pitchAccent: null,
  jlptLevel: null,
  conjugation: null,
  notes: null,
  createdAt: '2026-12-18T00:00:00.000Z',
  userId: 1,
  isLearned: false,
});

describe('PracticePage', () => {
  let http: HttpTestingController;

  async function settle() {
    await Promise.resolve();
    TestBed.tick();
  }

  async function render() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(LanguageStore).set('ja');
    const fixture = TestBed.createComponent(PracticePage);
    TestBed.tick();
    http
      .expectOne(`${api}/words?language=ja&page=1&pageSize=50`)
      .flush({ items: [word(1, '雨'), word(2, '学校')], total: 2 });
    http.expectOne(`${api}/practices/error-stats?language=ja&days=30`).flush([
      { errorType: 'particle', count: 4 },
      { errorType: 'conjugation', count: 2 },
    ]);
    await settle();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const button = (text: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!;
    return { fixture, el, button };
  }

  afterEach(() => http.verify());

  it('shows the error stats with Chinese names, longest bar first', async () => {
    const { el } = await render();
    const rows = [...el.querySelectorAll('.bar-row')];
    expect(rows.map((row) => row.querySelector('.label')?.textContent?.trim())).toEqual([
      '助詞',
      '動詞變化',
    ]);
    expect((rows[0].querySelector('.bar') as HTMLElement).style.width).toBe('100%');
    expect((rows[1].querySelector('.bar') as HTMLElement).style.width).toBe('50%');
  });

  it('search asks the backend; chosen words stay chosen across searches and can be removed', async () => {
    const { fixture, el, button } = await render();
    expect(button('開始').disabled).toBe(true);

    el.querySelectorAll<HTMLInputElement>('.word-list input[type=checkbox]')[0].click();
    fixture.detectChanges();
    expect(el.querySelector('.chosen')?.textContent).toContain('雨');

    const search = el.querySelector<HTMLInputElement>('app-word-search input')!;
    search.value = '学';
    search.dispatchEvent(new Event('input'));
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    TestBed.tick();
    http
      .expectOne(
        `${api}/words/search?q=${encodeURIComponent('学')}&language=ja&mode=text&page=1&pageSize=50`,
      )
      .flush({
        items: [{ word: word(2, '学校'), meaning: null, similarity: null }],
        total: 1,
        missingEmbeddings: null,
      });
    await settle();
    fixture.detectChanges();

    // 雨 不在搜尋結果裡，但還是選著
    expect(el.querySelector('.word-list')?.textContent).not.toContain('雨');
    expect(button('開始').textContent).toContain('1 個字');
    el.querySelector<HTMLInputElement>('.word-list input[type=checkbox]')!.click();
    fixture.detectChanges();
    expect(button('開始').textContent).toContain('2 個字');

    el.querySelector<HTMLButtonElement>('button[aria-label="取消選 雨"]')!.click();
    fixture.detectChanges();
    expect(button('開始').textContent).toContain('1 個字');
    expect(el.querySelector('.chosen')?.textContent).not.toContain('雨');
  });

  it('more words than one page: paginator loads the next page', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(LanguageStore).set('ja');
    const fixture = TestBed.createComponent(PracticePage);
    TestBed.tick();
    http
      .expectOne(`${api}/words?language=ja&page=1&pageSize=50`)
      .flush({ items: [word(1, '雨')], total: 60 });
    http.expectOne(`${api}/practices/error-stats?language=ja&days=30`).flush([]);
    await settle();
    fixture.detectChanges();

    fixture.nativeElement.querySelector('button.mat-mdc-paginator-navigation-next').click();
    TestBed.tick();
    http
      .expectOne(`${api}/words?language=ja&page=2&pageSize=50`)
      .flush({ items: [word(51, '霧')], total: 60 });
  });

  it('writes the chosen words one by one, then lists what was written', async () => {
    const { fixture, el, button } = await render();
    // 先勾学校再勾雨：照勾選的順序練
    el.querySelectorAll<HTMLInputElement>('.word-list input[type=checkbox]')[1].click();
    el.querySelectorAll<HTMLInputElement>('.word-list input[type=checkbox]')[0].click();
    fixture.detectChanges();
    button('開始（2 個字）').click();
    TestBed.tick();

    expect(el.querySelector('.word-text')?.textContent).toBe('学校');
    http.expectOne(`${api}/words/2`).flush({ ...word(2, '学校'), meanings: [], links: [] });
    await settle();
    fixture.detectChanges();

    const textarea = el.querySelector('textarea')!;
    textarea.value = '学校に行きます。';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    button('送出').click();
    const req = http.expectOne({ method: 'POST', url: `${api}/practices` });
    expect(req.request.body).toEqual({ wordId: 2, sentence: '学校に行きます。' });
    req.flush({ ...pending, sentence: '学校に行きます。' });
    fixture.detectChanges();
    expect(el.textContent).toContain('等待批改');

    button('下一個').click();
    TestBed.tick();
    http.expectOne(`${api}/words/1`).flush({ ...word(1, '雨'), meanings: [], links: [] });
    await settle();
    fixture.detectChanges();
    expect(el.querySelector('.word-text')?.textContent).toBe('雨');
    expect(el.querySelector('textarea')?.value).toBe('');

    button('完成').click();
    fixture.detectChanges();
    expect(el.textContent).toContain('這次寫的句子');
    expect(el.textContent).toContain('学校に行きます。');
  });
});
