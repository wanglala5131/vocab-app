import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { WordsApi } from './words-api';

// 不真的打後端：HttpTestingController 攔下請求，檢查網址和參數，再假裝回應
describe('WordsApi', () => {
  let api: WordsApi;
  let http: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/words`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(WordsApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // 確認沒有多送、或忘了檢查的請求
    http.verify();
  });

  it('getWords without options: no query string', () => {
    api.getWords().subscribe();
    const req = http.expectOne(baseUrl);
    expect(req.request.method).toBe('GET');
    req.flush({ items: [], total: 0 });
  });

  it('getWords with options: sends language, page and pageSize', () => {
    api.getWords({ language: 'ja', page: 2, pageSize: 50 }).subscribe();
    http.expectOne(`${baseUrl}?language=ja&page=2&pageSize=50`).flush({ items: [], total: 0 });
  });

  it('searchWords text: sends page and pageSize', () => {
    api.searchWords({ q: 'rain', language: 'en', mode: 'text', page: 2, pageSize: 20 }).subscribe();
    http
      .expectOne(`${baseUrl}/search?q=rain&language=en&mode=text&page=2&pageSize=20`)
      .flush({ items: [], total: 0, missingEmbeddings: null });
  });

  it('searchWords meaning: no paging params (top 10 only)', () => {
    api
      .searchWords({ q: '下雨', language: 'ja', mode: 'meaning', page: 2, pageSize: 20 })
      .subscribe();
    http
      .expectOne(`${baseUrl}/search?q=${encodeURIComponent('下雨')}&language=ja&mode=meaning`)
      .flush({ items: [], total: 0, missingEmbeddings: 0 });
  });

  it('backfillEmbeddings: POST /meanings/embeddings/backfill', () => {
    api.backfillEmbeddings().subscribe();
    const req = http.expectOne(`${environment.apiUrl}/meanings/embeddings/backfill`);
    expect(req.request.method).toBe('POST');
    req.flush({ embedded: 3, remaining: 0 });
  });

  it('getRandomWords without count: leaves count to the backend', () => {
    api.getRandomWords('en').subscribe();
    http.expectOne(`${baseUrl}/random?language=en`).flush([]);
  });

  it('getRandomWords with count: sends both params', () => {
    api.getRandomWords('en', 3).subscribe();
    http.expectOne(`${baseUrl}/random?language=en&count=3`).flush([]);
  });

  it('getWord: GETs /words/:id', () => {
    api.getWord(3).subscribe();
    http.expectOne(`${baseUrl}/3`).flush({});
  });

  it('createWord: POSTs the body and returns the response', () => {
    let result: unknown;
    api.createWord({ word: '雨', language: 'ja' }).subscribe((word) => (result = word));

    const req = http.expectOne(baseUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ word: '雨', language: 'ja' });
    req.flush({ id: 1, word: '雨' });

    expect(result).toEqual({ id: 1, word: '雨' });
  });

  it('aiFill: POSTs to /words/ai-fill', () => {
    const body = { word: '雨', language: 'ja', type: 'word' } as const;
    api.aiFill(body).subscribe();

    const req = http.expectOne(`${baseUrl}/ai-fill`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush({});
  });

  it('aiFill with refetch: sends ?refetch=true', () => {
    api.aiFill({ word: '雨', language: 'ja', type: 'word' }, true).subscribe();
    http.expectOne(`${baseUrl}/ai-fill?refetch=true`).flush({});
  });
});
