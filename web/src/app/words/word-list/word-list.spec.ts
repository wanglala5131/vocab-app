import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { environment } from '../../../environments/environment';
import { LanguageStore } from '../../language';
import { Word } from '../word.model';
import { WordListPage } from './word-list';

const baseUrl = `${environment.apiUrl}/words`;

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
      .expectOne(`${baseUrl}?language=ja`)
      .flush([
        makeWord({ id: 1, word: '雨' }),
        makeWord({ id: 2, word: '成り行きに任せる', type: 'phrase', reading: null }),
      ]);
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
    const oldRequest = http.expectOne(`${baseUrl}?language=ja`);

    TestBed.inject(LanguageStore).set('en');
    TestBed.tick();

    expect(oldRequest.cancelled).toBe(true);
    http.expectOne(`${baseUrl}?language=en`).flush([]);
  });

  it('shows a message when there are no words', async () => {
    const fixture = render();
    http.expectOne(`${baseUrl}?language=ja`).flush([]);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('還沒有單字');
  });

  it('shows an error and retries', async () => {
    const fixture = render();
    http
      .expectOne(`${baseUrl}?language=ja`)
      .flush(null, { status: 500, statusText: 'Internal Server Error' });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('讀取失敗');

    fixture.nativeElement.querySelector('button').click();
    TestBed.tick();
    http.expectOne(`${baseUrl}?language=ja`).flush([makeWord({})]);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelectorAll('a[mat-list-item]').length).toBe(1);
  });
});
