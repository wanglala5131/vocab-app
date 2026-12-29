import { Routes } from '@angular/router';

import { authGuard } from './auth/auth.guard';

// loadComponent：頁面用到才下載（lazy loading）。每個頁面打包成自己的檔案，
// 第一次打開 app 只下載目前這一頁需要的程式。表單用到的 Material 元件很多，不放進第一次載入
export const routes: Routes = [
  // 不用登入的頁面
  {
    path: 'sign-in',
    loadComponent: () => import('./auth/sign-in/sign-in').then((m) => m.SignInPage),
    title: '登入',
    // 登入頁不顯示 toolbar 的選單、語言切換和登出
    data: { hideNav: true },
  },
  {
    path: 'sources',
    loadComponent: () => import('./about/sources').then((m) => m.SourcesPage),
    title: '資料來源',
  },
  // 其他頁面都要登入：guard 放在外層，底下每一頁換頁前都會先檢查
  {
    path: '',
    canActivateChild: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'words' },
      {
        path: 'words',
        loadComponent: () => import('./words/word-list/word-list').then((m) => m.WordListPage),
        title: '單字列表',
      },
      // 要放在 words/:id 前面：路由由上往下比對，放後面的話 new 會被當成 id
      {
        path: 'words/new',
        loadComponent: () => import('./words/word-form/word-form').then((m) => m.WordFormPage),
        title: '新增單字',
        // 填到一半切換語言，單字會被存成另一個語言，所以這一頁不顯示 toolbar 的語言切換
        data: { lockLanguage: true },
      },
      {
        path: 'words/:id',
        loadComponent: () =>
          import('./words/word-detail/word-detail').then((m) => m.WordDetailPage),
        title: '查看單字',
        // 看的是某一個字，切換語言不會換頁，所以這一頁也不顯示語言切換
        data: { lockLanguage: true },
      },
      {
        path: 'words/:id/edit',
        loadComponent: () => import('./words/word-form/word-form').then((m) => m.WordFormPage),
        title: '編輯單字',
        data: { lockLanguage: true },
      },
      {
        path: 'cards',
        loadComponent: () => import('./cards/flashcards').then((m) => m.FlashcardsPage),
        title: '單字卡',
      },
      {
        path: 'practice',
        loadComponent: () =>
          import('./practices/practice-page/practice-page').then((m) => m.PracticePage),
        title: '造句練習',
      },
      // 打錯的網址都回列表
      { path: '**', redirectTo: 'words' },
    ],
  },
];
