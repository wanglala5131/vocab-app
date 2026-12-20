import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatToolbarModule } from '@angular/material/toolbar';
import {
  ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, map } from 'rxjs';

import { LanguageStore } from './language';
import { Language } from './words/word.model';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatToolbarModule],
  selector: 'app-root',
  host: { '(document:keydown.escape)': 'menuOpen.set(false)' },
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = '單字本';
  protected readonly language = inject(LanguageStore);
  /** 手機的側邊欄開著沒有 */
  protected readonly menuOpen = signal(false);
  private readonly router = inject(Router);

  protected readonly languageOptions: { value: Language; label: string }[] = [
    { value: 'ja', label: '日文' },
    { value: 'en', label: '英文' },
  ];

  /**
   * 目前的頁面是否鎖住語言（路由的 data.lockLanguage），鎖住的頁面不顯示語言切換。
   * App 不在 <router-outlet> 裡面，拿不到頁面的 ActivatedRoute，所以每次換頁完成（NavigationEnd）
   * 就從路由樹的根往下找到最裡面那一層，讀它的 data
   */
  protected readonly languageLocked = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => deepestChild(this.router.routerState.snapshot.root).data['lockLanguage'] === true),
    ),
    { initialValue: false },
  );
}

function deepestChild(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  return route.firstChild ? deepestChild(route.firstChild) : route;
}
