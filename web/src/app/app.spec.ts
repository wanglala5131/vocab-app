import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';

@Component({ template: '' })
class EmptyPage {}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      // 標題用了 routerLink，需要 Router
      providers: [
        provideRouter([
          { path: 'words', component: EmptyPage },
          { path: 'words/new', component: EmptyPage, data: { lockLanguage: true } },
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

  it('locks the language switch only on pages with data.lockLanguage', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const buttons = () =>
      [
        ...fixture.nativeElement.querySelectorAll('mat-button-toggle button'),
      ] as HTMLButtonElement[];

    await router.navigateByUrl('/words/new');
    await fixture.whenStable();
    expect(buttons().every((button) => button.disabled)).toBe(true);

    await router.navigateByUrl('/words');
    await fixture.whenStable();
    expect(buttons().some((button) => button.disabled)).toBe(false);
  });
});
