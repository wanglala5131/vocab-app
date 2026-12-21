import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { AuthService, RELOAD_PAGE } from './auth';

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  let reloadPage: ReturnType<typeof vi.fn>;
  const baseUrl = `${environment.apiUrl}/auth`;
  const me = { id: 5, email: 'me@example.com' };

  beforeEach(() => {
    reloadPage = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RELOAD_PAGE, useValue: reloadPage },
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('ensureUser asks /auth/me once, then uses the remembered user', async () => {
    const first = auth.ensureUser();
    http.expectOne(`${baseUrl}/me`).flush(me);
    expect(await first).toEqual(me);
    expect(auth.user()).toEqual(me);

    // 第二次不送請求（verify 會抓到多送的）
    expect(await auth.ensureUser()).toEqual(me);
  });

  it('ensureUser shares one request when called at the same time', async () => {
    const a = auth.ensureUser();
    const b = auth.ensureUser();
    http.expectOne(`${baseUrl}/me`).flush(me);
    expect(await a).toEqual(me);
    expect(await b).toEqual(me);
  });

  it('ensureUser returns null on 401 and remembers it', async () => {
    const result = auth.ensureUser();
    http.expectOne(`${baseUrl}/me`).flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(await result).toBeNull();
    expect(auth.user()).toBeNull();
    expect(await auth.ensureUser()).toBeNull();
  });

  it('ensureUser rethrows other errors and asks again next time', async () => {
    const result = auth.ensureUser();
    http.expectOne(`${baseUrl}/me`).error(new ProgressEvent('error'));
    await expect(result).rejects.toMatchObject({ status: 0 });
    expect(auth.user()).toBeUndefined();

    const retry = auth.ensureUser();
    http.expectOne(`${baseUrl}/me`).flush(me);
    expect(await retry).toEqual(me);
  });

  it('signIn posts the credentials and remembers the user', async () => {
    const result = auth.signIn('me@example.com', 'secret-password');
    const req = http.expectOne(`${baseUrl}/sign-in`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'me@example.com', password: 'secret-password' });
    req.flush(me);
    expect(await result).toEqual(me);
    expect(auth.user()).toEqual(me);
  });

  it('signIn rethrows 401 and keeps no user', async () => {
    const result = auth.signIn('me@example.com', 'wrong');
    http.expectOne(`${baseUrl}/sign-in`).flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(auth.user()).toBeUndefined();
  });

  it('signOut posts, then reloads the page at /sign-in', async () => {
    const result = auth.signOut();
    const req = http.expectOne(`${baseUrl}/sign-out`);
    expect(req.request.method).toBe('POST');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await result;
    expect(reloadPage).toHaveBeenCalledWith('/sign-in');
  });

  it('signOut treats 401 (already signed out) as success', async () => {
    const result = auth.signOut();
    http.expectOne(`${baseUrl}/sign-out`).flush(null, { status: 401, statusText: 'Unauthorized' });
    await result;
    expect(reloadPage).toHaveBeenCalledWith('/sign-in');
  });

  it('signOut rethrows other errors and stays on the page', async () => {
    const result = auth.signOut();
    http.expectOne(`${baseUrl}/sign-out`).error(new ProgressEvent('error'));
    await expect(result).rejects.toMatchObject({ status: 0 });
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it('forget makes the user unknown-as-signed-out', async () => {
    const result = auth.ensureUser();
    http.expectOne(`${baseUrl}/me`).flush(me);
    await result;

    auth.forget();
    expect(auth.user()).toBeNull();
    expect(await auth.ensureUser()).toBeNull();
  });
});
