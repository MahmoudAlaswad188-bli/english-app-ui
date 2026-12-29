import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import {
  NETWORK_ERROR_MESSAGE,
  parseHttpError,
} from '../models/api-error.model';
import { AuthResponseDto, UserProfileDto } from '../models/auth.models';
import { AuthService } from './auth.service';
import { TokenStorageService } from './token-storage.service';

const SAMPLE_USER: UserProfileDto = {
  id: 'user-1',
  fullName: 'مستخدم تجريبي',
  email: 'learner@example.com',
  role: 'User',
  preferredAccent: 'en-GB',
  timeZoneId: 'Asia/Damascus',
  dailyReviewTarget: 20,
  currentStreakDays: 3,
  lastPracticeDateLocal: '2026-12-20',
};

function createAuthResponse(accessToken: string, refreshToken: string): AuthResponseDto {
  return {
    accessToken,
    accessTokenExpiresAtUtc: '2026-12-20T21:00:00Z',
    refreshToken,
    refreshTokenExpiresAtUtc: '2026-12-27T20:30:00Z',
    user: SAMPLE_USER,
  };
}

describe('TokenStorageService وAuthService ومحلّل أخطاء HTTP', () => {
  let authService: AuthService;
  let tokenStorage: TokenStorageService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    authService = TestBed.inject(AuthService);
    tokenStorage = TestBed.inject(TokenStorageService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
    sessionStorage.clear();
    TestBed.resetTestingModule();
  });

  it('يحفظ تسجيل الدخول accessToken في الذاكرة فقط وrefreshToken في TokenStorageService', async () => {
    const loginPromise = firstValueFrom(
      authService.login({ email: 'learner@example.com', password: 'SyntheticPassword123!' }),
    );

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.email).toBe('learner@example.com');
    req.flush(createAuthResponse('mem-access-1', 'stored-refresh-1'));

    await loginPromise;

    expect(authService.getAccessToken()).toBe('mem-access-1');
    expect(authService.isAuthenticated()).toBe(true);
    expect(authService.user()?.email).toBe('learner@example.com');
    expect(tokenStorage.getRefreshToken()).toBe('stored-refresh-1');

    // التأكد التام من عدم كتابة accessToken في localStorage أو sessionStorage
    expect(JSON.stringify(localStorage)).not.toContain('mem-access-1');
    expect(JSON.stringify(sessionStorage)).not.toContain('mem-access-1');
  });

  it('لا يرسل restoreSession أي طلب HTTP عند عدم وجود refreshToken محفوظ', async () => {
    const restored = await firstValueFrom(authService.restoreSession());

    expect(restored).toBe(false);
    expect(authService.isAuthenticated()).toBe(false);
    httpMock.expectNone(`${environment.apiBaseUrl}/auth/refresh`);
  });

  it('يستعيد restoreSession الجلسة بطلب refresh واحد ويحفظ refreshToken المدوَّر الجديد', async () => {
    tokenStorage.saveRefreshToken('old-refresh-token');

    const restorePromise = firstValueFrom(authService.restoreSession());

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/refresh`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.refreshToken).toBe('old-refresh-token');
    req.flush(createAuthResponse('new-access-token', 'rotated-refresh-token'));

    const restored = await restorePromise;

    expect(restored).toBe(true);
    expect(authService.getAccessToken()).toBe('new-access-token');
    expect(tokenStorage.getRefreshToken()).toBe('rotated-refresh-token');
    expect(authService.isAuthenticated()).toBe(true);
  });

  it('يمسح restoreSession الجلسة والتخزين المحلي إذا فشل تجديد التوكن', async () => {
    tokenStorage.saveRefreshToken('revoked-refresh-token');

    const restorePromise = firstValueFrom(authService.restoreSession());

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/refresh`);
    req.flush(
      {
        code: 'Auth.ExpiredOrRevokedToken',
        description: 'انتهت صلاحية الجلسة.',
        statusCode: 401,
      },
      { status: 401, statusText: 'Unauthorized' },
    );

    const restored = await restorePromise;

    expect(restored).toBe(false);
    expect(authService.getAccessToken()).toBeNull();
    expect(authService.user()).toBeNull();
    expect(tokenStorage.getRefreshToken()).toBeNull();
  });

  it('يرسل logout قيمة refreshToken ويمسح الجلسة المحلية بالكامل', async () => {
    const loginPromise = firstValueFrom(
      authService.login({ email: 'learner@example.com', password: 'SyntheticPassword123!' }),
    );
    httpMock
      .expectOne(`${environment.apiBaseUrl}/auth/login`)
      .flush(createAuthResponse('access-before-logout', 'refresh-before-logout'));
    await loginPromise;

    const logoutPromise = firstValueFrom(authService.logout());
    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/logout`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ refreshToken: 'refresh-before-logout' });
    req.flush(null, { status: 204, statusText: 'No Content' });

    await logoutPromise;

    expect(authService.getAccessToken()).toBeNull();
    expect(authService.isAuthenticated()).toBe(false);
    expect(tokenStorage.getRefreshToken()).toBeNull();
  });

  it('يحلّل parseHttpError حالات 429 (مع retryAfterSeconds) وstatus === 0 وأخطاء منطق الأعمال بدقة', () => {
    const rateLimitError = new HttpErrorResponse({
      status: 429,
      error: {
        status: 429,
        title: 'Too Many Requests',
        detail: 'محاولات كثيرة جداً، حاول لاحقاً.',
        code: 'RateLimit.Exceeded',
        retryAfterSeconds: 42,
      },
    });

    const parsed429 = parseHttpError(rateLimitError);
    expect(parsed429.isRateLimited).toBe(true);
    expect(parsed429.code).toBe('RateLimit.Exceeded');
    expect(parsed429.message).toBe('محاولات كثيرة جداً، حاول لاحقاً.');
    expect(parsed429.retryAfterSeconds).toBe(42);

    const networkError = new HttpErrorResponse({ status: 0 });
    const parsedNetwork = parseHttpError(networkError);
    expect(parsedNetwork.isNetworkError).toBe(true);
    expect(parsedNetwork.message).toBe(NETWORK_ERROR_MESSAGE);

    const conflictError = new HttpErrorResponse({
      status: 409,
      error: {
        code: 'Vocabulary.ConcurrencyConflict',
        description: 'تم تحديث هذه البيانات في نافذة أخرى.',
        statusCode: 409,
      },
    });
    const parsedConflict = parseHttpError(conflictError);
    expect(parsedConflict.isConcurrencyConflict).toBe(true);
    expect(parsedConflict.code).toBe('Vocabulary.ConcurrencyConflict');
  });
});