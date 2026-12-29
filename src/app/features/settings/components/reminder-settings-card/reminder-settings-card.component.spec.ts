import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { NotificationSettingsDto } from '../../models/notifications.models';
import { ReminderSettingsCardComponent } from './reminder-settings-card.component';

const INITIAL_SETTINGS: NotificationSettingsDto = {
  isPushConfigured: true,
  vapidPublicKey: 'vapid-pub-key',
  reminderEnabled: false,
  reminderLocalTime: '20:00',
  timeZoneId: 'Asia/Damascus',
  registeredDevicesCount: 1,
  lastReminderSentDateLocal: null,
};

function findButtonByText(root: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find((btn) =>
    btn.textContent?.includes(text),
  );
}

describe('ReminderSettingsCardComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ReminderSettingsCardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('يعرض الإعدادات المحمّلة ويحفظ تفعيل التذكير وتوقيته عبر PUT /api/notifications/settings', () => {
    const fixture = TestBed.createComponent(ReminderSettingsCardComponent);
    fixture.detectChanges();

    httpMock
      .expectOne(`${environment.apiBaseUrl}/notifications/settings`)
      .flush(INITIAL_SETTINGS);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Asia/Damascus');
    expect(fixture.nativeElement.textContent).toContain('الأجهزة المسجّلة: 1');

    const checkbox = fixture.nativeElement.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    checkbox.click();

    const timeInput = fixture.nativeElement.querySelector(
      'input[type="time"]',
    ) as HTMLInputElement;
    timeInput.value = '21:15';
    timeInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حفظ إعدادات التذكير')?.click();

    const putReq = httpMock.expectOne(`${environment.apiBaseUrl}/notifications/settings`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual({
      reminderEnabled: true,
      reminderLocalTime: '21:15',
    });

    putReq.flush({ ...INITIAL_SETTINGS, reminderEnabled: true, reminderLocalTime: '21:15' });
    fixture.detectChanges();

    expect(checkbox.checked).toBe(true);
  });

  it('يمنع الحفظ ويظهر تنبيهاً إذا فُعّل التذكير بدون تحديد وقت', () => {
    const fixture = TestBed.createComponent(ReminderSettingsCardComponent);
    fixture.detectChanges();

    httpMock
      .expectOne(`${environment.apiBaseUrl}/notifications/settings`)
      .flush(INITIAL_SETTINGS);
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    checkbox.click();

    const timeInput = fixture.nativeElement.querySelector(
      'input[type="time"]',
    ) as HTMLInputElement;
    timeInput.value = '';
    timeInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حفظ إعدادات التذكير')?.click();
    fixture.detectChanges();

    httpMock.expectNone(`${environment.apiBaseUrl}/notifications/settings`);
    expect(fixture.nativeElement.textContent).toContain('يرجى اختيار وقت التذكير اليومي قبل التفعيل.');
  });

  it('يرسل إشعاراً تجريبياً عبر POST /api/notifications/test عند وجود جهاز مسجّل', () => {
    const fixture = TestBed.createComponent(ReminderSettingsCardComponent);
    fixture.detectChanges();

    httpMock
      .expectOne(`${environment.apiBaseUrl}/notifications/settings`)
      .flush(INITIAL_SETTINGS);
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'إرسال إشعار تجريبي الآن')?.click();

    const testReq = httpMock.expectOne(`${environment.apiBaseUrl}/notifications/test`);
    expect(testReq.request.method).toBe('POST');
    testReq.flush({ sentCount: 1, removedExpiredCount: 0 });
  });
});