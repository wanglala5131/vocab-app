import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatToolbarModule } from '@angular/material/toolbar';
import {
  ActivatedRouteSnapshot,
  Data,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, map } from 'rxjs';

import { AuthService } from './auth/auth';
import { LanguageStore } from './language';
import { Language } from './words/word.model';

@Component({
  imports: [DatePipe, RouterOutlet, RouterLink, RouterLinkActive, MatToolbarModule],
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

  protected readonly auth = inject(AuthService);
  /**
   * 第一個頁面還沒出來：等 guard 問後端是誰登入、等頁面的程式下載。
   * 後端的 Container 睡著時要等好幾秒，沒有提示會像壞掉。之後換頁時舊的頁面還在，不用顯示
   */
  protected readonly loadingFirstPage = computed(
    () =>
      this.router.currentNavigation() !== null && this.router.lastSuccessfulNavigation() === null,
  );
  protected readonly signingOut = signal(false);
  /** 登出失敗（例如連不上後端）時顯示在 toolbar */
  protected readonly signOutFailed = signal(false);

  /**
   * 目前頁面的路由 data。App 不在 <router-outlet> 裡面，拿不到頁面的 ActivatedRoute，
   * 所以每次換頁完成（NavigationEnd）就從路由樹的根往下找到最裡面那一層，讀它的 data
   */
  private readonly routeData = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => deepestChild(this.router.routerState.snapshot.root).data),
    ),
    { initialValue: {} as Data },
  );
  /** 鎖住語言的頁面（data.lockLanguage）不顯示語言切換 */
  protected readonly languageLocked = computed(() => this.routeData()['lockLanguage'] === true);
  /** 登入頁（data.hideNav）不顯示選單、語言切換和登出 */
  protected readonly navHidden = computed(() => this.routeData()['hideNav'] === true);

  protected async signOut(): Promise<void> {
    this.signOutFailed.set(false);
    this.signingOut.set(true);
    try {
      await this.auth.signOut();
    } catch {
      this.signOutFailed.set(true);
      this.signingOut.set(false);
    }
  }
}

function deepestChild(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  return route.firstChild ? deepestChild(route.firstChild) : route;
}
