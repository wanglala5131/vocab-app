import { HttpErrorResponse } from '@angular/common/http';

/** 呼叫 AI 的 API 失敗時要顯示的訊息。action 是失敗的動作，例如「補字」「批改」 */
export function aiErrorMessage(error: unknown, action: string): string {
  const status = error instanceof HttpErrorResponse ? error.status : undefined;
  switch (status) {
    case 0:
      return '連不到伺服器，請確認後端有開。';
    case 429:
      return tooManyMessage(error as HttpErrorResponse);
    case 502:
      return 'AI 的回答格式不對，請再試一次。';
    case 503:
      return 'AI 現在太忙或沒有回應，請再試一次。';
    default:
      return `${action}失敗，請稍後再試。`;
  }
}

/**
 * 429 有三種：試用帳號自己的次數用完、所有試用者加起來的次數用完、Gemini 的額度用完。
 * 前兩種用後端的訊息分辨（見 api/src/demo/demo.service.ts 的 checkAiQuota）
 */
function tooManyMessage(error: HttpErrorResponse): string {
  const message: unknown = (error.error as { message?: unknown } | null)?.message;
  if (typeof message === 'string' && message.startsWith('All demo users')) {
    return '所有試用者 24 小時內的 AI 次數加起來已經用完了，請晚點再試。';
  }
  if (typeof message === 'string' && message.startsWith('This demo user')) {
    return '這個試用帳號的 AI 次數用完了。';
  }
  return 'AI 額度用完了，請稍後再試。';
}
