import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from './auth';
import { authInterceptor } from './auth.interceptor';

@Component({ template: '' })
class EmptyPage {}

describe('authInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;
  let router: Router;
  let forget: ReturnType<typeof vi.fn>;
  const unauthorized = { status: 401, statusText: 'Unauthorized' };

  beforeEach(async () => {
    forget = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'words', component: EmptyPage },
          { path: 'sign-in', component: EmptyPage },
        ]),
        { provide: AuthService, useValue: { forget } },
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    await router.navigateByUrl('/words?page=2');
  });

  afterEach(() => {
    http.verify();
  });

  it('on 401 from an API: forgets the user, goes to /sign-in, still fails the request', async () => {
    const url = `${environment.apiUrl}/words`;
    const result = firstValueFrom(client.get(url));
    http.expectOne(url).flush(null, unauthorized);

    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(forget).toHaveBeenCalled();
    await vi.waitFor(() => expect(router.url).toBe('/sign-in?returnUrl=%2Fwords%3Fpage%3D2'));
  });

  it('leaves 401 from /auth/ alone (wrong password, not signed in yet)', async () => {
    const url = `${environment.apiUrl}/auth/sign-in`;
    const result = firstValueFrom(client.post(url, {}));
    http.expectOne(url).flush(null, unauthorized);

    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(forget).not.toHaveBeenCalled();
    expect(router.url).toBe('/words?page=2');
  });

  it('leaves other errors alone', async () => {
    const url = `${environment.apiUrl}/words`;
    const result = firstValueFrom(client.get(url));
    http.expectOne(url).flush(null, { status: 500, statusText: 'Server Error' });

    await expect(result).rejects.toMatchObject({ status: 500 });
    expect(forget).not.toHaveBeenCalled();
    expect(router.url).toBe('/words?page=2');
  });
});
