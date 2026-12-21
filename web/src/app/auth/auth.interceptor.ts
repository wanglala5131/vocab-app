import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from './auth';

/**
 * 用到一半 session 過期時，API 會回 401：忘掉使用者、導到登入頁。
 * /auth/ 底下的 401（密碼錯、還沒登入）由 AuthService 和登入頁自己處理，不跳頁
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return next(request).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !request.url.startsWith(`${environment.apiUrl}/auth/`)
      ) {
        auth.forget();
        // 同時有好幾個請求失敗時只導一次
        if (!router.url.startsWith('/sign-in')) {
          void router.navigate(['/sign-in'], { queryParams: { returnUrl: router.url } });
        }
      }
      return throwError(() => error);
    }),
  );
};
