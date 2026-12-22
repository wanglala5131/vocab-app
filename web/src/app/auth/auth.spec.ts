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

  describe('demo users', () => {
    const demo = {
      id: 42,
      email: 'demo-x@demo.invalid',
      demoExpiresAt: '2026-12-22T08:00:00.000Z',
    };
    const usage = (fill: number, grade: number) => ({
      fill: { used: fill, limit: 5 },
      grade: { used: grade, limit: 5 },
    });
    /** 等 auth 裡上一個 await 跑完，下一個請求才會送出 */
    const settle = () => new Promise((resolve) => setTimeout(resolve));

    it('startDemo creates the demo user, then asks /auth/me for the AI usage', async () => {
      const result = auth.startDemo();
      const create = http.expectOne(`${baseUrl}/demo`);
      expect(create.request.method).toBe('POST');
      create.flush(demo);
      await settle();
      http.expectOne(`${baseUrl}/me`).flush({ ...demo, aiUsage: usage(0, 0) });

      expect(await result).toEqual({ ...demo, aiUsage: usage(0, 0) });
      expect(auth.aiRemaining()).toEqual({ fill: 5, grade: 5 });
    });

    /** 用 ensureUser 讓 auth 記住這個使用者 */
    async function signedInAs(user: object): Promise<void> {
      const result = auth.ensureUser();
      http.expectOne(`${baseUrl}/me`).flush(user);
      await result;
    }

    it('aiRemaining is null for a regular user', async () => {
      await signedInAs({ ...me, demoExpiresAt: null, aiUsage: null });
      expect(auth.aiRemaining()).toBeNull();
    });

    it('aiRemaining never goes below 0', async () => {
      await signedInAs({ ...demo, aiUsage: usage(7, 2) });
      expect(auth.aiRemaining()).toEqual({ fill: 0, grade: 3 });
    });

    it('refreshAiUsage does not ask for a regular user', async () => {
      await signedInAs({ ...me, aiUsage: null });
      await auth.refreshAiUsage();
      // 沒有送請求（afterEach 的 verify 會抓到多送的）
    });

    it('refreshAiUsage asks /auth/me again for a demo user', async () => {
      await signedInAs({ ...demo, aiUsage: usage(1, 0) });
      const refreshed = auth.refreshAiUsage();
      http.expectOne(`${baseUrl}/me`).flush({ ...demo, aiUsage: usage(2, 0) });
      await refreshed;
      expect(auth.aiRemaining()).toEqual({ fill: 3, grade: 5 });
    });

    it('refreshAiUsage keeps the old numbers when the server cannot be reached', async () => {
      await signedInAs({ ...demo, aiUsage: usage(1, 0) });
      const refreshed = auth.refreshAiUsage();
      http.expectOne(`${baseUrl}/me`).error(new ProgressEvent('error'));
      await refreshed;
      expect(auth.aiRemaining()).toEqual({ fill: 4, grade: 5 });
    });

    it('demoStatus asks /auth/demo/status', async () => {
      const status = { active: 3, max: 20, nextSlotAt: null };
      const result = auth.demoStatus();
      http.expectOne(`${baseUrl}/demo/status`).flush(status);
      expect(await result).toEqual(status);
    });
  });
});
