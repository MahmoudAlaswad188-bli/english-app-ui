import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  NotificationSettingsDto,
  PushSubscriptionRequestDto,
  SendTestNotificationResultDto,
  UnsubscribePushRequestDto,
  UpdateReminderSettingsRequestDto,
} from '../models/notifications.models';

@Injectable({
  providedIn: 'root',
})
export class NotificationsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/notifications`;

  getSettings(): Observable<NotificationSettingsDto> {
    return this.http.get<NotificationSettingsDto>(`${this.baseUrl}/settings`);
  }

  updateSettings(payload: UpdateReminderSettingsRequestDto): Observable<NotificationSettingsDto> {
    return this.http.put<NotificationSettingsDto>(`${this.baseUrl}/settings`, payload);
  }

  subscribe(payload: PushSubscriptionRequestDto): Observable<NotificationSettingsDto> {
    return this.http.post<NotificationSettingsDto>(`${this.baseUrl}/subscriptions`, payload);
  }

  unsubscribe(payload: UnsubscribePushRequestDto): Observable<NotificationSettingsDto> {
    return this.http.post<NotificationSettingsDto>(
      `${this.baseUrl}/subscriptions/unsubscribe`,
      payload,
    );
  }

  sendTestNotification(): Observable<SendTestNotificationResultDto> {
    return this.http.post<SendTestNotificationResultDto>(`${this.baseUrl}/test`, {});
  }
}