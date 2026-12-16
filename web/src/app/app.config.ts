import { provideHttpClient } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MAT_ICON_DEFAULT_OPTIONS } from '@angular/material/icon';
import { provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // withComponentInputBinding：路由參數（例如 /words/:id 的 id）自動放進元件同名的 input()
    provideRouter(routes, withComponentInputBinding()),
    // 讓元件和 service 可以注入 HttpClient（底層用瀏覽器的 fetch 送請求）
    provideHttpClient(),
    // index.html 載入的是 Material Symbols 字型，<mat-icon> 預設找的是舊的 Material Icons
    { provide: MAT_ICON_DEFAULT_OPTIONS, useValue: { fontSet: 'material-symbols-outlined' } },
    // 輸入框只要細框線，不要預設的底色（日式簡約）。dynamic：沒有提示或錯誤時，下面不留空白
    {
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: { appearance: 'outline', subscriptSizing: 'dynamic' },
    },
  ],
};
