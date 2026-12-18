import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { environment } from '../../../environments/environment';
import { AiFillResponse } from '../word.model';
import { AiFillDialog, AiFillDialogData } from './ai-fill-dialog';

const url = `${environment.apiUrl}/words/ai-fill`;

const response: AiFillResponse = {
  word: '雨',
  language: 'ja',
  type: 'word',
  phonetic: '/x/',
  reading: 'あめ',
  conjugation: null,
  notes: 'AI の筆記',
  meanings: [
    {
      partOfSpeech: 'noun',
      definition: '空から降る水',
      synonyms: null,
      antonyms: null,
      examples: [{ sentence: '雨が降る。' }],
    },
    {
      partOfSpeech: 'adjective',
      definition: '雨の降る天気',
      synonyms: null,
      antonyms: '晴れ',
      examples: [{ sentence: '明日は雨だ。' }],
    },
  ],
};

describe('AiFillDialog', () => {
  let http: HttpTestingController;
  const close = vi.fn();

  function render(current: Partial<AiFillDialogData['current']> = {}) {
    close.mockReset();
    const data: AiFillDialogData = {
      word: '雨',
      language: 'ja',
      type: 'word',
      current: {
        phonetic: '',
        reading: '',
        conjugation: '',
        notes: '',
        definitions: [],
        ...current,
      },
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AiFillDialog);
    TestBed.tick();
    return { fixture, page: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => http.verify());

  it('empty form: everything is chosen; unused and invalid values are dropped', async () => {
    const { fixture, page, el } = render();
    expect(el.textContent).toContain('補字中');
    const req = http.expectOne(url);
    expect(req.request.body).toEqual({ word: '雨', language: 'ja', type: 'word' });
    req.flush(response);
    await fixture.whenStable();

    page['apply']();
    // 日文不用音標；adjective 不在日文的詞性清單
    expect(close).toHaveBeenCalledWith({
      fields: { reading: 'あめ', notes: 'AI の筆記' },
      meanings: [response.meanings[0], { ...response.meanings[1], partOfSpeech: null }],
    });
  });

  it('filled fields and known meanings: not chosen until you tick them', async () => {
    const { fixture, page, el } = render({ notes: '我的筆記', definitions: ['空から降る水'] });
    http.expectOne(url).flush(response);
    await fixture.whenStable();

    expect(el.textContent).toContain('目前：我的筆記');
    expect(el.textContent).toContain('表單裡已經有這個意思');
    expect([...page['selectedFields']()]).toEqual(['reading']);
    expect([...page['selectedMeanings']()]).toEqual([1]);

    // 順序：讀音、筆記、意思 1、意思 2
    const labels = el.querySelectorAll<HTMLLabelElement>('.item > label');
    labels[1].click();
    labels[3].click();
    page['apply']();
    expect(close).toHaveBeenCalledWith({
      fields: { reading: 'あめ', notes: 'AI の筆記' },
      meanings: [],
    });
  });

  it.each([
    [429, '額度用完'],
    [502, '格式不對'],
    [503, '太忙'],
    [500, '補字失敗'],
  ])('%i: shows the reason and can try again', async (status, message) => {
    const { fixture, el } = render();
    http.expectOne(url).flush({}, { status, statusText: 'x' });
    await fixture.whenStable();
    expect(el.textContent).toContain(message);

    const retry = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('再試'));
    retry?.click();
    TestBed.tick();
    http.expectOne(url).flush(response);
    await fixture.whenStable();
    expect(el.textContent).toContain('空から降る水');
  });

  it('refetch: asks again without the cache and re-chooses from the new answer', async () => {
    const { fixture, page, el } = render();
    http.expectOne(url).flush(response);
    await fixture.whenStable();
    page['toggleField']('reading');

    const refetch = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('重新產生'),
    );
    refetch?.click();
    TestBed.tick();
    http.expectOne(`${url}?refetch=true`).flush({ ...response, reading: 'あめー' });
    await fixture.whenStable();

    expect(el.textContent).toContain('あめー');
    expect([...page['selectedFields']()]).toEqual(['reading', 'notes']);
  });

  it('closing while waiting cancels the request', () => {
    const { fixture } = render();
    const req = http.expectOne(url);
    fixture.destroy();
    expect(req.cancelled).toBe(true);
  });
});
