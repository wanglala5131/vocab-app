import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';
import { LanguageStore } from './language';

@Component({ template: '' })
class EmptyPage {}

describe('App', () => {
  beforeEach(async () => {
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
        ]),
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
});
