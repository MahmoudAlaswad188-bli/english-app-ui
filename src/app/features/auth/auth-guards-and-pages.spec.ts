import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { adminGuard } from '../../core/guards/admin.guard';
import { authGuard } from '../../core/guards/auth.guard';
import { guestGuard } from '../../core/guards/guest.guard';
import { NETWORK_ERROR_MESSAGE } from '../../core/models/api-error.model';
import { AuthResponseDto, UserProfileDto } from '../../core/models/auth.models';
import { AuthService } from '../../core/services/auth.service';
import { LoginComponent } from './pages/login/login.component';
import { RegisterComponent } from './pages/register/register.component';

function createUser(role: 'User' | 'Admin'): UserProfileDto {
  return {
    id: 'u-1',
    fullName: 'متعلم تجريبي',
    email: 'learner@example.com',
    role,
    preferredAccent: 'en-GB',
    timeZoneId: 'Asia/Damascus',
    dailyReviewTarget: 20,
    currentStreakDays: 1,
    lastPracticeDateLocal: null,
  };
}

function createAuthResponse(role: 'User' | 'Admin' = 'User'): AuthResponseDto {
  return {
    accessToken: 'access-token-sample',
    accessTokenExpiresAtUtc: '2026-12-20T22:00:00Z',
    refreshToken: 'refresh-token-sample',
    refreshTokenExpiresAtUtc: '2026-12-27T21:00:00Z',
    user: createUser(role),
  };
}

describe('حراس المسارات وشاشتا Login وRegister', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    vi.useRealTimers();
    httpMock.verify();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  async function authenticateAs(role: 'User' | 'Admin'): Promise<void> {
    const p = firstValueFrom(
      authService.login({ email: 'learner@example.com', password: 'SyntheticPassword123!' }),
    );
    httpMock.expectOne(`${environment.apiBaseUrl}/auth/login`).flush(createAuthResponse(role));
    await p;
  }

  it('يعيد authGuard غير المسجّل إلى /login مع returnUrl ويسمح للمسجّل بالمرور', async () => {
    const state = { url: '/vocabulary' } as RouterStateSnapshot;
    const unauthResult = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, state),
    );
    expect(unauthResult).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(unauthResult as UrlTree)).toBe('/login?returnUrl=%2Fvocabulary');

    await authenticateAs('User');
    const authResult = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, state),
    );
    expect(authResult).toBe(true);
  });

  it('يمنع adminGuard المستخدم العادي ويسمح للمدير فقط، ويعيد guestGuard المسجّل إلى /dashboard', async () => {
    const state = { url: '/admin' } as RouterStateSnapshot;

    await authenticateAs('User');
    const userOnAdmin = TestBed.runInInjectionContext(() =>
      adminGuard({} as ActivatedRouteSnapshot, state),
    );
    expect(router.serializeUrl(userOnAdmin as UrlTree)).toBe('/dashboard');

    const userOnGuest = TestBed.runInInjectionContext(() =>
      guestGuard({} as ActivatedRouteSnapshot, { url: '/login' } as RouterStateSnapshot),
    );
    expect(router.serializeUrl(userOnGuest as UrlTree)).toBe('/dashboard');

    await authenticateAs('Admin');
    const adminOnAdmin = TestBed.runInInjectionContext(() =>
      adminGuard({} as ActivatedRouteSnapshot, state),
    );
    expect(adminOnAdmin).toBe(true);
  });

  it('يعرض LoginComponent رسالة 429 ويعطّل زر الإرسال بعدّاد تنازلي حتى ينتهي', () => {
    vi.useFakeTimers();

    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    const inputs = fixture.nativeElement.querySelectorAll('input') as NodeListOf<HTMLInputElement>;
    inputs[0].value = 'learner@example.com';
    inputs[0].dispatchEvent(new Event('input'));
    inputs[1].value = 'SyntheticPassword123!';
    inputs[1].dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/login`);
    req.flush(
      {
        status: 429,
        detail: 'محاولات دخول متكررة، يرجى الانتظار.',
        code: 'RateLimit.Exceeded',
        retryAfterSeconds: 3,
      },
      { status: 429, statusText: 'Too Many Requests' },
    );
    fixture.detectChanges();

    const submitButton = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    expect(fixture.nativeElement.textContent).toContain('محاولات دخول متكررة، يرجى الانتظار.');
    expect(submitButton.disabled).toBe(true);
    expect(submitButton.textContent).toContain('3');

    vi.advanceTimersByTime(3000);
    fixture.detectChanges();

    expect(submitButton.disabled).toBe(false);
    expect(submitButton.textContent).toContain('دخول');
  });

  it('يعرض LoginComponent رسالة انقطاع الشبكة المعتمدة عند status === 0', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    const inputs = fixture.nativeElement.querySelectorAll('input') as NodeListOf<HTMLInputElement>;
    inputs[0].value = 'learner@example.com';
    inputs[0].dispatchEvent(new Event('input'));
    inputs[1].value = 'SyntheticPassword123!';
    inputs[1].dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/login`);
    req.error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(NETWORK_ERROR_MESSAGE);
  });

  it('يرسل RegisterComponent المنطقة الزمنية تلقائياً وينتقل إلى /dashboard عند النجاح', () => {
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(RegisterComponent);
    fixture.detectChanges();

    const inputs = fixture.nativeElement.querySelectorAll('input') as NodeListOf<HTMLInputElement>;
    inputs[0].value = 'متعلم جديد';
    inputs[0].dispatchEvent(new Event('input'));
    inputs[1].value = 'new@example.com';
    inputs[1].dispatchEvent(new Event('input'));
    inputs[2].value = 'SyntheticPass123!';
    inputs[2].dispatchEvent(new Event('input'));
    inputs[3].value = 'SyntheticPass123!';
    inputs[3].dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/register`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.fullName).toBe('متعلم جديد');
    expect(req.request.body.email).toBe('new@example.com');
    expect(typeof req.request.body.timeZoneId).toBe('string');
    expect(req.request.body.timeZoneId.length).toBeGreaterThan(0);

    req.flush(createAuthResponse('User'), { status: 201, statusText: 'Created' });
    expect(navigateSpy).toHaveBeenCalledWith('/dashboard');
  });
});