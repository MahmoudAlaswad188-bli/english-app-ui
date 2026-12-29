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
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { parseHttpError } from '../../../../core/models/api-error.model';
import { UserProfileDto } from '../../../../core/models/auth.models';
import { ACCENT_OPTIONS, PreferredAccent } from '../../../../core/models/enums';
import { AuthService } from '../../../../core/services/auth.service';
import { ThemePreference, ThemeService } from '../../../../core/services/theme.service';
import { ToastService } from '../../../../core/services/toast.service';
import { UiBadgeComponent } from '../../../../shared/components/ui-badge/ui-badge.component';
import { UiCardComponent } from '../../../../shared/components/ui-card/ui-card.component';
import { UiConfirmationDialogComponent } from '../../../../shared/components/ui-confirmation-dialog/ui-confirmation-dialog.component';
import { UiInputComponent } from '../../../../shared/components/ui-input/ui-input.component';
import { UiPrimaryButtonComponent } from '../../../../shared/components/ui-primary-button/ui-primary-button.component';
import { UiSecondaryButtonComponent } from '../../../../shared/components/ui-secondary-button/ui-secondary-button.component';
import {
  UiSelectComponent,
  UiSelectOption,
} from '../../../../shared/components/ui-select/ui-select.component';
import { UiSkeletonComponent } from '../../../../shared/components/ui-skeleton/ui-skeleton.component';
import { ReminderSettingsCardComponent } from '../../components/reminder-settings-card/reminder-settings-card.component';

const FALLBACK_TIME_ZONES: readonly string[] = [
  'Asia/Damascus',
  'Asia/Amman',
  'Asia/Beirut',
  'Asia/Riyadh',
  'Asia/Dubai',
  'Asia/Baghdad',
  'Africa/Cairo',
  'Europe/Istanbul',
  'Europe/Vienna',
  'Europe/Berlin',
  'Europe/London',
  'America/New_York',
  'UTC',
];

function integerValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return Number.isInteger(Number(value)) ? null : { notInteger: true };
}

@Component({
  selector: 'app-settings',
  imports: [
    ReactiveFormsModule,
    UiCardComponent,
    UiBadgeComponent,
    UiInputComponent,
    UiSelectComponent,
    UiPrimaryButtonComponent,
    UiSecondaryButtonComponent,
    UiConfirmationDialogComponent,
    UiSkeletonComponent,
    ReminderSettingsCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto max-w-3xl space-y-6">
      <header class="space-y-1">
        <h1 class="text-2xl font-bold text-stone-900 dark:text-stone-100">
          الحساب والتفضيلات
        </h1>
        <p class="text-sm text-stone-600 dark:text-stone-300">
          اضبط هدفك اليومي، لهجة النطق، مظهر الواجهة، وإعدادات جلساتك النشطة
        </p>
      </header>

      @if (isInitialLoading()) {
        <div class="space-y-4" aria-busy="true" aria-label="جارٍ تحميل بيانات الحساب">
          <app-skeleton variant="card" />
          <app-skeleton variant="card" />
        </div>
      } @else if (loadError() && !profile()) {
        <app-card padding="lg">
          <div role="alert" class="flex flex-col items-center gap-4 py-4 text-center">
            <p class="text-sm text-rose-700 dark:text-rose-200">{{ loadError() }}</p>
            <app-primary-button (pressed)="refreshProfile()">
              إعادة المحاولة
            </app-primary-button>
          </div>
        </app-card>
      } @else {
        <!-- 1. ملخص الحساب -->
        @if (profile(); as user) {
          <app-card padding="md">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="truncate text-lg font-semibold text-stone-900 dark:text-stone-100">
                    {{ user.fullName }}
                  </h2>
                  <app-badge [tone]="user.role === 'Admin' ? 'primary' : 'neutral'">
                    {{ user.role === 'Admin' ? 'مدير النظام' : 'متعلم' }}
                  </app-badge>
                </div>
                <p class="en-text truncate text-sm text-stone-600 dark:text-stone-300">
                  {{ user.email }}
                </p>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <app-badge tone="highlight">
                  سلسلة {{ user.currentStreakDays }} يوم
                </app-badge>
                @if (user.lastPracticeDateLocal) {
                  <app-badge tone="neutral">
                    آخر تمرين:
                    <bdi class="en-text ms-1">{{ user.lastPracticeDateLocal }}</bdi>
                  </app-badge>
                }
              </div>
            </div>
          </app-card>
        }

        <!-- 2. تفضيلات التعلّم (PATCH /api/auth/preferences) -->
        <app-card padding="lg">
          <div class="space-y-5">
            <div class="space-y-1">
              <h2 class="text-lg font-semibold text-stone-900 dark:text-stone-100">
                تفضيلات التعلّم والمراجعة
              </h2>
              <p class="text-sm text-stone-600 dark:text-stone-300">
                تؤثر هذه الإعدادات على النطق الصوتي وحساب يومك المحلي وهدفك اليومي.
              </p>
            </div>

            <form [formGroup]="form" (ngSubmit)="savePreferences()" novalidate class="space-y-5">
              @if (saveError()) {
                <div
                  role="alert"
                  class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-relaxed text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
                >
                  {{ saveError() }}
                </div>
              }

              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <app-select
                  formControlName="preferredAccent"
                  label="اللهجة المفضلة للنطق"
                  [required]="true"
                  [options]="accentOptions"
                />

                <app-input
                  formControlName="dailyReviewTarget"
                  label="الهدف اليومي للمراجعة"
                  type="number"
                  dir="ltr"
                  inputMode="numeric"
                  [min]="1"
                  [max]="500"
                  [step]="1"
                  hint="عدد المراجعات المستهدف يومياً (من 1 إلى 500)."
                  [required]="true"
                  [error]="dailyTargetError()"
                />
              </div>

              <div class="space-y-2.5">
                <app-select
                  formControlName="timeZoneId"
                  label="المنطقة الزمنية"
                  placeholder="اختر المنطقة الزمنية"
                  [required]="true"
                  [options]="timeZoneOptions()"
                  [error]="timeZoneError()"
                />

                <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-300">
                  <span>
                    منطقة جهازك الحالية:
                    <bdi class="en-text ms-1 font-medium text-stone-800 dark:text-stone-200">
                      {{ detectedTimeZone }}
                    </bdi>
                  </span>
                  <button
                    type="button"
                    class="min-h-9 rounded-lg px-2.5 font-medium text-teal-700 transition-colors duration-150 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950"
                    (click)="useDetectedTimeZone()"
                  >
                    استخدام منطقة جهازي تلقائياً
                  </button>
                </div>
              </div>

              <div class="flex flex-col-reverse gap-2.5 border-t border-stone-200 pt-4 sm:flex-row sm:justify-end dark:border-stone-800">
                <app-secondary-button
                  [disabled]="isSaving() || !hasUnsavedChanges()"
                  (pressed)="resetForm()"
                >
                  إلغاء التعديلات
                </app-secondary-button>

                <app-primary-button
                  type="submit"
                  [loading]="isSaving()"
                  [disabled]="!hasUnsavedChanges()"
                >
                  حفظ التفضيلات
                </app-primary-button>
              </div>
            </form>
          </div>
        </app-card>

        <!-- 3. مظهر الواجهة (فاتح / داكن / تلقائي) -->
        <app-card padding="lg">
          <div class="space-y-4">
            <div class="space-y-1">
              <h2 class="text-lg font-semibold text-stone-900 dark:text-stone-100">
                مظهر الواجهة
              </h2>
              <p class="text-sm text-stone-600 dark:text-stone-300">
                اختر المظهر الأنسب لقراءتك أو دعه يتبع إعدادات نظام التشغيل تلقائياً.
              </p>
            </div>

            <div
              role="group"
              aria-label="تفضيل مظهر الواجهة"
              class="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
            >
              @for (option of themeChoices; track option.value) {
                <button
                  type="button"
                  [attr.aria-pressed]="themeService.preference() === option.value"
                  [class]="themeCardClasses(option.value)"
                  (click)="themeService.setPreference(option.value)"
                >
                  <span class="text-sm font-semibold">{{ option.label }}</span>
                  <span class="text-xs text-stone-600 dark:text-stone-300">
                    {{ option.description }}
                  </span>
                </button>
              }
            </div>
          </div>
        </app-card>

        <!-- 4. إشعارات التذكير اليومي -->
        <app-reminder-settings-card />

        <!-- 5. الجلسات والأمان -->
        <app-card padding="lg">
          <div class="space-y-4">
            <div class="space-y-1">
              <h2 class="text-lg font-semibold text-stone-900 dark:text-stone-100">
                إدارة الجلسات
              </h2>
              <p class="text-sm text-stone-600 dark:text-stone-300">
                يمكنك إنهاء جلستك على هذا المتصفح فقط أو إبطال جميع الجلسات المفتوحة على أجهزتك الأخرى.
              </p>
            </div>

            <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <app-secondary-button
                [loading]="isLoggingOut()"
                [disabled]="isLoggingOutAll()"
                (pressed)="logoutCurrentDevice()"
              >
                تسجيل الخروج من هذا الجهاز
              </app-secondary-button>

              <app-secondary-button
                tone="danger"
                [disabled]="isLoggingOut() || isLoggingOutAll()"
                (pressed)="confirmLogoutAllOpen.set(true)"
              >
                تسجيل الخروج من جميع الأجهزة
              </app-secondary-button>
            </div>
          </div>
        </app-card>
      }
    </section>

    <!-- تأكيد الإجراء الحساس: تسجيل الخروج من جميع الأجهزة -->
    <app-confirmation-dialog
      [open]="confirmLogoutAllOpen()"
      title="تسجيل الخروج من جميع الأجهزة"
      message="سيتم إبطال جميع جلساتك النشطة على هذا الجهاز وبقية الأجهزة الأخرى، وستحتاج إلى تسجيل الدخول مجدداً للمتابعة."
      confirmLabel="إنهاء جميع الجلسات"
      cancelLabel="تراجع"
      confirmVariant="danger"
      [loading]="isLoggingOutAll()"
      (confirmed)="confirmLogoutAll()"
      (cancelled)="confirmLogoutAllOpen.set(false)"
    />
  `,
})
export class SettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  protected readonly themeService = inject(ThemeService);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly accentOptions = ACCENT_OPTIONS;
  protected readonly detectedTimeZone = this.detectBrowserTimeZone();
  protected readonly profile = this.authService.user;

  protected readonly themeChoices: readonly {
    value: ThemePreference;
    label: string;
    description: string;
  }[] = [
    { value: 'light', label: 'فاتح', description: 'خلفية حجرية دافئة ومريحة نهاراً' },
    { value: 'dark', label: 'داكن', description: 'إضاءة هادئة ومناسبة للدراسة ليلاً' },
    { value: 'system', label: 'تلقائي', description: 'يتبع إعدادات جهازك تلقائياً' },
  ];

  protected readonly form = this.fb.group({
    preferredAccent: this.fb.nonNullable.control<PreferredAccent>('en-GB', [Validators.required]),
    timeZoneId: this.fb.nonNullable.control<string>(this.detectedTimeZone, [Validators.required]),
    dailyReviewTarget: this.fb.control<number | null>(20, [
      Validators.required,
      Validators.min(1),
      Validators.max(500),
      integerValidator,
    ]),
  });

  // عدّاد إشارة يتحدث مع أحداث النموذج لضمان تفاعل computed بسلاسة في Angular Zoneless
  private readonly formRevision = signal(0);
  protected readonly submitted = signal(false);
  protected readonly isInitialLoading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly isSaving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly isLoggingOut = signal(false);
  protected readonly isLoggingOutAll = signal(false);
  protected readonly confirmLogoutAllOpen = signal(false);

  protected readonly timeZoneOptions = computed<readonly UiSelectOption<string>[]>(() => {
    const zones = new Set<string>(this.getSupportedTimeZones());
    zones.add(this.detectedTimeZone);
    const userZone = this.profile()?.timeZoneId;
    if (userZone) {
      zones.add(userZone);
    }

    return Array.from(zones)
      .sort((a, b) => a.localeCompare(b))
      .map((zone) => ({ value: zone, label: zone }));
  });

  protected readonly hasUnsavedChanges = computed(() => {
    this.formRevision();
    const user = this.profile();
    if (!user) {
      return this.form.dirty;
    }

    const raw = this.form.getRawValue();
    return (
      raw.preferredAccent !== user.preferredAccent ||
      raw.timeZoneId !== user.timeZoneId ||
      raw.dailyReviewTarget !== user.dailyReviewTarget
    );
  });

  protected readonly dailyTargetError = computed<string | null>(() => {
    this.formRevision();
    const control = this.form.controls.dailyReviewTarget;
    if (!this.submitted() && !control.touched) return null;
    if (control.hasError('required')) return 'يرجى تحديد الهدف اليومي للمراجعة.';
    if (control.hasError('notInteger')) return 'يجب أن يكون الهدف اليومي عدداً صحيحاً.';
    if (control.hasError('min') || control.hasError('max')) {
      return 'يجب أن يكون الهدف اليومي بين 1 و500.';
    }
    return null;
  });

  protected readonly timeZoneError = computed<string | null>(() => {
    this.formRevision();
    const control = this.form.controls.timeZoneId;
    if (!this.submitted() && !control.touched) return null;
    if (control.hasError('required')) return 'يرجى اختيار المنطقة الزمنية.';
    return null;
  });

  constructor() {
    this.form.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.formRevision.update((n) => n + 1);
    });
  }

  ngOnInit(): void {
    const cachedProfile = this.profile();
    if (cachedProfile) {
      this.syncFormWithProfile(cachedProfile);
    }
    this.refreshProfile();
  }

  protected refreshProfile(): void {
    const hadProfile = this.profile() !== null;
    this.loadError.set(null);
    if (!hadProfile) {
      this.isInitialLoading.set(true);
    }

    this.authService
      .loadProfile()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isInitialLoading.set(false)),
      )
      .subscribe({
        next: (freshProfile) => {
          // عدم استبدال تعديلات المستخدم غير المحفوظة إذا بدأ بالكتابة قبل اكتمال الجلب
          if (!this.form.dirty) {
            this.syncFormWithProfile(freshProfile);
          }
        },
        error: (error: unknown) => {
          if (!hadProfile) {
            this.loadError.set(parseHttpError(error).message);
          }
        },
      });
  }

  protected useDetectedTimeZone(): void {
    this.form.controls.timeZoneId.setValue(this.detectedTimeZone);
    this.form.controls.timeZoneId.markAsDirty();
    this.form.controls.timeZoneId.markAsTouched();
  }

  protected resetForm(): void {
    const user = this.profile();
    if (!user) return;
    this.saveError.set(null);
    this.submitted.set(false);
    this.syncFormWithProfile(user);
  }

  protected savePreferences(): void {
    this.submitted.set(true);
    this.saveError.set(null);

    if (this.form.invalid || this.isSaving()) {
      this.form.markAllAsTouched();
      this.formRevision.update((n) => n + 1);
      return;
    }

    const raw = this.form.getRawValue();
    if (raw.dailyReviewTarget === null) {
      return;
    }

    this.isSaving.set(true);

    this.authService
      .updatePreferences({
        preferredAccent: raw.preferredAccent,
        timeZoneId: raw.timeZoneId.trim(),
        dailyReviewTarget: raw.dailyReviewTarget,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSaving.set(false)),
      )
      .subscribe({
        next: (updatedProfile) => {
          this.submitted.set(false);
          this.syncFormWithProfile(updatedProfile);
          this.toastService.success('تم حفظ تفضيلاتك بنجاح.');
        },
        error: (error: unknown) => {
          this.saveError.set(parseHttpError(error).message);
        },
      });
  }

  protected logoutCurrentDevice(): void {
    if (this.isLoggingOut() || this.isLoggingOutAll()) return;

    this.isLoggingOut.set(true);
    this.authService
      .logout()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoggingOut.set(false)),
      )
      .subscribe({
        next: () => {
          this.toastService.info('تم تسجيل الخروج من هذا الجهاز.');
          void this.router.navigateByUrl('/login');
        },
      });
  }

  protected confirmLogoutAll(): void {
    if (this.isLoggingOutAll()) return;

    this.isLoggingOutAll.set(true);
    this.authService
      .logoutAll()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isLoggingOutAll.set(false);
          this.confirmLogoutAllOpen.set(false);
        }),
      )
      .subscribe({
        next: () => {
          this.toastService.info('تم تسجيل الخروج من جميع الأجهزة بنجاح.');
          void this.router.navigateByUrl('/login');
        },
      });
  }

  protected themeCardClasses(value: ThemePreference): string {
    const active = this.themeService.preference() === value;
    const base =
      'flex min-h-11 flex-col items-start gap-1 rounded-xl border p-3.5 text-start ' +
      'transition-colors duration-150 cursor-pointer';

    return active
      ? `${base} border-teal-600 bg-teal-50/70 text-teal-900 dark:border-teal-400 dark:bg-teal-950/70 dark:text-teal-100`
      : `${base} border-stone-200 bg-white text-stone-900 hover:border-stone-300 hover:bg-stone-50 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-100 dark:hover:border-stone-700 dark:hover:bg-stone-800/70`;
  }

  private syncFormWithProfile(profile: UserProfileDto): void {
    this.form.reset(
      {
        preferredAccent: profile.preferredAccent,
        timeZoneId: profile.timeZoneId,
        dailyReviewTarget: profile.dailyReviewTarget,
      },
      { emitEvent: false },
    );
    this.formRevision.update((n) => n + 1);
  }

  private detectBrowserTimeZone(): string {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }

  private getSupportedTimeZones(): readonly string[] {
    try {
      const intlWithSupported = Intl as typeof Intl & {
        supportedValuesOf?: (key: string) => string[];
      };
      if (typeof intlWithSupported.supportedValuesOf === 'function') {
        const list = intlWithSupported.supportedValuesOf('timeZone');
        if (list.length > 0) {
          return list;
        }
      }
    } catch {
      // الاعتماد على القائمة الاحتياطية عند عدم دعم المتصفح
    }
    return FALLBACK_TIME_ZONES;
  }
}