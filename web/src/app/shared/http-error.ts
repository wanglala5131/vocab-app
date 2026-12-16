import { HttpErrorResponse } from '@angular/common/http';

/**
 * 從 resource 的 error() 取出 HTTP 狀態碼。
 * error() 的型別寫的是 Error，但 HTTP 失敗時實際拿到的是 HttpErrorResponse
 * （它不是 Error 的子類別，不過有 name 和 message，Angular 就原樣放進來），所以要用 instanceof 確認。
 * 0 代表根本沒連上（後端沒開、網路斷了、被 CORS 擋）。不是 HTTP 錯誤就回 undefined。
 */
export function httpStatusOf(error: Error | undefined): number | undefined {
  return error instanceof HttpErrorResponse ? error.status : undefined;
}
