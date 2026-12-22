import { HttpErrorResponse } from '@angular/common/http';

import { aiErrorMessage } from './ai-error-message';

const tooMany = (message?: string) =>
  new HttpErrorResponse({ status: 429, error: message ? { message } : null });

describe('aiErrorMessage', () => {
  it('tells apart the three kinds of 429', () => {
    expect(aiErrorMessage(tooMany('This demo user has used up its AI tries'), '補字')).toBe(
      '這個試用帳號的 AI 次數用完了。',
    );
    expect(
      aiErrorMessage(
        tooMany('All demo users together have used up the AI tries for the last 24 hours'),
        '補字',
      ),
    ).toBe('所有試用者 24 小時內的 AI 次數加起來已經用完了，請晚點再試。');
    expect(aiErrorMessage(tooMany('AI quota exceeded'), '補字')).toBe(
      'AI 額度用完了，請稍後再試。',
    );
    expect(aiErrorMessage(tooMany(), '補字')).toBe('AI 額度用完了，請稍後再試。');
  });

  it('uses the action for unknown errors', () => {
    expect(aiErrorMessage(new HttpErrorResponse({ status: 500 }), '批改')).toBe(
      '批改失敗，請稍後再試。',
    );
  });
});
