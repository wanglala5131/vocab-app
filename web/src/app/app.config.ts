import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { MAT_ICON_DEFAULT_OPTIONS } from '@angular/material/icon';
import { provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';
import { authInterceptor } from './auth/auth.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // withComponentInputBinding：路由參數（例如 /words/:id 的 id）自動放進元件同名的 input()
    provideRouter(routes, withComponentInputBinding()),
    // 讓元件和 service 可以注入 HttpClient（底層用瀏覽器的 fetch 送請求）
    // authInterceptor：API 回 401（session 過期）時導到登入頁
    provideHttpClient(withInterceptors([authInterceptor])),
    // index.html 載入的是 Material Symbols 字型，<mat-icon> 預設找的是舊的 Material Icons
    { provide: MAT_ICON_DEFAULT_OPTIONS, useValue: { fontSet: 'material-symbols-outlined' } },
  ],
};
