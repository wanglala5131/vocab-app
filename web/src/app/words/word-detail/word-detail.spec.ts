import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { environment } from '../../../environments/environment';
import { WordDetail } from '../word.model';
import { pending } from '../../practices/practice-item/practice.mock';
import { WordDetailPage } from './word-detail';

const baseUrl = `${environment.apiUrl}/words`;

const detail: WordDetail = {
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
  isLearned: false,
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
      createdAt: '2026-12-16T00:00:00.000Z',
      examples: [
        {
          id: 100,
          sentence: '雨が降っている。',
          notes: null,
          createdAt: '2026-12-16T00:00:00.000Z',
        },
      ],
    },
  ],
  links: [
    {
      id: 5,
      title: 'Weblio：雨',
      url: 'https://www.weblio.jp/content/雨',
      createdAt: '2026-12-16T00:00:00.000Z',
    },
  ],
  kanjiumAccent: '1',
};

describe('WordDetailPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  // 實際執行時 id 由路由放進來；測試裡自己設 input
  function render(id: string) {
    const fixture = TestBed.createComponent(WordDetailPage);
    fixture.componentRef.setInput('id', id);
    // 不能用 whenStable()：它會等 HTTP 請求回來，但請求要等測試 flush 才會回來 → 卡住
    TestBed.tick();
    return fixture;
  }

  /** 單字回來後畫面更新，練習的元件建立起來、送出請求 */
  async function settle() {
    await Promise.resolve();
    TestBed.tick();
  }

  it('shows the word, its meanings, examples and links', async () => {
    const fixture = render('1');
    http.expectOne(`${baseUrl}/1`).flush(detail);
    await settle();
    // 單字頁才有「練習過的句子」，單字出來後才去抓
    http.expectOne(`${baseUrl}/1/practices`).flush([pending]);
    await fixture.whenStable();

    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('あめ');
    expect(text).toContain('[1]');
    expect(text).toContain('rain');
    expect(text).toContain('名詞');
    expect(text).toContain('雨が降っている。');
    expect(fixture.nativeElement.querySelector('mat-card.pinned')).not.toBeNull();
    const link = fixture.nativeElement.querySelector('a[target="_blank"]');
    expect(link.textContent).toContain('Weblio：雨');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(text).toContain('練習過的句子');
    expect(text).toContain('昨日は雨を降りました。');
    // 跟 Kanjium 一樣就不提示
    expect(text).not.toContain('Kanjium');
  });

  it.each([
    ['different from the saved accent', '0', '[0]'],
    ['no accent saved yet', null, null],
  ])('Kanjium accent %s: shown next to it', async (_name, pitchAccent, saved) => {
    const fixture = render('1');
    http.expectOne(`${baseUrl}/1`).flush({ ...detail, pitchAccent, kanjiumAccent: '2' });
    await settle();
    http.expectOne(`${baseUrl}/1/practices`).flush([]);
    await fixture.whenStable();

    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Kanjium：[2]');
    if (saved) {
      expect(text).toContain(saved);
    }
  });

  describe('learned and delete', () => {
    async function renderLoaded() {
      const fixture = render('1');
      http.expectOne(`${baseUrl}/1`).flush(detail);
      await settle();
      http.expectOne(`${baseUrl}/1/practices`).flush([]);
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      const button = (label: string) =>
        [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(label))!;
      return { fixture, el, button };
    }

    function confirmWith(result: boolean | undefined) {
      return vi
        .spyOn(TestBed.inject(MatDialog), 'open')
        .mockReturnValue({ afterClosed: () => of(result) } as ReturnType<MatDialog['open']>);
    }

    it('marks the word as learned without loading it again', async () => {
      const { fixture, button } = await renderLoaded();
      button('標記已學會').click();
      const req = http.expectOne({ method: 'PATCH', url: `${baseUrl}/1` });
      expect(req.request.body).toEqual({ isLearned: true });
      req.flush({ ...detail, isLearned: true });
      await fixture.whenStable();

      expect(button('取消已學會')).toBeDefined();
    });

    it('shows an error when marking fails', async () => {
      const { fixture, el, button } = await renderLoaded();
      button('標記已學會').click();
      http
        .expectOne({ method: 'PATCH', url: `${baseUrl}/1` })
        .flush(null, { status: 500, statusText: 'Error' });
      await fixture.whenStable();

      expect(el.textContent).toContain('更新失敗');
      expect(button('標記已學會').disabled).toBe(false);
    });

    it('deletes after confirming, then goes back to the list', async () => {
      const { button } = await renderLoaded();
      const open = confirmWith(true);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      button('刪除').click();
      expect(open.mock.calls[0][1]?.data).toMatchObject({
        message: expect.stringContaining('雨'),
      });
      http.expectOne({ method: 'DELETE', url: `${baseUrl}/1` }).flush(null);

      expect(navigate).toHaveBeenCalledWith('/words', { replaceUrl: true });
    });

    it('sends nothing when the confirm is cancelled', async () => {
      const { button } = await renderLoaded();
      confirmWith(undefined);
      button('刪除').click();
      http.expectNone({ method: 'DELETE', url: `${baseUrl}/1` });
    });

    it('stays on the page and shows an error when deleting fails', async () => {
      const { fixture, el, button } = await renderLoaded();
      confirmWith(true);
      button('刪除').click();
      http
        .expectOne({ method: 'DELETE', url: `${baseUrl}/1` })
        .flush(null, { status: 500, statusText: 'Error' });
      await fixture.whenStable();

      expect(el.textContent).toContain('刪除失敗');
    });
  });

  it('shows "not found" for 404, without a retry button', async () => {
    const fixture = render('999');
    http.expectOne(`${baseUrl}/999`).flush(null, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('找不到這個單字');
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });

  it('loads again when the id changes', async () => {
    const fixture = render('1');
    http.expectOne(`${baseUrl}/1`).flush(detail);
    await settle();
    http.expectOne(`${baseUrl}/1/practices`).flush([]);

    fixture.componentRef.setInput('id', '2');
    TestBed.tick();
    http.expectOne(`${baseUrl}/2`).flush({ ...detail, id: 2, word: '飴' });
    await settle();
    http.expectOne(`${baseUrl}/2/practices`).flush([]);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('飴');
  });
});
