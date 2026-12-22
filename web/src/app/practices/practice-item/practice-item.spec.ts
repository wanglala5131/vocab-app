import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';

import { AuthService } from '../../auth/auth';
import { environment } from '../../../environments/environment';
import { Practice } from '../practice.model';
import { PracticeItem } from './practice-item';

const baseUrl = `${environment.apiUrl}/practices`;

export const pending: Practice = {
  id: 7,
  sentence: '昨日は雨を降りました。',
  status: 'pending',
  reviewedBy: null,
  correctedSentence: null,
  naturalSentence: null,
  naturalExplanation: null,
  createdAt: '2026-12-18T03:00:00.000Z',
  reviewedAt: null,
  meaning: null,
  errors: [],
};

export const reviewed: Practice = {
  ...pending,
  status: 'reviewed',
  reviewedBy: 'ai',
  correctedSentence: '昨日は雨が降りました。',
  naturalSentence: '昨日は雨だった。',
  naturalExplanation: '- 口語比較常用だった',
  reviewedAt: '2026-12-18T03:01:00.000Z',
  errors: [
    {
      id: 1,
      original: 'を',
      correction: 'が',
      explanation: '- 降る的主詞用が',
      errorType: 'particle',
      aiErrorType: null,
    },
    {
      id: 2,
      original: '降りました',
      correction: '降りました',
      explanation: null,
      errorType: 'other',
      aiErrorType: 'grammar',
    },
  ],
};

describe('PracticeItem', () => {
  let http: HttpTestingController;
  const open = vi.fn();

  function render(practice: Practice) {
    open.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatDialog, useValue: { open } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PracticeItem);
    fixture.componentRef.setInput('practice', practice);
    fixture.componentRef.setInput('language', 'ja');
    const changed = vi.fn();
    const deleted = vi.fn();
    fixture.componentInstance.changed.subscribe(changed);
    fixture.componentInstance.deleted.subscribe(deleted);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const button = (text: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
    return { fixture, el, button, changed, deleted };
  }

  afterEach(() => http.verify());

  it('pending: shows the sentence and the review buttons', () => {
    const { el, button } = render(pending);
    expect(el.textContent).toContain('等待批改');
    expect(el.querySelector('.sentence')?.textContent).toContain('昨日は雨を降りました。');
    expect(button('AI 批改')).toBeTruthy();
    expect(button('自己填批改')).toBeTruthy();
  });

  it('reviewed: marks wrong and corrected parts; errors are folded with Chinese type names', () => {
    const { el } = render(reviewed);
    expect([...el.querySelectorAll('.sentence .wrong')].map((s) => s.textContent)).toEqual([
      'を',
      '降りました',
    ]);
    expect(el.textContent).toContain('昨日は雨だった。');
    const natural = el.querySelector<HTMLDetailsElement>('.natural-explanation')!;
    expect(natural.open).toBe(false);
    expect(natural.textContent).toContain('口語比較常用だった');
    const details = el.querySelector<HTMLDetailsElement>('details:not(.natural-explanation)')!;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')?.textContent).toContain('2 個錯誤：助詞、其他');
    expect(details.textContent).toContain('AI：grammar');
  });

  it('correct sentence: says so', () => {
    const { el } = render({ ...reviewed, errors: [] });
    expect(el.textContent).toContain('完全正確');
    expect(el.querySelector('details:not(.natural-explanation)')).toBeNull();
  });

  it('AI review: shows progress, then emits the reviewed practice', () => {
    const { fixture, el, button, changed } = render(pending);
    button('AI 批改').click();
    fixture.detectChanges();
    expect(el.textContent).toContain('AI 批改中');

    http.expectOne({ method: 'POST', url: `${baseUrl}/7/ai-review` }).flush(reviewed);
    expect(changed).toHaveBeenCalledWith(reviewed);
  });

  it('AI review fails: shows why, practice unchanged', () => {
    const { fixture, el, button, changed } = render(pending);
    button('AI 批改').click();
    http
      .expectOne(`${baseUrl}/7/ai-review`)
      .flush(null, { status: 429, statusText: 'Too Many Requests' });
    fixture.detectChanges();
    expect(el.textContent).toContain('AI 額度用完了');
    expect(changed).not.toHaveBeenCalled();
  });

  it('AI review: sentence edited elsewhere meanwhile (409) asks to reload', () => {
    const { fixture, el, button, changed } = render(pending);
    button('AI 批改').click();
    http.expectOne(`${baseUrl}/7/ai-review`).flush(null, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(el.textContent).toContain('批改時句子被改過了');
    expect(changed).not.toHaveBeenCalled();
  });

  describe('edit', () => {
    async function startEdit(practice: Practice, text: string) {
      const rendered = render(practice);
      rendered.button('修改').click();
      rendered.fixture.detectChanges();
      await rendered.fixture.whenStable();
      const textarea = rendered.el.querySelector('textarea')!;
      textarea.value = text;
      textarea.dispatchEvent(new Event('input'));
      rendered.fixture.detectChanges();
      return rendered;
    }

    it('saves the new sentence and emits the updated practice', async () => {
      const { button, changed } = await startEdit(pending, ' 昨日は雨が降りました。 ');
      button('儲存').click();

      const req = http.expectOne({ method: 'PATCH', url: `${baseUrl}/7` });
      expect(req.request.body).toEqual({ sentence: '昨日は雨が降りました。' });
      const updated = { ...pending, sentence: '昨日は雨が降りました。' };
      req.flush(updated);
      expect(changed).toHaveBeenCalledWith(updated);
    });

    it('reviewed: warns that the review will be cleared', async () => {
      const { el } = await startEdit(reviewed, 'x');
      expect(el.textContent).toContain('批改會清掉');
    });

    it('same sentence: nothing is sent', async () => {
      const { fixture, el, button, changed } = await startEdit(reviewed, reviewed.sentence);
      button('儲存').click();
      fixture.detectChanges();
      expect(changed).not.toHaveBeenCalled();
      expect(el.querySelector('textarea')).toBeNull();
    });

    it('cancel: back to the sentence, nothing is sent', async () => {
      const { fixture, el, button } = await startEdit(pending, 'x');
      button('取消').click();
      fixture.detectChanges();
      expect(el.querySelector('textarea')).toBeNull();
      expect(el.querySelector('.sentence')?.textContent).toContain('昨日は雨を降りました。');
    });

    it('not offered while AI is reviewing', () => {
      const { fixture, button } = render(pending);
      button('AI 批改').click();
      fixture.detectChanges();
      expect(button('修改')).toBeUndefined();
      http.expectOne(`${baseUrl}/7/ai-review`).flush(reviewed);
    });
  });

  it('delete: asks first, then deletes', () => {
    const { button, deleted } = render(pending);
    open.mockReturnValue({ afterClosed: () => of(true) });
    button('刪除').click();
    http.expectOne({ method: 'DELETE', url: `${baseUrl}/7` }).flush(null);
    expect(deleted).toHaveBeenCalledWith(7);
  });

  it('delete cancelled: nothing is sent', () => {
    const { button, deleted } = render(pending);
    open.mockReturnValue({ afterClosed: () => of(undefined) });
    button('刪除').click();
    expect(deleted).not.toHaveBeenCalled();
  });

  describe('demo user', () => {
    const meUrl = `${environment.apiUrl}/auth/me`;
    const demo = (gradeUsed: number) => ({
      id: 42,
      email: 'demo-x@demo.invalid',
      demoExpiresAt: '2026-12-22T08:00:00.000Z',
      aiUsage: { fill: { used: 0, limit: 5 }, grade: { used: gradeUsed, limit: 5 } },
    });

    async function signInAsDemo(gradeUsed: number): Promise<void> {
      const result = TestBed.inject(AuthService).ensureUser();
      http.expectOne(meUrl).flush(demo(gradeUsed));
      await result;
    }

    it('shows how many AI reviews are left', async () => {
      const { fixture, el } = render(pending);
      await signInAsDemo(3);
      fixture.detectChanges();
      const aiButton = () =>
        [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('AI 批改'))!;
      expect(aiButton().textContent).toContain('（剩 2 次）');
      expect(aiButton().disabled).toBe(false);
    });

    it('asks /auth/me again after an AI review, and the count goes down', async () => {
      const { fixture, el } = render(pending);
      await signInAsDemo(3);
      fixture.detectChanges();
      [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('AI 批改'))!.click();

      http.expectOne(`${baseUrl}/7/ai-review`).flush(reviewed);
      http.expectOne(meUrl).flush(demo(4));
      await fixture.whenStable();
      expect(TestBed.inject(AuthService).aiRemaining()).toEqual({ fill: 5, grade: 1 });
    });

    it('disables AI review when none are left', async () => {
      const { fixture, el } = render(pending);
      await signInAsDemo(5);
      fixture.detectChanges();
      const aiButton = [...el.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('AI 批改'),
      )!;
      expect(aiButton.textContent).toContain('（剩 0 次）');
      expect(aiButton.disabled).toBe(true);
    });
  });
});
