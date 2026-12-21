import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AuthService, User } from '../auth';
import { SignInPage } from './sign-in';

@Component({ template: '' })
class EmptyPage {}

describe('SignInPage', () => {
  let fixture: ComponentFixture<SignInPage>;
  let el: HTMLElement;
  let router: Router;
  let signIn: ReturnType<typeof vi.fn<(email: string, password: string) => Promise<User>>>;
  const me = { id: 5, email: 'me@example.com' };

  beforeEach(async () => {
    signIn = vi.fn<(email: string, password: string) => Promise<User>>();
    TestBed.configureTestingModule({
      imports: [SignInPage],
      providers: [
        provideRouter([
          { path: 'words', component: EmptyPage },
          { path: 'cards', component: EmptyPage },
        ]),
        { provide: AuthService, useValue: { signIn } },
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
});
