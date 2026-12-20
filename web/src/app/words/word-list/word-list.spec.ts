import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { environment } from '../../../environments/environment';
import { LanguageStore } from '../../language';
import { Word } from '../word.model';
import { WordListPage } from './word-list';

const baseUrl = `${environment.apiUrl}/words`;
const listUrl = (language: string, page = 1, pageSize = 20) =>
  `${baseUrl}?language=${language}&page=${page}&pageSize=${pageSize}`;
const page = (items: Word[], total = items.length) => ({ items, total });
const searchUrl = (q: string, mode: 'text' | 'meaning') =>
  `${baseUrl}/search?q=${encodeURIComponent(q)}&language=ja&mode=${mode}` +
  (mode === 'text' ? '&page=1&pageSize=20' : '');

function makeWord(overrides: Partial<Word>): Word {
  return {
    id: 1,
    word: '雨',
    language: 'ja',
    type: 'word',
    phonetic: null,
    reading: 'あめ',
    pitchAccent: '1',
    jlptLevel: 'N5',
    conjugation: null,
    notes: null,
    createdAt: '2026-12-16T00:00:00.000Z',
    userId: 1,
    ...overrides,
  };
}

describe('WordListPage', () => {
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
    const fixture = TestBed.createComponent(WordListPage);
    // 不能用 whenStable()：它會等 HTTP 請求回來，但請求要等測試 flush 才會回來 → 卡住
    // tick() 只跑一輪變更偵測，讓 resource 送出請求
    TestBed.tick();
    return fixture;
  }

  it('loads words of the current language and links to each word', async () => {
    const fixture = render();
    http
      .expectOne(listUrl('ja'))
      .flush(
        page([
          makeWord({ id: 1, word: '雨' }),
          makeWord({ id: 2, word: '成り行きに任せる', type: 'phrase', reading: null }),
        ]),
      );
    await fixture.whenStable();

    const links = fixture.nativeElement.querySelectorAll('a[mat-list-item]');
    expect(links.length).toBe(2);
    expect(links[0].textContent).toContain('雨');
    expect(links[0].textContent).toContain('あめ');
    expect(links[0].getAttribute('href')).toBe('/words/1');
    expect(links[1].textContent).toContain('片語');
  });

  it('switching language cancels the old request and loads the new one', async () => {
    const fixture = render();
    const oldRequest = http.expectOne(listUrl('ja'));

    TestBed.inject(LanguageStore).set('en');
    TestBed.tick();

    expect(oldRequest.cancelled).toBe(true);
    http.expectOne(listUrl('en')).flush(page([]));
  });

  it('shows a message when there are no words', async () => {
    const fixture = render();
    http.expectOne(listUrl('ja')).flush(page([]));
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('還沒有單字');
  });

  it('shows an error and retries', async () => {
    const fixture = render();
    http.expectOne(listUrl('ja')).flush(null, { status: 500, statusText: 'Internal Server Error' });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('讀取失敗');

    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')]
      .find((button) => button.textContent?.includes('再試一次'))!
      .click();
    TestBed.tick();
    http.expectOne(listUrl('ja')).flush(page([makeWord({})]));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelectorAll('a[mat-list-item]').length).toBe(1);
  });

  it('shows a paginator with the total and loads the next page', async () => {
    const fixture = render();
    http.expectOne(listUrl('ja')).flush(page([makeWord({ id: 1 })], 45));
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('1 – 20 of 45');
    fixture.nativeElement.querySelector('button.mat-mdc-paginator-navigation-next').click();
    TestBed.tick();
    http.expectOne(listUrl('ja', 2)).flush(page([makeWord({ id: 21 })], 45));
  });

  it('switching language goes back to the first page', async () => {
    const fixture = render();
    http.expectOne(listUrl('ja')).flush(page([makeWord({ id: 1 })], 45));
    await fixture.whenStable();
    fixture.nativeElement.querySelector('button.mat-mdc-paginator-navigation-next').click();
    TestBed.tick();
    http.expectOne(listUrl('ja', 2)).flush(page([makeWord({ id: 21 })], 45));

    TestBed.inject(LanguageStore).set('en');
    TestBed.tick();
    http.expectOne(listUrl('en')).flush(page([]));
  });

  describe('search', () => {
    async function search(fixture: ReturnType<typeof render>, q: string, mode = '文字') {
      const el = fixture.nativeElement as HTMLElement;
      [...el.querySelectorAll<HTMLButtonElement>('.mat-button-toggle-button')]
        .find((button) => button.textContent?.includes(mode))!
        .click();
      const input = el.querySelector<HTMLInputElement>('app-word-search input')!;
      input.value = q;
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      TestBed.tick();
    }

    it('text: shows the matched meaning under the word, with a paginator', async () => {
      const fixture = render();
      http.expectOne(listUrl('ja')).flush(page([makeWord({})]));
      await fixture.whenStable();

      await search(fixture, '降る');
      http.expectOne(searchUrl('降る', 'text')).flush({
        items: [
          {
            word: makeWord({ id: 1 }),
            meaning: { id: 9, definition: '空から降る水' },
            similarity: null,
          },
        ],
        total: 1,
        missingEmbeddings: null,
      });
      await fixture.whenStable();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.matched')?.textContent).toContain('空から降る水');
      expect(el.querySelector('.similarity')).toBeNull();
      expect(el.querySelector('mat-paginator')).not.toBeNull();
    });

    it('meaning: shows similarity, no paginator; nothing found shows a message', async () => {
      const fixture = render();
      http.expectOne(listUrl('ja')).flush(page([makeWord({})]));
      await fixture.whenStable();

      await search(fixture, '下雨', '意思');
      http.expectOne(searchUrl('下雨', 'meaning')).flush({
        items: [
          { word: makeWord({ id: 1 }), meaning: { id: 4, definition: 'rain' }, similarity: 0.704 },
        ],
        total: 1,
        missingEmbeddings: 0,
      });
      await fixture.whenStable();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.similarity')?.textContent).toContain('70%');
      expect(el.querySelector('mat-paginator')).toBeNull();
      expect(el.querySelector('app-missing-embeddings')).toBeNull();

      await search(fixture, 'zzz', '意思');
      http
        .expectOne(searchUrl('zzz', 'meaning'))
        .flush({ items: [], total: 0, missingEmbeddings: 0 });
      await fixture.whenStable();
      expect(el.textContent).toContain('找不到符合的字');
    });

    it('missing vectors: backfill button, then searches again', async () => {
      const fixture = render();
      http.expectOne(listUrl('ja')).flush(page([]));
      await fixture.whenStable();

      await search(fixture, '下雨', '意思');
      http
        .expectOne(searchUrl('下雨', 'meaning'))
        .flush({ items: [], total: 0, missingEmbeddings: 3 });
      await fixture.whenStable();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.textContent).toContain('有 3 個意思還沒有向量');
      [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('補向量'))!.click();
      http
        .expectOne({ method: 'POST', url: `${environment.apiUrl}/meanings/embeddings/backfill` })
        .flush({ embedded: 3, remaining: 0 });
      TestBed.tick();
      http
        .expectOne(searchUrl('下雨', 'meaning'))
        .flush({ items: [], total: 0, missingEmbeddings: 0 });
      await fixture.whenStable();
      expect(el.textContent).not.toContain('還沒有向量');
    });

    it('AI quota exceeded: suggests text search', async () => {
      const fixture = render();
      http.expectOne(listUrl('ja')).flush(page([]));
      await fixture.whenStable();

      await search(fixture, '下雨', '意思');
      http
        .expectOne(searchUrl('下雨', 'meaning'))
        .flush(null, { status: 429, statusText: 'Too Many Requests' });
      await fixture.whenStable();
      expect(fixture.nativeElement.textContent).toContain('AI 額度用完了');
    });
  });
});
