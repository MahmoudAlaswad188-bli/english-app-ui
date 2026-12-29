import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService, ToastTone } from '../../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="pointer-events-none fixed inset-x-4 top-4 z-50 flex flex-col items-stretch gap-2.5 sm:inset-x-auto sm:end-5 sm:top-5 sm:w-full sm:max-w-sm"
      aria-live="polite"
      aria-relevant="additions removals"
    >
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          [attr.role]="toast.tone === 'error' || toast.tone === 'warning' ? 'alert' : 'status'"
          [class]="containerClasses(toast.tone)"
        >
          <span class="mt-0.5 shrink-0" aria-hidden="true">
            @switch (toast.tone) {
              @case ('success') {
                <svg class="size-5 text-emerald-700 dark:text-emerald-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              }
              @case ('error') {
                <svg class="size-5 text-rose-700 dark:text-rose-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v4m0 4h.01M10.29 3.86l-7.5 13A1 1 0 003.65 18h16.7a1 1 0 00.86-1.5l-7.5-13a1 1 0 00-1.72 0z" />
                </svg>
              }
              @case ('warning') {
                <svg class="size-5 text-amber-600 dark:text-amber-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              }
              @default {
                <svg class="size-5 text-teal-700 dark:text-teal-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              }
            }
          </span>

          <p class="flex-1 text-sm font-medium leading-relaxed text-stone-900 dark:text-stone-100">
            {{ toast.text }}
          </p>

          <button
            type="button"
            aria-label="إغلاق الإشعار"
            title="إغلاق الإشعار"
            class="-m-1.5 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-stone-500 transition-colors duration-150 hover:bg-stone-100 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100"
            (click)="toastService.dismiss(toast.id)"
          >
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      }
    </div>
  `,
})
export class UiToastContainerComponent {
  protected readonly toastService = inject(ToastService);

  protected containerClasses(tone: ToastTone): string {
    const base =
      'pointer-events-auto flex items-start gap-3 rounded-2xl border bg-white p-4 shadow-md ' +
      'transition-all duration-150 dark:bg-stone-900';

    const borderByTone: Record<ToastTone, string> = {
      success: 'border-emerald-200 dark:border-emerald-900',
      error: 'border-rose-200 dark:border-rose-900',
      warning: 'border-amber-200 dark:border-amber-900',
      info: 'border-stone-200 dark:border-stone-800',
    };

    return `${base} ${borderByTone[tone]}`;
  }
}