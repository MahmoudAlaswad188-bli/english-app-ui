import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import {
  NotificationSettingsDto,
  SendTestNotificationResultDto,
} from '../models/notifications.models';
import { NotificationsService } from './notifications.service';

const SAMPLE_SETTINGS: NotificationSettingsDto = {
  isPushConfigured: true,
  vapidPublicKey: 'test-public-key',
  reminderEnabled: true,
  reminderLocalTime: '20:30',
  timeZoneId: 'Asia/Damascus',
  registeredDevicesCount: 1,
  lastReminderSentDateLocal: null,
};

describe('NotificationsService', () => {
  let service: NotificationsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(NotificationsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('يجلب ويحدّث إعدادات التذكير اليومي عبر GET وPUT /api/notifications/settings', async () => {
    const getPromise = firstValueFrom(service.getSettings());
    const getReq = httpMock.expectOne(`${environment.apiBaseUrl}/notifications/settings`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(SAMPLE_SETTINGS);

    const fetched = await getPromise;
    expect(fetched.reminderLocalTime).toBe('20:30');

    const putPromise = firstValueFrom(
      service.updateSettings({ reminderEnabled: true, reminderLocalTime: '21:00' }),
    );
    const putReq = httpMock.expectOne(`${environment.apiBaseUrl}/notifications/settings`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual({ reminderEnabled: true, reminderLocalTime: '21:00' });
    putReq.flush({ ...SAMPLE_SETTINGS, reminderLocalTime: '21:00' });

    const updated = await putPromise;
    expect(updated.reminderLocalTime).toBe('21:00');
  });

  it('يسجّل ويلغي اشتراك Web Push ويرسل إشعاراً تجريبياً', async () => {
    const subPromise = firstValueFrom(
      service.subscribe({
        endpoint: 'https://push.example.com/sub-1',
        p256dh: 'p256dh-key',
        auth: 'auth-key',
        userAgent: 'Edge',
      }),
    );
    const subReq = httpMock.expectOne(`${environment.apiBaseUrl}/notifications/subscriptions`);
    expect(subReq.request.method).toBe('POST');
    subReq.flush(SAMPLE_SETTINGS);
    await subPromise;

    const testPromise = firstValueFrom(service.sendTestNotification());
    const testReq = httpMock.expectOne(`${environment.apiBaseUrl}/notifications/test`);
    expect(testReq.request.method).toBe('POST');
    const testRes: SendTestNotificationResultDto = { sentCount: 1, removedExpiredCount: 0 };
    testReq.flush(testRes);
    expect((await testPromise).sentCount).toBe(1);

    const unsubPromise = firstValueFrom(
      service.unsubscribe({ endpoint: 'https://push.example.com/sub-1' }),
    );
    const unsubReq = httpMock.expectOne(
      `${environment.apiBaseUrl}/notifications/subscriptions/unsubscribe`,
    );
    expect(unsubReq.request.method).toBe('POST');
    expect(unsubReq.request.body).toEqual({ endpoint: 'https://push.example.com/sub-1' });
    unsubReq.flush({ ...SAMPLE_SETTINGS, registeredDevicesCount: 0 });
    expect((await unsubPromise).registeredDevicesCount).toBe(0);
  });
});