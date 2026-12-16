import { Provider } from '@angular/core';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';

/**
 * 輸入框只要細框線、沒有提示時下面不留空白。
 * 放在有輸入框的頁面元件的 providers，不放 app.config：
 * 放 app.config 的話，第一次載入就會把整個輸入框元件和表單模組一起載進來
 */
export const formFieldDefaults: Provider = {
  provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
  useValue: { appearance: 'outline', subscriptSizing: 'dynamic' },
};
