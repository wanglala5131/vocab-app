import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';

import { AuthService } from './auth';

/** 要登入才能看的頁面。沒有登入就導到登入頁，登入後回到原本要去的網址（returnUrl） */
export const authGuard: CanActivateChildFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  try {
    if (await auth.ensureUser()) {
      return true;
    }
  } catch {
    // 連不上後端：先讓頁面打開，頁面自己會顯示連不上的錯誤
    return true;
  }
  return router.createUrlTree(['/sign-in'], { queryParams: { returnUrl: state.url } });
};
