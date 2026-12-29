import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import { AuthResponseDto, UserProfileDto } from '../../models/auth.models';
import { AuthService } from '../../services/auth.service';
import { ThemeService } from '../../services/theme.service';
import { AppShellComponent } from './app-shell.component';

function makeAuthResponse(role: 'User' | 'Admin'): AuthResponseDto {
  const user: UserProfileDto = {
    id: 'u-1',
    fullName: role === 'Admin' ? 'مدير النظام' : 'متعلم تجريبي',
    email: 'learner@example.com',
    role,
    preferredAccent: 'en-GB',
    timeZoneId: 'Asia/Damascus',
    dailyReviewTarget: 20,
    currentStreakDays: 4,
    lastPracticeDateLocal: '2026-12-21',
  };

  return {
    accessToken: 'access-token-shell',
    accessTokenExpiresAtUtc: '2026-12-21T22:00:00Z',
    refreshToken: 'refresh-token-shell',
    refreshTokenExpiresAtUtc: '2026-12-28T21:00:00Z',
    user,
  };
}

describe('AppShellComponent', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;
  let themeService: ThemeService;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');

    TestBed.configureTestingModule({
      imports: [AppShellComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    themeService = TestBed.inject(ThemeService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  async function signInAs(role: 'User' | 'Admin'): Promise<void> {
    const p = firstValueFrom(
      authService.login({ email: 'learner@example.com', password: 'SyntheticPassword123!' }),
    );
    httpMock.expectOne(`${environment.apiBaseUrl}/auth/login`).flush(makeAuthResponse(role));
    await p;
  }

  it('يخفي رابط لوحة الإدارة عن المستخدم العادي ويظهره للمدير فقط', async () => {
    await signInAs('User');
    const fixture = TestBed.createComponent(AppShellComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('لوحة الإدارة');

    await signInAs('Admin');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('لوحة الإدارة');
  });

  it('يبدّل المظهر عبر أزرار فاتح / داكن / تلقائي ويفتح قائمة المزيد للهاتف', async () => {
    await signInAs('User');
    const fixture = TestBed.createComponent(AppShellComponent);
    fixture.detectChanges();

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const darkButton = buttons.find((b) => b.textContent?.trim() === 'داكن');
    darkButton?.click();
    fixture.detectChanges();

    expect(themeService.preference()).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const moreButton = fixture.nativeElement.querySelector(
      'button[aria-label="المزيد من الأقسام"]',
    ) as HTMLButtonElement;
    moreButton.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('يسجّل الخروج عبر AuthService ويحوّل المستخدم إلى /login', async () => {
    await signInAs('User');
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(AppShellComponent);
    fixture.detectChanges();

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const logoutButton = buttons.find((b) => b.textContent?.includes('تسجيل الخروج'));
    logoutButton?.click();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/logout`);
    expect(req.request.method).toBe('POST');
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(authService.isAuthenticated()).toBe(false);
    expect(navigateSpy).toHaveBeenCalledWith('/login');
  });
});