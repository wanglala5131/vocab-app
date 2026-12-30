import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';

import { environment } from '../../environments/environment';
import { LanguageStore } from '../language';
import { Speech } from '../shared/speech';
import { RandomWord } from '../words/word.model';
import { FlashcardsPage } from './flashcards';

const randomUrl = `${environment.apiUrl}/words/random`;

function makeCard(id: number, word: string): RandomWord {
  return {
    id,
    word,
    language: 'ja',
    type: 'word',
    phonetic: null,
    reading: 'あめ',
    pitchAccent: '1',
    jlptLevel: null,
    conjugation: null,
    notes: null,
    createdAt: '2026-12-16T00:00:00.000Z',
    userId: 1,
    isLearned: false,
    meanings: [
      {
        id: id * 10,
        partOfSpeech: 'noun',
        definition: `meaning of ${word}`,
        translation: null,
        synonyms: null,
        antonyms: null,
        collocations: null,
        isPinned: true,
        createdAt: '2026-12-16T00:00:00.000Z',
        examples: [
          {
            id: id * 100,
            sentence: `${word}の例文`,
            notes: null,
            createdAt: '2026-12-16T00:00:00.000Z',
          },
        ],
      },
    ],
  };
}

describe('FlashcardsPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function startWith(cards: RandomWord[]) {
    const fixture = TestBed.createComponent(FlashcardsPage);
    await fixture.whenStable();
    fixture.nativeElement.querySelector('form button[type="submit"]').click();
    http.expectOne(`${randomUrl}?language=ja&count=5&mode=read`).flush(cards);
    await fixture.whenStable();
    return fixture;
  }

  const text = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement.textContent ?? '';

  it('starts with 5 cards by default and shows the first word', async () => {
    const fixture = await startWith([makeCard(1, '雨'), makeCard(2, '雪')]);
    expect(text(fixture)).toContain('1 / 2');
    expect(fixture.nativeElement.querySelector('.front').textContent).toContain('雨');
  });

  it('click flips the card; the back has pronunciation, meaning and the pinned example', async () => {
    const fixture = await startWith([makeCard(1, '雨')]);
    const card: HTMLButtonElement = fixture.nativeElement.querySelector('button.card');
    expect(card.classList).not.toContain('flipped');

    card.click();
    await fixture.whenStable();
    expect(card.classList).toContain('flipped');
    const back = fixture.nativeElement.querySelector('.back').textContent;
    expect(back).toContain('あめ');
    expect(back).toContain('名詞');
    expect(back).toContain('meaning of 雨');
    expect(back).toContain('雨の例文');
  });

  it('next / previous move between cards and turn the card back to the front', async () => {
    const fixture = await startWith([makeCard(1, '雨'), makeCard(2, '雪')]);
    fixture.nativeElement.querySelector('button.card').click();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(text(fixture)).toContain('2 / 2');
    expect(fixture.nativeElement.querySelector('button.card').classList).not.toContain('flipped');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await fixture.whenStable();
    expect(text(fixture)).toContain('1 / 2');
  });

  it('after the last card shows "done", and can draw again', async () => {
    const fixture = await startWith([makeCard(1, '雨')]);
    const buttons = () =>
      [...fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[];
    buttons()
      .find((button) => button.textContent?.includes('完成'))!
      .click();
    await fixture.whenStable();
    expect(text(fixture)).toContain('1 張都看完了');

    buttons()
      .find((button) => button.textContent?.includes('再抽一次'))!
      .click();
    http.expectOne(`${randomUrl}?language=ja&count=5&mode=read`).flush([makeCard(2, '雪')]);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.front').textContent).toContain('雪');
  });

  it('no words: stays on setup with a link to add words', async () => {
    const fixture = await startWith([]);
    expect(text(fixture)).toContain('這個語言沒有可以抽的單字');
    expect(fixture.nativeElement.querySelector('a[href="/words/new"]')).not.toBeNull();
  });

  describe('type checkboxes', () => {
    async function toggle(
      fixture: { nativeElement: HTMLElement; whenStable(): Promise<unknown> },
      label: string,
    ) {
      const checkbox = Array.from(fixture.nativeElement.querySelectorAll('mat-checkbox')).find(
        (element) => element.textContent?.trim() === label,
      );
      checkbox!.querySelector('input')!.click();
      await fixture.whenStable();
    }

    const submit = (fixture: { nativeElement: HTMLElement }) =>
      fixture.nativeElement.querySelector('form button[type="submit"]') as HTMLButtonElement;

    it('all checked by default: the request has no type', async () => {
      const fixture = TestBed.createComponent(FlashcardsPage);
      await fixture.whenStable();
      const checkboxes = fixture.nativeElement.querySelectorAll('mat-checkbox input');
      expect(Array.from(checkboxes).every((input) => (input as HTMLInputElement).checked)).toBe(
        true,
      );
      submit(fixture).click();
      http.expectOne(`${randomUrl}?language=ja&count=5&mode=read`).flush([]);
    });

    it('some checked: sends each checked type as its own type= (repeated key)', async () => {
      const fixture = TestBed.createComponent(FlashcardsPage);
      await fixture.whenStable();
      await toggle(fixture, '單字');
      submit(fixture).click();
      http
        .expectOne(`${randomUrl}?language=ja&count=5&mode=read&type=phrase&type=grammar`)
        .flush([makeCard(1, '〜ている')]);
      await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('.front').textContent).toContain('〜ている');
    });

    it('none checked: cannot start and says to pick at least one', async () => {
      const fixture = TestBed.createComponent(FlashcardsPage);
      await fixture.whenStable();
      await toggle(fixture, '單字');
      await toggle(fixture, '片語');
      await toggle(fixture, '文法');
      expect(submit(fixture).disabled).toBe(true);
      expect(text(fixture)).toContain('至少選一種');
      // http.verify() 在 afterEach 確認沒有送出請求
    });

    it('no words of the checked types: says so (not "this language has no words")', async () => {
      const fixture = TestBed.createComponent(FlashcardsPage);
      await fixture.whenStable();
      await toggle(fixture, '單字');
      await toggle(fixture, '片語');
      submit(fixture).click();
      http.expectOne(`${randomUrl}?language=ja&count=5&mode=read&type=grammar`).flush([]);
      await fixture.whenStable();
      expect(text(fixture)).toContain('選的類型沒有可以抽的單字');
      expect(text(fixture)).not.toContain('這個語言沒有可以抽的單字');
    });
  });

  it('switching language goes back to setup', async () => {
    const fixture = await startWith([makeCard(1, '雨')]);
    TestBed.inject(LanguageStore).set('en');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('button.card')).toBeNull();
    expect(text(fixture)).toContain('英文單字卡');
  });

  it('"查看單字" opens the word in a modal; arrow keys do not change cards while it is open', async () => {
    const fixture = await startWith([makeCard(1, '雨'), makeCard(2, '雪')]);
    fixture.nativeElement.querySelector('button.card').click();
    await fixture.whenStable();

    const button = [...fixture.nativeElement.querySelectorAll('button')].find(
      (b: HTMLButtonElement) => b.textContent?.includes('查看單字'),
    ) as HTMLButtonElement;
    button.click();
    TestBed.tick();
    // modal 裡的內容元件去抓這個字的完整資料
    http.expectOne(`${environment.apiUrl}/words/1`).flush({ ...makeCard(1, '雨'), links: [] });
    await fixture.whenStable();
    expect(document.querySelector('mat-dialog-container')?.textContent).toContain('meaning of 雨');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('1 / 2');

    TestBed.inject(MatDialog).closeAll();
  });

  describe('rating', () => {
    const click = async (fixture: Awaited<ReturnType<typeof startWith>>, label: string) => {
      const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
        (b) => b.textContent?.includes(label),
      )!;
      button.click();
      await fixture.whenStable();
    };
    const flip = async (fixture: Awaited<ReturnType<typeof startWith>>) => {
      fixture.nativeElement.querySelector('button.card').click();
      await fixture.whenStable();
    };
    const reviewed = (id: number, rating: string, intervalDays = 1) => ({
      id,
      mode: 'read',
      rating,
      intervalDays,
      reviewedAt: '2026-12-30T00:00:00.000Z',
    });
    const createUrl = (wordId: number) => `${environment.apiUrl}/words/${wordId}/card-reviews`;

    it('buttons only show on the back; rating saves, then moves on', async () => {
      const fixture = await startWith([makeCard(1, '雨'), makeCard(2, '雪')]);
      expect(fixture.nativeElement.querySelector('.ratings')).toBeNull();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));

      await flip(fixture);
      await click(fixture, '模糊');
      expect(text(fixture)).toContain('1 / 2');
      const request = http.expectOne(createUrl(1));
      expect(request.request.body).toEqual({ mode: 'read', rating: 'fuzzy' });
      request.flush(reviewed(7, 'fuzzy'));
      await fixture.whenStable();
      expect(text(fixture)).toContain('2 / 2');
    });

    it('unknown: shows once more at the end of the round', async () => {
      const fixture = await startWith([makeCard(1, '雨')]);
      await flip(fixture);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
      http.expectOne(createUrl(1)).flush(reviewed(7, 'unknown'));
      await fixture.whenStable();
      expect(text(fixture)).toContain('2 / 2・再看一次');

      await flip(fixture);
      await click(fixture, '不認得');
      http.expectOne(createUrl(1)).flush(reviewed(8, 'unknown'));
      await fixture.whenStable();
      expect(text(fixture)).toContain('1 張都看完了');
      expect(text(fixture)).toContain('不認得 1');
    });

    it('going back: changes the same review and removes the extra card', async () => {
      const fixture = await startWith([makeCard(1, '雨'), makeCard(2, '雪')]);
      await flip(fixture);
      await click(fixture, '不認得');
      http.expectOne(createUrl(1)).flush(reviewed(7, 'unknown'));
      await fixture.whenStable();
      expect(text(fixture)).toContain('2 / 3');

      await click(fixture, '上一張');
      await flip(fixture);
      expect(text(fixture)).toContain('1 天後再出現');
      await click(fixture, ' 認得');
      const request = http.expectOne(`${environment.apiUrl}/card-reviews/7`);
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({ rating: 'known' });
      request.flush(reviewed(7, 'known', 2));
      await fixture.whenStable();
      expect(text(fixture)).toContain('2 / 2');
    });

    it('saving fails: stays on the card and can try again', async () => {
      const fixture = await startWith([makeCard(1, '雨')]);
      await flip(fixture);
      await click(fixture, '模糊');
      http.expectOne(createUrl(1)).flush(null, { status: 500, statusText: 'error' });
      await fixture.whenStable();
      expect(text(fixture)).toContain('熟悉度沒有存成功');

      await click(fixture, '模糊');
      http.expectOne(createUrl(1)).flush(reviewed(7, 'fuzzy'));
      await fixture.whenStable();
      expect(text(fixture)).toContain('1 張都看完了');
    });
  });

  it('listen mode: speaks each card and does not show the word before flipping', async () => {
    // 測試環境沒有語音，當成有
    const speech = Object.assign(TestBed.inject(Speech), { supported: true });
    const speak = vi.spyOn(speech, 'speak').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(FlashcardsPage);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    el.querySelectorAll<HTMLButtonElement>('.mat-button-toggle-button')[1].click();
    el.querySelector<HTMLButtonElement>('form button[type="submit"]')!.click();
    http
      .expectOne(`${randomUrl}?language=ja&count=5&mode=listen`)
      .flush([makeCard(1, '雨'), makeCard(2, '雪')]);
    await fixture.whenStable();

    expect(speak).toHaveBeenLastCalledWith('雨', 'ja');
    expect(el.querySelector('.front')!.textContent).not.toContain('雨');
    expect(el.querySelector('app-speak-button button')!.getAttribute('aria-label')).toBe(
      '再聽一次',
    );

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(speak).toHaveBeenLastCalledWith('雪', 'ja');
  });
});
