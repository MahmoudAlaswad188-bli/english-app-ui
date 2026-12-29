import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { finalize, firstValueFrom } from 'rxjs';
import { parseHttpError } from '../../../../core/models/api-error.model';
import { ToastService } from '../../../../core/services/toast.service';
import { UiBadgeComponent } from '../../../../shared/components/ui-badge/ui-badge.component';
import { UiCardComponent } from '../../../../shared/components/ui-card/ui-card.component';
import { UiPrimaryButtonComponent } from '../../../../shared/components/ui-primary-button/ui-primary-button.component';
import { UiSecondaryButtonComponent } from '../../../../shared/components/ui-secondary-button/ui-secondary-button.component';
import { UiSkeletonComponent } from '../../../../shared/components/ui-skeleton/ui-skeleton.component';
import { NotificationSettingsDto } from '../../models/notifications.models';
import { NotificationsService } from '../../services/notifications.service';

const PUSH_SW_PATH = '/push-sw.js';

@Component({
  selector: 'app-reminder-settings-card',
  imports: [
    ReactiveFormsModule,
    UiCardComponent,
    UiBadgeComponent,
    UiPrimaryButtonComponent,
    UiSecondaryButtonComponent,
    UiSkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-card padding="lg">
      <div class="space-y-5">
        <!-- ترويسة القسم -->
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="space-y-1">
            <h2 class="text-lg font-bold text-stone-900 dark:text-stone-100">
              إشعارات التذكير اليومي
            </h2>
            <p class="text-sm text-stone-600 dark:text-stone-300">
              تلقّ إشعاراً ذكياً على الكمبيوتر أو اللابتوب في التوقيت المحلي الذي تختاره عندما يتبقى لديك بطاقات مستحقة.
            </p>
          </div>

          @if (settings(); as s) {
            <div class="flex flex-wrap items-center gap-1.5">
              <app-badge [tone]="isSubscribedOnThisDevice() ? 'success' : 'neutral'">
                {{ isSubscribedOnThisDevice() ? 'مفعّل على هذا الجهاز' : 'غير مفعّل على هذا الجهاز' }}
              </app-badge>
              <app-badge tone="primary">
                الأجهزة المسجّلة: {{ s.registeredDevicesCount }}
              </app-badge>
            </div>
          }
        </div>

        @if (isLoading()) {
          <div aria-busy="true" aria-label="جارٍ تحميل إعدادات الإشعارات">
            <app-skeleton variant="card" />
          </div>
        } @else if (loadError()) {
          <div
            role="alert"
            class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
          >
            <span>{{ loadError() }}</span>
            <app-secondary-button size="sm" (pressed)="loadSettings()">
              إعادة المحاولة
            </app-secondary-button>
          </div>
        } @else if (settings(); as s) {
          @if (!s.isPushConfigured) {
            <div
              role="alert"
              class="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
            >
              خدمة إشعارات Web Push غير مهيأة على الخادم حالياً (مفاتيح VAPID غير مضبوطة).
            </div>
          }

          @if (actionError()) {
            <div
              role="alert"
              class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
            >
              {{ actionError() }}
            </div>
          }

          <!-- القسم 1: اشتراك الجهاز/المتصفح الحالي -->
          <div class="space-y-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 dark:border-stone-800 dark:bg-stone-950/50">
            <div class="space-y-1">
              <p class="text-sm font-semibold text-stone-900 dark:text-stone-100">
                1. ربط هذا الجهاز بالإشعارات
              </p>
              <p class="text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                يمكنك تفعيل الإشعارات على أكثر من جهاز (مثل الكمبيوتر واللابتوب معاً) لتصلك التذكيرات حتى عند إغلاق التبويب.
              </p>
            </div>

            @if (!isPushSupported) {
              <p class="text-xs font-medium text-amber-800 dark:text-amber-300">
                هذا المتصفح لا يدعم إشعارات Web Push حالياً. جرّب استخدام Edge أو Chrome أو Firefox.
              </p>
            } @else if (permissionState() === 'denied') {
              <p class="text-xs font-medium text-rose-700 dark:text-rose-300">
                تم حظر الإشعارات لهذا الموقع في إعدادات المتصفح. افتح أيقونة القفل بجانب رابط الموقع واسمح بـ «الإشعارات» ثم أعد المحاولة.
              </p>
            }

            <div class="flex flex-wrap items-center gap-2.5 pt-1">
              @if (!isSubscribedOnThisDevice()) {
                <app-primary-button
                  size="sm"
                  [loading]="isTogglingSubscription()"
                  [disabled]="!isPushSupported || !s.isPushConfigured || permissionState() === 'denied'"
                  (pressed)="enableOnThisDevice()"
                >
                  تفعيل الإشعارات على هذا الجهاز
                </app-primary-button>
              } @else {
                <app-secondary-button
                  size="sm"
                  [disabled]="isTogglingSubscription()"
                  (pressed)="disableOnThisDevice()"
                >
                  إلغاء الاشتراك من هذا الجهاز
                </app-secondary-button>
              }

              <app-secondary-button
                size="sm"
                [disabled]="isSendingTest() || !s.isPushConfigured || s.registeredDevicesCount === 0"
                (pressed)="sendTestNotification()"
              >
                {{ isSendingTest() ? 'جارٍ الإرسال...' : 'إرسال إشعار تجريبي الآن' }}
              </app-secondary-button>
            </div>
          </div>

          <!-- القسم 2: تفعيل وتوقيت التذكير اليومي -->
          <form [formGroup]="scheduleForm" (ngSubmit)="saveSchedule()" novalidate class="space-y-4">
            <div class="space-y-3 rounded-2xl border border-stone-200 p-4 dark:border-stone-800">
              <p class="text-sm font-semibold text-stone-900 dark:text-stone-100">
                2. موعد التذكير اليومي الذكي
              </p>

              <label class="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-stone-800 dark:text-stone-200">
                <input
                  type="checkbox"
                  formControlName="reminderEnabled"
                  class="size-4 rounded border-stone-300 accent-teal-700"
                />
                <span>تفعيل التذكير اليومي التلقائي بالمراجعة</span>
              </label>

              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
                <div class="space-y-1.5">
                  <label
                    for="reminder-local-time"
                    class="block text-sm font-medium text-stone-800 dark:text-stone-200"
                  >
                    وقت التذكير المحلي
                  </label>
                  <input
                    id="reminder-local-time"
                    type="time"
                    dir="ltr"
                    formControlName="reminderLocalTime"
                    class="block min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 shadow-xs transition-colors focus:border-teal-600 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:focus:border-teal-400"
                  />
                  @if (timeError()) {
                    <p role="alert" class="text-xs font-medium text-rose-700 dark:text-rose-300">
                      {{ timeError() }}
                    </p>
                  }
                </div>

                <div class="space-y-1 text-xs text-stone-600 dark:text-stone-300">
                  <p>
                    المنطقة الزمنية المعتمدة:
                    <strong class="en-text font-semibold text-stone-900 dark:text-stone-100">
                      {{ s.timeZoneId }}
                    </strong>
                  </p>
                  <p>
                    يتخطى النظام إرسال التذكير تلقائياً في الأيام التي تُكمل فيها هدفك اليومي قبل هذا الموعد.
                  </p>
                </div>
              </div>
            </div>

            <div class="flex justify-end">
              <app-primary-button [loading]="isSavingSchedule()" (pressed)="saveSchedule()">
                حفظ إعدادات التذكير
              </app-primary-button>
            </div>
          </form>
        }
      </div>
    </app-card>
  `,
})
export class ReminderSettingsCardComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly notificationsService = inject(NotificationsService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isPushSupported =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  protected readonly settings = signal<NotificationSettingsDto | null>(null);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);

  protected readonly permissionState = signal<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default',
  );
  protected readonly isSubscribedOnThisDevice = signal<boolean>(false);
  protected readonly isTogglingSubscription = signal<boolean>(false);
  protected readonly isSendingTest = signal<boolean>(false);
  protected readonly isSavingSchedule = signal<boolean>(false);
  protected readonly scheduleSubmitted = signal<boolean>(false);

  protected readonly scheduleForm = this.fb.group({
    reminderEnabled: this.fb.nonNullable.control<boolean>(false),
    reminderLocalTime: this.fb.nonNullable.control<string>('20:00'),
  });
  private readonly formRevision = signal<number>(0);

  protected readonly timeError = computed<string | null>(() => {
    this.formRevision();
    const enabled = this.scheduleForm.controls.reminderEnabled.value;
    const time = this.scheduleForm.controls.reminderLocalTime.value.trim();
    if (!this.scheduleSubmitted()) return null;
    if (enabled && !time) {
      return 'يرجى اختيار وقت التذكير اليومي قبل التفعيل.';
    }
    return null;
  });

  constructor() {
    this.scheduleForm.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.formRevision.update((n) => n + 1);
    });
  }

  ngOnInit(): void {
    this.loadSettings();
    void this.syncBrowserSubscriptionState();
  }

  protected loadSettings(): void {
    this.isLoading.set(true);
    this.loadError.set(null);

    this.notificationsService
      .getSettings()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoading.set(false)),
      )
      .subscribe({
        next: (data) => {
          this.settings.set(data);
          this.scheduleForm.reset(
            {
              reminderEnabled: data.reminderEnabled,
              reminderLocalTime: data.reminderLocalTime ?? '20:00',
            },
            { emitEvent: false },
          );
          this.formRevision.update((n) => n + 1);
        },
        error: (error: unknown) => {
          this.loadError.set(parseHttpError(error).message);
        },
      });
  }

  protected async enableOnThisDevice(): Promise<void> {
    const current = this.settings();
    if (!this.isPushSupported || !current?.vapidPublicKey || this.isTogglingSubscription()) {
      return;
    }

    this.isTogglingSubscription.set(true);
    this.actionError.set(null);

    try {
      const permission = await Notification.requestPermission();
      this.permissionState.set(permission);

      if (permission !== 'granted') {
        this.actionError.set('لم يتم منح إذن الإشعارات من المتصفح.');
        return;
      }

      const registration = await this.getOrRegisterPushWorker();
      let subscription = await registration.pushManager.getSubscription();

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: this.urlBase64ToUint8Array(current.vapidPublicKey),
        });
      }

      const subJson = subscription.toJSON();
      const p256dh = subJson.keys?.['p256dh'];
      const auth = subJson.keys?.['auth'];

      if (!p256dh || !auth) {
        this.actionError.set('تعذّر قراءة مفاتيح اشتراك المتصفح. يرجى المحاولة مجدداً.');
        return;
      }

      const updated = await firstValueFrom(
        this.notificationsService.subscribe({
          endpoint: subscription.endpoint,
          p256dh,
          auth,
          userAgent: navigator.userAgent,
        }),
      );

      this.settings.set(updated);
      this.isSubscribedOnThisDevice.set(true);
      this.toastService.success('تم تفعيل الإشعارات على هذا الجهاز بنجاح.');
    } catch (error: unknown) {
      this.actionError.set(parseHttpError(error).message);
    } finally {
      this.isTogglingSubscription.set(false);
    }
  }

  protected async disableOnThisDevice(): Promise<void> {
    if (!this.isPushSupported || this.isTogglingSubscription()) {
      return;
    }

    this.isTogglingSubscription.set(true);
    this.actionError.set(null);

    try {
      const registration = await navigator.serviceWorker.getRegistration(PUSH_SW_PATH);
      const subscription = await registration?.pushManager.getSubscription();

      if (subscription) {
        const updated = await firstValueFrom(
          this.notificationsService.unsubscribe({ endpoint: subscription.endpoint }),
        );
        await subscription.unsubscribe();
        this.settings.set(updated);
      }

      this.isSubscribedOnThisDevice.set(false);
      this.toastService.info('تم إلغاء اشتراك الإشعارات على هذا الجهاز.');
    } catch (error: unknown) {
      this.actionError.set(parseHttpError(error).message);
    } finally {
      this.isTogglingSubscription.set(false);
    }
  }

  protected sendTestNotification(): void {
    if (this.isSendingTest()) return;

    this.isSendingTest.set(true);
    this.actionError.set(null);

    this.notificationsService
      .sendTestNotification()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSendingTest.set(false)),
      )
      .subscribe({
        next: (result) => {
          this.toastService.success(
            `تم إرسال الإشعار التجريبي بنجاح إلى ${result.sentCount} جهاز.`,
          );
          if (result.removedExpiredCount > 0) {
            this.loadSettings();
          }
        },
        error: (error: unknown) => {
          this.actionError.set(parseHttpError(error).message);
        },
      });
  }

  protected saveSchedule(): void {
    this.scheduleSubmitted.set(true);
    this.actionError.set(null);

    const raw = this.scheduleForm.getRawValue();
    const trimmedTime = raw.reminderLocalTime.trim();

    if (raw.reminderEnabled && !trimmedTime) {
      this.formRevision.update((n) => n + 1);
      return;
    }

    if (this.isSavingSchedule()) return;
    this.isSavingSchedule.set(true);

    this.notificationsService
      .updateSettings({
        reminderEnabled: raw.reminderEnabled,
        reminderLocalTime: trimmedTime || null,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSavingSchedule.set(false)),
      )
      .subscribe({
        next: (updated) => {
          this.settings.set(updated);
          this.scheduleForm.reset(
            {
              reminderEnabled: updated.reminderEnabled,
              reminderLocalTime: updated.reminderLocalTime ?? '20:00',
            },
            { emitEvent: false },
          );
          this.toastService.success('تم حفظ إعدادات التذكير اليومي بنجاح.');
        },
        error: (error: unknown) => {
          this.actionError.set(parseHttpError(error).message);
        },
      });
  }

  private async syncBrowserSubscriptionState(): Promise<void> {
    if (!this.isPushSupported) return;

    this.permissionState.set(Notification.permission);
    try {
      const registration = await navigator.serviceWorker.getRegistration(PUSH_SW_PATH);
      const subscription = await registration?.pushManager.getSubscription();
      this.isSubscribedOnThisDevice.set(Boolean(subscription));
    } catch {
      this.isSubscribedOnThisDevice.set(false);
    }
  }

  private async getOrRegisterPushWorker(): Promise<ServiceWorkerRegistration> {
    const registration = await navigator.serviceWorker.register(PUSH_SW_PATH, { scope: '/' });
    if (registration.active) {
      return registration;
    }

    const worker = registration.installing ?? registration.waiting;
    if (!worker) {
      return navigator.serviceWorker.ready;
    }

    await new Promise<void>((resolve) => {
      const onStateChange = (): void => {
        if (worker.state === 'activated' || worker.state === 'redundant') {
          worker.removeEventListener('statechange', onStateChange);
          resolve();
        }
      };
      worker.addEventListener('statechange', onStateChange);
    });

    return registration;
  }

  private urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    const buffer = new ArrayBuffer(rawData.length);
    const outputArray = new Uint8Array(buffer);

    for (let i = 0; i < rawData.length; i++) {
      outputArray[i] = rawData.charCodeAt(i);
    }

    return outputArray;
  }
}