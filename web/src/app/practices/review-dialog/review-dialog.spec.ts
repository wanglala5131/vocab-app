import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { environment } from '../../../environments/environment';
import { pending, reviewed } from '../practice-item/practice-item.spec';
import { Practice } from '../practice.model';
import { ReviewDialog } from './review-dialog';

const url = `${environment.apiUrl}/practices/7/review`;

describe('ReviewDialog', () => {
  let http: HttpTestingController;
  const close = vi.fn();

  function render(practice: Practice) {
    close.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { practice, language: 'ja' } },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ReviewDialog);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const type = (selector: string, value: string) => {
      const input = el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(selector);
      const target = input[input.length - 1];
      target.value = value;
      target.dispatchEvent(new Event('input'));
    };
    const button = (text: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent?.trim().endsWith(text))!;
    return { fixture, el, type, button, page: fixture.componentInstance };
  }

  afterEach(() => http.verify());

  it('pending: starts from the original sentence; no errors means correct', () => {
    const { el, button } = render(pending);
    expect(el.querySelector('textarea')?.value).toBe('昨日は雨を降りました。');
    button('儲存').click();

    const req = http.expectOne({ method: 'PUT', url });
    expect(req.request.body).toEqual({
      correctedSentence: '昨日は雨を降りました。',
      naturalSentence: undefined,
      naturalExplanation: undefined,
      errors: [],
    });
    req.flush(reviewed);
    expect(close).toHaveBeenCalledWith(reviewed);
  });

  it('adds an error; empty optional fields are not sent', () => {
    const { fixture, page, type, button } = render(pending);
    button('新增錯誤').click();
    fixture.detectChanges();
    type('input[formcontrolname=original]', 'を');
    type('input[formcontrolname=correction]', 'が');
    // mat-select 在測試裡不好操作，直接設值
    (page as unknown as { errors: { at(i: number): { patchValue(v: object): void } } }).errors
      .at(0)
      .patchValue({ errorType: 'particle' });
    button('儲存').click();

    expect(http.expectOne(url).request.body.errors).toEqual([
      { original: 'を', correction: 'が', explanation: undefined, errorType: 'particle' },
    ]);
  });

  it('missing type: nothing is sent', () => {
    const { fixture, type, button } = render(pending);
    button('新增錯誤').click();
    fixture.detectChanges();
    type('input[formcontrolname=original]', 'を');
    type('input[formcontrolname=correction]', 'が');
    button('儲存').click();
    http.expectNone(url);
  });

  it('reviewed: keeps the current review; types outside the list must be chosen again', () => {
    const { button } = render(reviewed);
    button('儲存').click();
    // 第 2 個錯誤是 other，在清單裡；可以直接送
    expect(http.expectOne(url).request.body).toMatchObject({
      correctedSentence: '昨日は雨が降りました。',
      naturalSentence: '昨日は雨だった。',
      naturalExplanation: '- 口語比較常用だった',
      errors: [
        { original: 'を', errorType: 'particle', explanation: '- 降る的主詞用が' },
        { original: '降りました', errorType: 'other', explanation: undefined },
      ],
    });
  });

  it('explanation without a natural sentence: nothing is sent', () => {
    const { fixture, el, type, button } = render(pending);
    type('textarea[formcontrolname=naturalExplanation]', '- why');
    button('儲存').click();
    fixture.detectChanges();
    http.expectNone(url);
    expect(el.textContent).toContain('要先填更自然的說法');
  });

  it('save fails: stays open and shows why', () => {
    const { fixture, el, button } = render(pending);
    button('儲存').click();
    http.expectOne(url).flush(null, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(el.textContent).toContain('儲存失敗');
    expect(close).not.toHaveBeenCalled();
  });
});
