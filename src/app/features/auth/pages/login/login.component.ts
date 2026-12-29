import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { parseHttpError } from '../../../../core/models/api-error.model';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { UiCardComponent } from '../../../../shared/components/ui-card/ui-card.component';
import { UiInputComponent } from '../../../../shared/components/ui-input/ui-input.component';
import { UiPrimaryButtonComponent } from '../../../../shared/components/ui-primary-button/ui-primary-button.component';

@Component({
  selector: 'app-login',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    UiCardComponent,
    UiInputComponent,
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
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
            </svg>
          </div>
          <h1 class="text-2xl font-bold text-stone-900 dark:text-stone-100">
            تسجيل الدخول
          </h1>
          <p class="text-sm text-stone-600 dark:text-stone-300">
            مساعدي الشخصي في تعلم اللغة الإنجليزية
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
              autocomplete="current-password"
              placeholder="••••••••"
              [required]="true"
              [error]="passwordError()"
            />

            <app-primary-button
              type="submit"
              [fullWidth]="true"
              [loading]="isSubmitting()"
              [disabled]="retryCountdown() > 0"
            >
              @if (retryCountdown() > 0) {
                انتظر {{ retryCountdown() }} ثانية
              } @else {
                دخول
              }
            </app-primary-button>
          </form>
        </app-card>

        <p class="text-center text-sm text-stone-600 dark:text-stone-300">
          ليس لديك حساب بعد؟
          <a
            routerLink="/register"
            class="ms-1 font-semibold text-teal-700 underline-offset-4 hover:underline dark:text-teal-300"
          >
            إنشاء حساب جديد
          </a>
        </p>
      </div>
    </main>
  `,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected readonly submitted = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly retryCountdown = signal(0);

  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearCountdown());
  }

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
    return null;
  });

  protected onSubmit(): void {
    this.submitted.set(true);
    this.serverError.set(null);

    if (this.form.invalid || this.isSubmitting() || this.retryCountdown() > 0) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, password } = this.form.getRawValue();
    this.isSubmitting.set(true);

    this.authService
      .login({
        email: email.trim(),
        password,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        next: () => {
          this.clearCountdown();
          this.toastService.success('أهلاً بعودتك!');
          void this.router.navigateByUrl(this.resolveReturnUrl());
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

  private resolveReturnUrl(): string {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    // قبول المسارات الداخلية فقط لتجنب إعادة التوجيه المفتوحة
    if (returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//')) {
      return returnUrl;
    }
    return '/dashboard';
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