import { TestBed } from '@angular/core/testing';

import { LanguageStore } from './language';

describe('LanguageStore', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('defaults to ja', () => {
    expect(TestBed.inject(LanguageStore).current()).toBe('ja');
  });

  it('set() changes the value and saves it', () => {
    TestBed.inject(LanguageStore).set('en');
    expect(TestBed.inject(LanguageStore).current()).toBe('en');
    expect(localStorage.getItem('language')).toBe('en');
  });

  it('reads the saved value on start, ignores invalid ones', () => {
    localStorage.setItem('language', 'en');
    expect(TestBed.inject(LanguageStore).current()).toBe('en');

    TestBed.resetTestingModule();
    localStorage.setItem('language', 'fr');
    expect(TestBed.inject(LanguageStore).current()).toBe('ja');
  });
});
