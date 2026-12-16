import { Routes } from '@angular/router';

import { WordDetailPage } from './words/word-detail/word-detail';
import { WordListPage } from './words/word-list/word-list';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'words' },
  { path: 'words', component: WordListPage, title: '單字列表' },
  { path: 'words/:id', component: WordDetailPage, title: '查看單字' },
  // 打錯的網址都回列表
  { path: '**', redirectTo: 'words' },
];
