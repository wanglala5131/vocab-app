import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';
import { authGuard } from './auth/auth.guard';
import { AuthService, User } from './auth/auth';
import { LanguageStore } from './language';

@Component({ template: '' })
class EmptyPage {}

describe('App', () => {
  // 假的 AuthService：測試直接改 user，signOut 用 vi.fn 看有沒有被叫到
  const user = signal<User | null | undefined>(undefined);
  let signOut: ReturnType<typeof vi.fn<() => Promise<void>>>;
  let ensureUser: ReturnType<typeof vi.fn<() => Promise<User | null>>>;

  beforeEach(async () => {
    user.set(undefined);
    signOut = vi.fn<() => Promise<void>>().mockResolvedValue();
    ensureUser = vi.fn<() => Promise<User | null>>().mockResolvedValue(null);
    // 語言存在 localStorage，每個測試從預設的日文開始
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      // 標題用了 routerLink，需要 Router
      providers: [
        provideRouter([
          { path: 'words', component: EmptyPage },
          { path: 'words/new', component: EmptyPage, data: { lockLanguage: true } },
          { path: 'sources', component: EmptyPage },
          {
            path: 'guarded',
            canActivateChild: [authGuard],
            children: [{ path: '', component: EmptyPage }],
          },
          { path: 'sign-in', component: EmptyPage, data: { hideNav: true } },
        ]),
        { provide: AuthService, useValue: { user, signOut, ensureUser } },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the title in the toolbar', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('mat-toolbar')?.textContent).toContain('單字本');
  });

  it('switches language with the toolbar buttons', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const english = [...fixture.nativeElement.querySelectorAll('.language-switch button')].find(
      (button: HTMLButtonElement) => button.textContent?.includes('英文'),
    ) as HTMLButtonElement;

    english.click();
    await fixture.whenStable();
    expect(TestBed.inject(LanguageStore).current()).toBe('en');
    expect(english.getAttribute('aria-pressed')).toBe('true');
  });

  it('hides the language switch only on pages with data.lockLanguage', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const languageSwitch = () => fixture.nativeElement.querySelector('.language-switch');

    await router.navigateByUrl('/words/new');
    await fixture.whenStable();
    expect(languageSwitch()).toBeNull();

    await router.navigateByUrl('/words');
    await fixture.whenStable();
    expect(languageSwitch()).not.toBeNull();
  });

  it('footer links to the sources page, except on that page', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const footer = () => fixture.nativeElement.querySelector('footer') as HTMLElement;

    await router.navigateByUrl('/words');
    await fixture.whenStable();
    expect(footer().querySelector('a')?.getAttribute('href')).toBe('/sources');
    expect(footer().classList).not.toContain('on-current-page');

    await router.navigateByUrl('/sources');
    await fixture.whenStable();
    expect(footer().classList).toContain('on-current-page');
  });

  it('menu button opens the side nav; a link, the backdrop or Escape closes it', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const menuButton = el.querySelector<HTMLButtonElement>('.menu-button')!;
    const nav = el.querySelector('nav')!;
    const open = async () => {
      menuButton.click();
      await fixture.whenStable();
      expect(nav.classList).toContain('open');
      expect(menuButton.getAttribute('aria-expanded')).toBe('true');
    };

    expect(nav.classList).not.toContain('open');
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');

    await open();
    nav.querySelector('a')!.click();
    await fixture.whenStable();
    expect(nav.classList).not.toContain('open');

    await open();
    el.querySelector<HTMLElement>('.backdrop')!.click();
    await fixture.whenStable();
    expect(nav.classList).not.toContain('open');
    expect(el.querySelector('.backdrop')).toBeNull();

    await open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(nav.classList).not.toContain('open');
  });

  it('shows the sign-out button only when signed in', async () => {
    const fixture = TestBed.createComponent(App);
    const signOutButton = () => fixture.nativeElement.querySelector('.sign-out');
    await fixture.whenStable();
    expect(signOutButton()).toBeNull();

    user.set({ id: 5, email: 'me@example.com' });
    await fixture.whenStable();
    signOutButton().click();
    expect(signOut).toHaveBeenCalled();
  });

  it('shows loading while the first page waits for the backend, not on later navigations', async () => {
    let respond!: (user: User) => void;
    ensureUser.mockReturnValue(new Promise((resolve) => (respond = resolve)));
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const loading = () => fixture.nativeElement.querySelector('.loading');

    const first = router.navigateByUrl('/guarded');
    await vi.waitFor(() => expect(ensureUser).toHaveBeenCalled());
    fixture.detectChanges();
    expect(loading()?.textContent).toContain('載入中');
    expect(loading()?.textContent).toContain('伺服器');

    respond({ id: 5, email: 'me@example.com' });
    await first;
    fixture.detectChanges();
    expect(loading()).toBeNull();

    await router.navigateByUrl('/words');
    ensureUser.mockClear();
    ensureUser.mockReturnValue(new Promise((resolve) => (respond = resolve)));
    const later = router.navigateByUrl('/guarded');
    await vi.waitFor(() => expect(ensureUser).toHaveBeenCalled());
    fixture.detectChanges();
    expect(loading()).toBeNull();
    respond({ id: 5, email: 'me@example.com' });
    await later;
  });

  it('shows 登出失敗 when signing out fails', async () => {
    user.set({ id: 5, email: 'me@example.com' });
    signOut.mockRejectedValue(new Error('offline'));
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    fixture.nativeElement.querySelector('.sign-out').click();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.sign-out-error')?.textContent).toContain(
      '登出失敗',
    );
  });

  it('hides the nav, language switch and sign-out on the sign-in page', async () => {
    user.set({ id: 5, email: 'me@example.com' });
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const el = fixture.nativeElement as HTMLElement;

    await router.navigateByUrl('/sign-in');
    await fixture.whenStable();
    expect(el.querySelector('nav')).toBeNull();
    expect(el.querySelector('.menu-button')).toBeNull();
    expect(el.querySelector('.language-switch')).toBeNull();
    expect(el.querySelector('.sign-out')).toBeNull();
    expect(el.querySelector('.title')?.textContent).toContain('單字本');
  });

  it('shows when a demo user expires, and nothing for a regular user', async () => {
    user.set({ id: 5, email: 'me@example.com', demoExpiresAt: null });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.demo-banner')).toBeNull();

    user.set({
      id: 42,
      email: 'demo-x@demo.invalid',
      demoExpiresAt: new Date(2026, 11, 22, 16, 5).toISOString(),
    });
    await fixture.whenStable();
    expect(el.querySelector('.demo-banner')?.textContent).toContain('16:05 到期');
  });
});
