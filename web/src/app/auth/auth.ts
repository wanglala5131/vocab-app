import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../environments/environment';

export interface AiUsageCount {
  used: number;
  limit: number;
}

/** demo user 的 AI 補字（fill）、AI 批改（grade）各用了幾次 */
export interface AiUsage {
  fill: AiUsageCount;
  grade: AiUsageCount;
}

export interface User {
  id: number;
  email: string;
  /** demo user 的到期時間（ISO 字串）；一般使用者是 null */
  demoExpiresAt?: string | null;
  /** 只有 GET /auth/me 會帶。一般使用者是 null（沒有次數限制） */
  aiUsage?: AiUsage | null;
}

/** GET /auth/demo/status：登入頁顯示的試用人數 */
export interface DemoStatus {
  active: number;
  max: number;
  /** 滿了的時候最快什麼時候空出位置；沒滿是 null */
  nextSlotAt: string | null;
}

/** 整頁重新載入到某個網址。抽出來是為了測試時換掉（測試環境不能真的換頁） */
export const RELOAD_PAGE = new InjectionToken<(url: string) => void>('RELOAD_PAGE', {
  factory: () => {
    const document = inject(DOCUMENT);
    return (url) => document.location.assign(url);
  },
});

/**
 * 目前登入的使用者。session cookie 是 HttpOnly，前端讀不到，
 * 只能問後端 GET /auth/me 才知道有沒有登入
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly reloadPage = inject(RELOAD_PAGE);
  private readonly baseUrl = `${environment.apiUrl}/auth`;

  /** undefined：還沒問過後端；null：問過，沒有登入 */
  private readonly _user = signal<User | null | undefined>(undefined);
  readonly user = this._user.asReadonly();

  /** demo user 的 AI 補字、AI 批改各剩幾次；一般使用者或還不知道是誰時是 null */
  readonly aiRemaining = computed(() => {
    const usage = this._user()?.aiUsage;
    if (!usage) {
      return null;
    }
    const left = ({ used, limit }: AiUsageCount) => Math.max(0, limit - used);
    return { fill: left(usage.fill), grade: left(usage.grade) };
  });

  /** 正在問 /auth/me 的那一次。同時有好幾個地方要問時共用，不重複送 */
  private pending: Promise<User | null> | undefined;

  /**
   * 回傳目前的使用者，沒有登入回 null。只有第一次會問後端，之後用記住的。
   * 連不上後端等 401 以外的錯誤直接丟出去，也不記住結果，下次再問
   */
  ensureUser(): Promise<User | null> {
    const known = this._user();
    if (known !== undefined) {
      return Promise.resolve(known);
    }
    this.pending ??= firstValueFrom(this.http.get<User>(`${this.baseUrl}/me`))
      .catch((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401) {
          return null;
        }
        throw error;
      })
      .then((user) => {
        this._user.set(user);
        return user;
      })
      .finally(() => {
        this.pending = undefined;
      });
    return this.pending;
  }

  /** 登入成功時記住使用者。信箱或密碼錯誤時後端回 401，錯誤原樣丟出去 */
  async signIn(email: string, password: string): Promise<User> {
    const user = await firstValueFrom(
      this.http.post<User>(`${this.baseUrl}/sign-in`, { email, password }),
    );
    this._user.set(user);
    return user;
  }

  /** 直接試用：後端建一個 demo user 並登入，再問一次 /auth/me 拿到 AI 次數 */
  async startDemo(): Promise<User> {
    const user = await firstValueFrom(this.http.post<User>(`${this.baseUrl}/demo`, {}));
    this._user.set(user);
    await this.refresh();
    return this._user() ?? user;
  }

  /** 登入頁用：目前幾個人在試用 */
  demoStatus(): Promise<DemoStatus> {
    return firstValueFrom(this.http.get<DemoStatus>(`${this.baseUrl}/demo/status`));
  }

  /** 用完 AI 之後更新剩幾次。一般使用者沒有次數，不用問；失敗就留著舊的數字 */
  async refreshAiUsage(): Promise<void> {
    if (this._user()?.aiUsage) {
      await this.refresh();
    }
  }

  /** 重新問 /auth/me。401 時忘掉使用者，其他錯誤留著原本的 */
  private async refresh(): Promise<void> {
    try {
      this._user.set(await firstValueFrom(this.http.get<User>(`${this.baseUrl}/me`)));
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this._user.set(null);
      }
    }
  }

  /**
   * 登出後整頁重新載入到登入頁，把上一個人留在記憶體裡的資料全部清掉。
   * 401 表示 session 本來就沒了，一樣當成登出成功
   */
  async signOut(): Promise<void> {
    try {
      await firstValueFrom(this.http.post<void>(`${this.baseUrl}/sign-out`, {}));
    } catch (error) {
      if (!(error instanceof HttpErrorResponse && error.status === 401)) {
        throw error;
      }
    }
    this.reloadPage('/sign-in');
  }

  /** session 過期等情況：忘掉使用者，下次換頁時 guard 會再問一次後端 */
  forget(): void {
    this._user.set(null);
  }
}
