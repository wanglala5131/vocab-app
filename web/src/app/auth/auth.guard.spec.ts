import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AuthService, User } from './auth';
import { authGuard } from './auth.guard';

@Component({ template: '' })
class EmptyPage {}

describe('authGuard', () => {
  let ensureUser: ReturnType<typeof vi.fn<() => Promise<User | null>>>;
  let router: Router;

  beforeEach(() => {
    ensureUser = vi.fn<() => Promise<User | null>>();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'sign-in', component: EmptyPage },
          {
            path: '',
            canActivateChild: [authGuard],
            children: [{ path: 'words/:id', component: EmptyPage }],
          },
        ]),
        { provide: AuthService, useValue: { ensureUser } },
      ],
    });
    router = TestBed.inject(Router);
  });

  it('lets a signed-in user through', async () => {
    ensureUser.mockResolvedValue({ id: 5, email: 'me@example.com' });
    await router.navigateByUrl('/words/3');
    expect(router.url).toBe('/words/3');
  });

  it('sends a signed-out user to /sign-in with the url to come back to', async () => {
    ensureUser.mockResolvedValue(null);
    await router.navigateByUrl('/words/3?tab=practice');
    expect(router.url).toBe('/sign-in?returnUrl=%2Fwords%2F3%3Ftab%3Dpractice');
  });

  it('lets the page open when the backend cannot be reached', async () => {
    ensureUser.mockRejectedValue(new Error('offline'));
    await router.navigateByUrl('/words/3');
    expect(router.url).toBe('/words/3');
  });
});
