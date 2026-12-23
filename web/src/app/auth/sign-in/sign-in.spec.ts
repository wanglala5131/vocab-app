import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AuthService, DemoStatus, User } from '../auth';
import { SignInPage } from './sign-in';

@Component({ template: '' })
class EmptyPage {}

describe('SignInPage', () => {
  let fixture: ComponentFixture<SignInPage>;
  let el: HTMLElement;
  let router: Router;
  let signIn: ReturnType<typeof vi.fn<(email: string, password: string) => Promise<User>>>;
  let startDemo: ReturnType<typeof vi.fn<() => Promise<User>>>;
  let demoStatus: ReturnType<typeof vi.fn<() => Promise<DemoStatus>>>;
  const me = { id: 5, email: 'me@example.com' };

  beforeEach(async () => {
    signIn = vi.fn<(email: string, password: string) => Promise<User>>();
    startDemo = vi.fn<() => Promise<User>>();
    demoStatus = vi
      .fn<() => Promise<DemoStatus>>()
      .mockResolvedValue({ active: 3, max: 20, nextSlotAt: null });
    TestBed.configureTestingModule({
      imports: [SignInPage],
      providers: [
        provideRouter([
          { path: 'words', component: EmptyPage },
          { path: 'cards', component: EmptyPage },
        ]),
        { provide: AuthService, useValue: { signIn, startDemo, demoStatus } },
      ],
    });
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(SignInPage);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  async function fillAndSubmit(email: string, password: string): Promise<void> {
    const [emailInput, passwordInput] = el.querySelectorAll('input');
    emailInput.value = email;
    emailInput.dispatchEvent(new Event('input'));
    passwordInput.value = password;
    passwordInput.dispatchEvent(new Event('input'));
    el.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
  }

  const errorText = () => el.querySelector('[role=alert]')?.textContent?.trim();

  it('does not send anything while the form is empty or the email is malformed', async () => {
    await fillAndSubmit('', '');
    expect(signIn).not.toHaveBeenCalled();
    expect(el.textContent).toContain('請輸入信箱');
    expect(el.textContent).toContain('請輸入密碼');

    await fillAndSubmit('not-an-email', 'secret-password');
    expect(signIn).not.toHaveBeenCalled();
    expect(el.textContent).toContain('信箱格式不對');
  });

  it('signs in and goes to /words by default', async () => {
    signIn.mockResolvedValue(me);
    await fillAndSubmit('me@example.com', 'secret-password');
    expect(signIn).toHaveBeenCalledWith('me@example.com', 'secret-password');
    expect(router.url).toBe('/words');
  });

  it('goes back to returnUrl after signing in', async () => {
    signIn.mockResolvedValue(me);
    fixture.componentRef.setInput('returnUrl', '/cards');
    await fillAndSubmit('me@example.com', 'secret-password');
    expect(router.url).toBe('/cards');
  });

  it('ignores a returnUrl pointing to another site', async () => {
    signIn.mockResolvedValue(me);
    fixture.componentRef.setInput('returnUrl', '//evil.example.com');
    await fillAndSubmit('me@example.com', 'secret-password');
    expect(router.url).toBe('/words');
  });

  it('shows 信箱或密碼錯誤 on 401 and stays on the page', async () => {
    signIn.mockRejectedValue(new HttpErrorResponse({ status: 401 }));
    await fillAndSubmit('me@example.com', 'wrong-password');
    expect(errorText()).toBe('信箱或密碼錯誤');
    expect(router.url).toBe('/');
  });

  it('says to wait on 429', async () => {
    signIn.mockRejectedValue(new HttpErrorResponse({ status: 429 }));
    await fillAndSubmit('me@example.com', 'wrong-password');
    expect(fixture.nativeElement.textContent).toContain('嘗試登入太多次');
  });

  it('shows a different message when the server cannot be reached', async () => {
    signIn.mockRejectedValue(new HttpErrorResponse({ status: 0 }));
    await fillAndSubmit('me@example.com', 'secret-password');
    expect(errorText()).toBe('連不上伺服器，請稍後再試');
  });

  it('disables the button while signing in', async () => {
    let finish!: (user: User) => void;
    signIn.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await fillAndSubmit('me@example.com', 'secret-password');
    const button = el.querySelector<HTMLButtonElement>('button[type=submit]')!;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('登入中');

    // 登入成功後還要換頁，換完 submitting 才變回 false
    finish(me);
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(button.disabled).toBe(false);
    });
    expect(router.url).toBe('/words');
  });

  describe('demo', () => {
    const demoButton = () => el.querySelector<HTMLButtonElement>('.demo-button')!;

    /** 重新建一次元件，讓它用新的 demoStatus 結果 */
    async function renderWithStatus(status: DemoStatus): Promise<void> {
      demoStatus.mockResolvedValue(status);
      fixture = TestBed.createComponent(SignInPage);
      el = fixture.nativeElement;
      await fixture.whenStable();
    }

    it('shows how many people are trying it and the limits', () => {
      expect(el.textContent).toContain('目前 3／20 人在試用');
      expect(el.textContent).toContain('2 小時後或登出時');
      expect(demoButton().disabled).toBe(false);
    });

    it('when full, disables the button and shows when to try again', async () => {
      const nextSlotAt = new Date(2026, 11, 22, 14, 30).toISOString();
      await renderWithStatus({ active: 20, max: 20, nextSlotAt });
      expect(demoButton().disabled).toBe(true);
      expect(el.textContent).toContain('最快 14:30 可以再試');
    });

    it('still lets people try when the count cannot be loaded', async () => {
      demoStatus.mockRejectedValue(new HttpErrorResponse({ status: 0 }));
      fixture = TestBed.createComponent(SignInPage);
      el = fixture.nativeElement;
      await fixture.whenStable();
      expect(el.textContent).not.toContain('人在試用');
      expect(demoButton().disabled).toBe(false);
    });

    it('starts a demo and goes to /words', async () => {
      startDemo.mockResolvedValue({ id: 42, email: 'demo-x@demo.invalid' });
      demoButton().click();
      await fixture.whenStable();
      expect(startDemo).toHaveBeenCalled();
      expect(router.url).toBe('/words');
    });

    it('on 429 says it is full and loads the count again', async () => {
      startDemo.mockRejectedValue(new HttpErrorResponse({ status: 429 }));
      demoStatus.mockClear();
      demoButton().click();
      await fixture.whenStable();
      expect(errorText()).toBe('試用人數已滿，請稍後再試');
      expect(demoStatus).toHaveBeenCalled();
      expect(router.url).toBe('/');
    });

    it('on 403 says the demo is not available', async () => {
      startDemo.mockRejectedValue(new HttpErrorResponse({ status: 403 }));
      demoButton().click();
      await fixture.whenStable();
      expect(errorText()).toBe('目前不開放試用');
    });
  });
});
