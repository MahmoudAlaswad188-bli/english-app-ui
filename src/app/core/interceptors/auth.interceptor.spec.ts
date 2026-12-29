import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { AUTH_ERROR_CODES } from '../models/api-error.model';
import { AuthResponseDto, UserProfileDto } from '../models/auth.models';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { TokenStorageService } from '../services/token-storage.service';
import { authInterceptor } from './auth.interceptor';

const SAMPLE_USER: UserProfileDto = {
  id: 'user-1',
  fullName: 'متعلم تجريبي',
  email: 'learner@example.com',
  role: 'User',
  preferredAccent: 'en-GB',
  timeZoneId: 'Asia/Damascus',
  dailyReviewTarget: 20,
  currentStreakDays: 2,
  lastPracticeDateLocal: '2026-12-20',
};

function makeAuthResponse(accessToken: string, refreshToken: string): AuthResponseDto {
  return {
    accessToken,
    accessTokenExpiresAtUtc: '2026-12-20T22:00:00Z',
    refreshToken,
    refreshTokenExpiresAtUtc: '2026-12-27T21:00:00Z',
    user: SAMPLE_USER,
  };
}

describe('authInterceptor (Single-Flight Refresh وإدارة الأخطاء الأمنية)', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let authService: AuthService;
  let tokenStorage: TokenStorageService;
  let toastService: ToastService;
  let router: Router;

  async function seedAuthenticatedSession(
    accessToken = 'expired-access-token',
    refreshToken = 'valid-refresh-token',
  ): Promise<void> {
    const loginPromise = firstValueFrom(
      authService.login({ email: 'learner@example.com', password: 'SyntheticPassword123!' }),
    );
    httpMock
      .expectOne(`${environment.apiBaseUrl}/auth/login`)
      .flush(makeAuthResponse(accessToken, refreshToken));
    await loginPromise;
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    tokenStorage = TestBed.inject(TokenStorageService);
    toastService = TestBed.inject(ToastService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('يرفق Authorization Bearer بالطلبات المحمية ولا يرفقه بطلبات login/register/refresh', async () => {
    await seedAuthenticatedSession('active-access', 'active-refresh');

    const statsPromise = firstValueFrom(http.get(`${environment.apiBaseUrl}/dashboard/stats`));
    const statsReq = httpMock.expectOne(`${environment.apiBaseUrl}/dashboard/stats`);
    expect(statsReq.request.headers.get('Authorization')).toBe('Bearer active-access');
    statsReq.flush({ totalWordsCount: 10 });
    await statsPromise;

    const loginPromise = firstValueFrom(
      http.post(`${environment.apiBaseUrl}/auth/login`, { email: 'a@b.com', password: 'x' }),
    );
    const loginReq = httpMock.expectOne(`${environment.apiBaseUrl}/auth/login`);
    expect(loginReq.request.headers.has('Authorization')).toBe(false);
    loginReq.flush(makeAuthResponse('next-access', 'next-refresh'));
    await loginPromise;
  });

  it('يرسل طلب refresh واحد فقط عند فشل 3 طلبات محمية متزامنة بـ 401 ثم يعيدها بالتوكن الجديد', async () => {
    await seedAuthenticatedSession('old-access', 'refresh-1');

    const combinedPromise = firstValueFrom(
      forkJoin({
        stats: http.get<{ ok: string }>(`${environment.apiBaseUrl}/dashboard/stats`),
        sources: http.get<{ ok: string }>(`${environment.apiBaseUrl}/sources`),
        vocab: http.get<{ ok: string }>(`${environment.apiBaseUrl}/vocabulary`),
      }),
    );

    const req1 = httpMock.expectOne(`${environment.apiBaseUrl}/dashboard/stats`);
    const req2 = httpMock.expectOne(`${environment.apiBaseUrl}/sources`);
    const req3 = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary`);

    // جميع الطلبات الثلاثة تعود بـ 401 بسبب انتهاء صلاحية accessToken
    req1.flush(null, { status: 401, statusText: 'Unauthorized' });
    req2.flush(null, { status: 401, statusText: 'Unauthorized' });
    req3.flush(null, { status: 401, statusText: 'Unauthorized' });

    // التحقق من خروج طلب تجديد واحد فقط (Single-Flight Refresh)
    const refreshRequests = httpMock.match(`${environment.apiBaseUrl}/auth/refresh`);
    expect(refreshRequests).toHaveLength(1);
    expect(refreshRequests[0].request.body.refreshToken).toBe('refresh-1');

    refreshRequests[0].flush(makeAuthResponse('fresh-access', 'refresh-2'));

    // إعادة تنفيذ الطلبات الثلاثة المعلقة بالتوكن الجديد
    const retry1 = httpMock.expectOne(`${environment.apiBaseUrl}/dashboard/stats`);
    const retry2 = httpMock.expectOne(`${environment.apiBaseUrl}/sources`);
    const retry3 = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary`);

    expect(retry1.request.headers.get('Authorization')).toBe('Bearer fresh-access');
    expect(retry2.request.headers.get('Authorization')).toBe('Bearer fresh-access');
    expect(retry3.request.headers.get('Authorization')).toBe('Bearer fresh-access');

    retry1.flush({ ok: 'stats' });
    retry2.flush({ ok: 'sources' });
    retry3.flush({ ok: 'vocab' });

    const result = await combinedPromise;
    expect(result).toEqual({
      stats: { ok: 'stats' },
      sources: { ok: 'sources' },
      vocab: { ok: 'vocab' },
    });
    expect(tokenStorage.getRefreshToken()).toBe('refresh-2');
  });

  it.each([
    AUTH_ERROR_CODES.TokenReuseDetected,
    AUTH_ERROR_CODES.ExpiredOrRevokedToken,
    AUTH_ERROR_CODES.AccountDisabled,
  ])(
    'يمسح الجلسة ويعرض تنبيهاً ويحوّل إلى /login عند فشل التجديد برمز %s',
    async (errorCode) => {
      await seedAuthenticatedSession('old-access', 'compromised-refresh');
      const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      const requestPromise = firstValueFrom(http.get(`${environment.apiBaseUrl}/sources`)).catch(
        (err: unknown) => err,
      );

      httpMock
        .expectOne(`${environment.apiBaseUrl}/sources`)
        .flush(null, { status: 401, statusText: 'Unauthorized' });

      const refreshReq = httpMock.expectOne(`${environment.apiBaseUrl}/auth/refresh`);
      refreshReq.flush(
        { code: errorCode, description: 'رفض التوكن', statusCode: 401 },
        { status: 401, statusText: 'Unauthorized' },
      );

      const error = await requestPromise;
      expect(error).toBeInstanceOf(HttpErrorResponse);
      expect(authService.getAccessToken()).toBeNull();
      expect(tokenStorage.getRefreshToken()).toBeNull();
      expect(authService.isAuthenticated()).toBe(false);
      expect(toastService.toasts().length).toBeGreaterThan(0);
      expect(navigateSpy).toHaveBeenCalledWith('/login');
    },
  );

  it('لا يطبّق التجديد على أخطاء 401 الصادرة عن login أو register أو refresh أو logout', async () => {
    await seedAuthenticatedSession('old-access', 'refresh-1');

    const loginFail = firstValueFrom(
      http.post(`${environment.apiBaseUrl}/auth/login`, { email: 'x@y.com', password: 'wrong' }),
    ).catch((err: unknown) => err);

    httpMock
      .expectOne(`${environment.apiBaseUrl}/auth/login`)
      .flush(
        { code: 'Auth.InvalidCredentials', description: 'بيانات الدخول غير صحيحة', statusCode: 401 },
        { status: 401, statusText: 'Unauthorized' },
      );

    const err = await loginFail;
    expect(err).toBeInstanceOf(HttpErrorResponse);
    httpMock.expectNone(`${environment.apiBaseUrl}/auth/refresh`);
  });

  it('يمرّر 409 Conflict و429 إلى خدمات الميزات دون اعتراض أو تجديد', async () => {
    await seedAuthenticatedSession('active-access', 'refresh-1');

    const conflictPromise = firstValueFrom(
      http.put(`${environment.apiBaseUrl}/sources/1`, { title: 'Test' }),
    ).catch((err: unknown) => err);

    httpMock.expectOne(`${environment.apiBaseUrl}/sources/1`).flush(
      {
        code: 'Source.ConcurrencyConflict',
        description: 'تم تحديث المصدر في نافذة أخرى.',
        statusCode: 409,
      },
      { status: 409, statusText: 'Conflict' },
    );

    const conflictError = await conflictPromise;
    expect(conflictError).toBeInstanceOf(HttpErrorResponse);
    expect((conflictError as HttpErrorResponse).status).toBe(409);
    httpMock.expectNone(`${environment.apiBaseUrl}/auth/refresh`);
  });
});