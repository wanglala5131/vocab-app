import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { environment } from '../../../environments/environment';
import { LanguageStore } from '../../language';
import { Word } from '../../words/word.model';
import { pending } from '../practice-item/practice-item.spec';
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
      .expectOne(`${api}/words?language=ja&pageSize=100`)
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

  it('search filters the word list; start is disabled until a word is chosen', async () => {
    const { fixture, el, button } = await render();
    expect(button('開始').disabled).toBe(true);

    const search = el.querySelector<HTMLInputElement>('.search input')!;
    search.value = '学';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.querySelector('.word-list')?.textContent).not.toContain('雨');
    expect(el.querySelector('.word-list')?.textContent).toContain('学校');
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
