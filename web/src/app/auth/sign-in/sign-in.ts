import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';

import { formFieldDefaults } from '../../shared/form-field-defaults';
import { AuthService } from '../auth';

@Component({
  selector: 'app-sign-in',
  imports: [DatePipe, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  providers: [formFieldDefaults],
  templateUrl: './sign-in.html',
  styleUrl: './sign-in.scss',
})
export class SignInPage {
  /** 登入後要回去的網址，guard 和 interceptor 放在 query string（?returnUrl=） */
  readonly returnUrl = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal('');

  /** 目前幾個人在試用。查不到就不顯示人數，按鈕照樣可以按 */
  protected readonly demoStatus = resource({ loader: () => this.auth.demoStatus() });
  protected readonly demoFull = computed(() => {
    const status = this.demoStatus.hasValue() ? this.demoStatus.value() : undefined;
    return status !== undefined && status.active >= status.max;
  });
  protected readonly startingDemo = signal(false);
  protected readonly demoErrorMessage = signal('');

  protected async submit(): Promise<void> {
    if (this.form.invalid || this.submitting()) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.errorMessage.set('');
    const { email, password } = this.form.getRawValue();
    try {
      await this.auth.signIn(email, password);
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    } catch (error) {
      this.errorMessage.set(messageFor(error));
    } finally {
      this.submitting.set(false);
    }
  }

  protected async startDemo(): Promise<void> {
    if (this.startingDemo()) {
      return;
    }
    this.startingDemo.set(true);
    this.demoErrorMessage.set('');
    try {
      await this.auth.startDemo();
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    } catch (error) {
      this.demoErrorMessage.set(demoMessageFor(error));
      // 可能剛好滿了：重新查人數，按鈕和最快可以再試的時間跟著更新
      this.demoStatus.reload();
    } finally {
      this.startingDemo.set(false);
    }
  }
}

/** 只接受站內的路徑。// 開頭在瀏覽器裡會被當成別的網站 */
function safeReturnUrl(url: string | undefined): string {
  return url?.startsWith('/') && !url.startsWith('//') && !url.startsWith('/sign-in')
    ? url
    : '/words';
}

function messageFor(error: unknown): string {
  const status = error instanceof HttpErrorResponse ? error.status : undefined;
  if (status === 401) {
    return '信箱或密碼錯誤';
  }
  if (status === 429) {
    return '嘗試登入太多次，請稍後再試（最多等 15 分鐘）';
  }
  if (status === 0) {
    return '連不上伺服器，請稍後再試';
  }
  return '登入失敗，請稍後再試';
}

function demoMessageFor(error: unknown): string {
  const status = error instanceof HttpErrorResponse ? error.status : undefined;
  if (status === 403) {
    return '目前不開放試用';
  }
  if (status === 429) {
    return '試用人數已滿，請稍後再試';
  }
  if (status === 0) {
    return '連不上伺服器，請稍後再試';
  }
  return '試用失敗，請稍後再試';
}
