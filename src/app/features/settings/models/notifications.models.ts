export interface NotificationSettingsDto {
  readonly isPushConfigured: boolean;
  readonly vapidPublicKey: string | null;
  readonly reminderEnabled: boolean;
  readonly reminderLocalTime: string | null;
  readonly timeZoneId: string;
  readonly registeredDevicesCount: number;
  readonly lastReminderSentDateLocal: string | null;
}

export interface UpdateReminderSettingsRequestDto {
  readonly reminderEnabled: boolean;
  readonly reminderLocalTime: string | null;
}

export interface PushSubscriptionRequestDto {
  readonly endpoint: string;
  readonly p256dh: string;
  readonly auth: string;
  readonly userAgent?: string | null;
}

export interface UnsubscribePushRequestDto {
  readonly endpoint: string;
}

export interface SendTestNotificationResultDto {
  readonly sentCount: number;
  readonly removedExpiredCount: number;
}