import { TestBed } from '@angular/core/testing';

import { SourcesPage } from './sources';

describe('SourcesPage', () => {
  it('credits Kanjium with the text its author asked for, and its license', () => {
    const fixture = TestBed.createComponent(SourcesPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('provided by Uros O. through his free database');
    const links = [...el.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toContain('https://github.com/mifunetoshiro/kanjium');
    expect(links).toContain('https://creativecommons.org/licenses/by-sa/4.0/');
  });
});
