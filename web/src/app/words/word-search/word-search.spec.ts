import { TestBed } from '@angular/core/testing';

import { EMPTY_QUERY, SEARCH_DEBOUNCE_MS, WordSearch } from './word-search';

describe('WordSearch', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function render() {
    const fixture = TestBed.createComponent(WordSearch);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const input = () => el.querySelector('input')!;
    const type = (value: string) => {
      input().value = value;
      input().dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const pressEnter = () => {
      input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();
    };
    const chooseMode = (label: string) => {
      [...el.querySelectorAll<HTMLButtonElement>('.mat-button-toggle-button')]
        .find((button) => button.textContent?.includes(label))!
        .click();
      fixture.detectChanges();
    };
    const query = () => fixture.componentInstance.query();
    return { fixture, el, input, type, pressEnter, chooseMode, query };
  }

  it('text mode: searches after typing stops, trims but keeps what is typed', () => {
    const { input, type, query } = render();
    type('rain ');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1);
    expect(query()).toEqual(EMPTY_QUERY);

    vi.advanceTimersByTime(1);
    expect(query()).toEqual({ q: 'rain', mode: 'text' });
    expect(input().value).toBe('rain ');
  });

  it('text mode: only the last of quick typing is searched', () => {
    const { type, query } = render();
    type('r');
    vi.advanceTimersByTime(100);
    type('ra');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    expect(query()).toEqual({ q: 'ra', mode: 'text' });
  });

  it('meaning mode: waits for Enter, does not search on typing', () => {
    const { type, pressEnter, chooseMode, query } = render();
    chooseMode('意思');
    type('下雨');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS * 2);
    expect(query()).toEqual(EMPTY_QUERY);

    pressEnter();
    expect(query()).toEqual({ q: '下雨', mode: 'meaning' });
  });

  it('switching mode with text in the box searches again right away', () => {
    const { type, pressEnter, chooseMode, query } = render();
    type('rain');
    pressEnter();
    chooseMode('意思');
    expect(query()).toEqual({ q: 'rain', mode: 'meaning' });
  });

  it('switching mode with an empty box does not change the query', () => {
    const { chooseMode, query } = render();
    chooseMode('意思');
    expect(query()).toBe(EMPTY_QUERY);
  });

  it('clear button and emptying the box go back to the list at once', () => {
    const { el, fixture, type, pressEnter, chooseMode, query } = render();
    type('rain');
    pressEnter();
    el.querySelector<HTMLButtonElement>('button[aria-label="清除搜尋"]')!.click();
    fixture.detectChanges();
    expect(query().q).toBe('');

    chooseMode('意思');
    type('rain');
    pressEnter();
    type('');
    expect(query().q).toBe('');
  });
});
