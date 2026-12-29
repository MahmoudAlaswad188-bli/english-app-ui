import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { UserProfileDto } from '../../../../core/models/auth.models';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { TokenStorageService } from '../../../../core/services/token-storage.service';
import { NotificationsService } from '../../services/notifications.service';
import { SettingsComponent } from './settings.component';

const SAMPLE_PROFILE: UserProfileDto = {
  id: 'user-1',
  fullName: 'متعلم تجريبي',
  email: 'learner@example.com',
  role: 'User',
  preferredAccent: 'en-GB',
  timeZoneId: 'Asia/Damascus',
  dailyReviewTarget: 20,
  currentStreakDays: 5,
  lastPracticeDateLocal: '2026-12-21',
};

describe('SettingsComponent', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;
  let tokenStorage: TokenStorageService;
  let toastService: ToastService;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: NotificationsService,
          useValue: {
            getSettings: () =>
              of({
                isPushConfigured: true,
                vapidPublicKey: 'test-public-key',
                reminderEnabled: false,
                reminderLocalTime: '20:00',
                timeZoneId: 'Asia/Damascus',
                registeredDevicesCount: 0,
                lastReminderSentDateLocal: null,
              }),
          },
        },
      ],
    });

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    tokenStorage = TestBed.inject(TokenStorageService);
    toastService = TestBed.inject(ToastService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    try {
      httpMock.verify();
    } finally {
      localStorage.clear();
      TestBed.resetTestingModule();
    }
  });

  it('يجلب بيانات الحساب عبر /api/auth/me ويحدّث التفضيلات عبر PATCH /api/auth/preferences', () => {
    const fixture = TestBed.createComponent(SettingsComponent);
    fixture.detectChanges();

    const meReq = httpMock.expectOne(`${environment.apiBaseUrl}/auth/me`);
    expect(meReq.request.method).toBe('GET');
    meReq.flush(SAMPLE_PROFILE);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('متعلم تجريبي');
    expect(fixture.nativeElement.textContent).toContain('سلسلة 5 يوم');

    // تعديل الهدف اليومي إلى 35 ثم إرسال النموذج
    const targetInput = fixture.nativeElement.querySelector(
      'input[type="number"]',
    ) as HTMLInputElement;
    targetInput.value = '35';
    targetInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

    const patchReq = httpMock.expectOne(`${environment.apiBaseUrl}/auth/preferences`);
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({
      preferredAccent: 'en-GB',
      timeZoneId: 'Asia/Damascus',
      dailyReviewTarget: 35,
    });

    patchReq.flush({ ...SAMPLE_PROFILE, dailyReviewTarget: 35 });
    fixture.detectChanges();

    expect(authService.user()?.dailyReviewTarget).toBe(35);
    expect(toastService.toasts().some((t) => t.tone === 'success')).toBe(true);
  });

  it('يمنع إرسال هدف يومي خارج المجال (1..500) ويعرض رسالة خطأ بجانب الحقل', () => {
    const fixture = TestBed.createComponent(SettingsComponent);
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiBaseUrl}/auth/me`).flush(SAMPLE_PROFILE);
    fixture.detectChanges();

    const targetInput = fixture.nativeElement.querySelector(
      'input[type="number"]',
    ) as HTMLInputElement;
    targetInput.value = '600';
    targetInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    httpMock.expectNone(`${environment.apiBaseUrl}/auth/preferences`);
    expect(fixture.nativeElement.textContent).toContain('يجب أن يكون الهدف اليومي بين 1 و500.');
  });

  it('يطلب تأكيداً قبل استدعاء /api/auth/logout-all ويحوّل إلى /login بعد التأكيد', () => {
    tokenStorage.saveRefreshToken('active-refresh-token');
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(SettingsComponent);
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiBaseUrl}/auth/me`).flush(SAMPLE_PROFILE);
    fixture.detectChanges();

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    );
    const logoutAllTrigger = buttons.find((b) =>
      b.textContent?.includes('تسجيل الخروج من جميع الأجهزة'),
    );
    logoutAllTrigger?.click();
    fixture.detectChanges();

    // لا يُرسل الطلب قبل التأكيد في النافذة الحوارية
    httpMock.expectNone(`${environment.apiBaseUrl}/auth/logout-all`);
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();

    const dialogButtons = Array.from(
      fixture.nativeElement.querySelectorAll('[role="dialog"] button') as NodeListOf<HTMLButtonElement>,
    );
    const confirmBtn = dialogButtons.find((b) => b.textContent?.includes('إنهاء جميع الجلسات'));
    confirmBtn?.click();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/logout-all`);
    expect(req.request.method).toBe('POST');
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(tokenStorage.getRefreshToken()).toBeNull();
    expect(navigateSpy).toHaveBeenCalledWith('/login');
  });
});