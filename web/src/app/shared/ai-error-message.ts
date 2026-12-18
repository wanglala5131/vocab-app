import { HttpErrorResponse } from '@angular/common/http';

/** 呼叫 AI 的 API 失敗時要顯示的訊息。action 是失敗的動作，例如「補字」「批改」 */
export function aiErrorMessage(error: unknown, action: string): string {
  const status = error instanceof HttpErrorResponse ? error.status : undefined;
  switch (status) {
    case 0:
      return '連不到伺服器，請確認後端有開。';
    case 429:
      return 'AI 額度用完了，請稍後再試。';
    case 502:
      return 'AI 的回答格式不對，請再試一次。';
    case 503:
      return 'AI 現在太忙或沒有回應，請再試一次。';
    default:
      return `${action}失敗，請稍後再試。`;
  }
}
