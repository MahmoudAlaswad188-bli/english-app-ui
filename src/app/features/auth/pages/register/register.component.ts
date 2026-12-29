import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { parseHttpError } from '../../../../core/models/api-error.model';
import { ACCENT_OPTIONS, PreferredAccent } from '../../../../core/models/enums';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { UiCardComponent } from '../../../../shared/components/ui-card/ui-card.component';
import { UiInputComponent } from '../../../../shared/components/ui-input/ui-input.component';
import { UiPrimaryButtonComponent } from '../../../../shared/components/ui-primary-button/ui-primary-button.component';
import { UiSelectComponent } from '../../../../shared/components/ui-select/ui-select.component';

function passwordsMatchValidator(group: AbstractControl): ValidationErrors | null {
  const password = group.get('password')?.value as string | undefined;
  const confirmPassword = group.get('confirmPassword')?.value as string | undefined;
  if (!password || !confirmPassword) {
    return null;
  }
  return password === confirmPassword ? null : { passwordMismatch: true };
}

@Component({
  selector: 'app-register',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    UiCardComponent,
    UiInputComponent,
    UiSelectComponent,
    UiPrimaryButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="flex min-h-screen items-center justify-center px-4 py-10">
      <div class="w-full max-w-md space-y-6">
        <header class="space-y-2 text-center">
          <div
            class="mx-auto flex size-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200"
            aria-hidden="true"
          >
            <svg class="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
              <path stroke-linecap="round" stroke-linejoin="round" d="M18 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zM3 19.235v-.11a6.375 6.375 0 0112.75 0v.109A12.318 12.318 0 019.374 21c-2.331 0-4.512-.645-6.374-1.766z" />
            </svg>
          </div>
          <h1 class="text-2xl font-bold text-stone-900 dark:text-stone-100">
            إنشاء حساب جديد
          </h1>
          <p class="text-sm text-stone-600 dark:text-stone-300">
            ابدأ ببناء خزنة مفرداتك وقواعدك الإنجليزية بخطوات هادئة
          </p>
        </header>

        <app-card padding="lg">
          <form [formGroup]="form" (ngSubmit)="onSubmit()" novalidate class="space-y-5">
            @if (serverError()) {
              <div
                role="alert"
                class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-relaxed text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
              >
                <p>{{ serverError() }}</p>
                @if (retryCountdown() > 0) {
                  <p class="mt-1 font-medium tabular-nums">
                    يمكنك المحاولة مجدداً خلال {{ retryCountdown() }} ثانية.
                  </p>
                }
              </div>
            }

            <app-input
              formControlName="fullName"
              label="الاسم الكامل"
              autocomplete="name"
              placeholder="مثال: أحمد علي"
              [required]="true"
              [error]="fullNameError()"
            />

            <app-input
              formControlName="email"
              label="البريد الإلكتروني"
              type="email"
              dir="ltr"
              autocomplete="email"
              placeholder="name@example.com"
              [required]="true"
              [error]="emailError()"
            />

            <app-input
              formControlName="password"
              label="كلمة المرور"
              type="password"
              dir="ltr"
              autocomplete="new-password"
              placeholder="8 أحرف على الأقل"
              hint="يفضّل استخدام 8 أحرف على الأقل مع أرقام وحروف متنوعة."
              [required]="true"
              [error]="passwordError()"
            />

            <app-input
              formControlName="confirmPassword"
              label="تأكيد كلمة المرور"
              type="password"
              dir="ltr"
              autocomplete="new-password"
              placeholder="أعد كتابة كلمة المرور"
              [required]="true"
              [error]="confirmPasswordError()"
            />

            <!-- التدرج في إظهار التفاصيل: إخفاء تفضيلات اللهجة والمنطقة الزمنية داخل قسم اختياري -->
            <details class="rounded-xl border border-stone-200 bg-stone-50/70 px-4 py-3 dark:border-stone-800 dark:bg-stone-950/60">
              <summary class="cursor-pointer select-none text-sm font-medium text-stone-700 dark:text-stone-200">
                تفضيلات التعلّم (اختياري)
              </summary>
              <div class="mt-4 space-y-4">
                <app-select
                  formControlName="preferredAccent"
                  label="اللهجة المفضلة للنطق"
                  [options]="accentOptions"
                />
                <p class="text-xs text-stone-600 dark:text-stone-300">
                  المنطقة الزمنية المكتشفة تلقائياً:
                  <bdi class="en-text ms-1 font-medium text-stone-800 dark:text-stone-200">
                    {{ detectedTimeZone }}
                  </bdi>
                </p>
              </div>
            </details>

            <app-primary-button
              type="submit"
              [fullWidth]="true"
              [loading]="isSubmitting()"
              [disabled]="retryCountdown() > 0"
            >
              @if (retryCountdown() > 0) {
                انتظر {{ retryCountdown() }} ثانية
              } @else {
                إنشاء الحساب
              }
            </app-primary-button>
          </form>
        </app-card>

        <p class="text-center text-sm text-stone-600 dark:text-stone-300">
          لديك حساب بالفعل؟
          <a
            routerLink="/login"
            class="ms-1 font-semibold text-teal-700 underline-offset-4 hover:underline dark:text-teal-300"
          >
            تسجيل الدخول
          </a>
        </p>
      </div>
    </main>
  `,
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly accentOptions = ACCENT_OPTIONS;
  protected readonly detectedTimeZone = this.detectTimeZone();

  protected readonly form = this.fb.nonNullable.group(
    {
      fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]],
      preferredAccent: ['en-GB' as PreferredAccent],
    },
    { validators: passwordsMatchValidator },
  );

  protected readonly submitted = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly retryCountdown = signal(0);

  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearCountdown());
  }

  protected readonly fullNameError = computed<string | null>(() => {
    const control = this.form.controls.fullName;
    if (!this.submitted() && !control.touched) return null;
    if (control.hasError('required')) return 'يرجى إدخال الاسم الكامل.';
    if (control.hasError('minlength')) return 'يجب أن لا يقل الاسم عن حرفين.';
    return null;
  });

  protected readonly emailError = computed<string | null>(() => {
    const control = this.form.controls.email;
    if (!this.submitted() && !control.touched) return null;
    if (control.hasError('required')) return 'يرجى إدخال البريد الإلكتروني.';
    if (control.hasError('email')) return 'صيغة البريد الإلكتروني غير صحيحة.';
    return null;
  });

  protected readonly passwordError = computed<string | null>(() => {
    const control = this.form.controls.password;
    if (!this.submitted() && !control.touched) return null;
    if (control.hasError('required')) return 'يرجى إدخال كلمة المرور.';
    if (control.hasError('minlength')) return 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.';
    return null;
  });

  protected readonly confirmPasswordError = computed<string | null>(() => {
    const control = this.form.controls.confirmPassword;
    if (!this.submitted() && !control.touched) return null;
    if (control.hasError('required')) return 'يرجى تأكيد كلمة المرور.';
    if (this.form.hasError('passwordMismatch')) return 'كلمتا المرور غير متطابقتين.';
    return null;
  });

  protected onSubmit(): void {
    this.submitted.set(true);
    this.serverError.set(null);

    if (this.form.invalid || this.isSubmitting() || this.retryCountdown() > 0) {
      this.form.markAllAsTouched();
      return;
    }

    const { fullName, email, password, preferredAccent } = this.form.getRawValue();
    this.isSubmitting.set(true);

    this.authService
      .register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        preferredAccent,
        timeZoneId: this.detectedTimeZone,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        next: () => {
          this.clearCountdown();
          this.toastService.success('تم إنشاء حسابك بنجاح، أهلاً بك!');
          void this.router.navigateByUrl('/dashboard');
        },
        error: (error: unknown) => {
          const parsed = parseHttpError(error);
          this.serverError.set(parsed.message);

          if (parsed.isRateLimited) {
            this.startCountdown(parsed.retryAfterSeconds ?? 30);
          }
        },
      });
  }

  private detectTimeZone(): string {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }

  private startCountdown(seconds: number): void {
    this.clearCountdown();
    const initial = Math.max(1, Math.ceil(seconds));
    this.retryCountdown.set(initial);

    this.countdownTimer = setInterval(() => {
      const next = this.retryCountdown() - 1;
      if (next <= 0) {
        this.clearCountdown();
      } else {
        this.retryCountdown.set(next);
      }
    }, 1000);
  }

  private clearCountdown(): void {
    if (this.countdownTimer !== null) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    this.retryCountdown.set(0);
  }
}