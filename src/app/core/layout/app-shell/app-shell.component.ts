import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { finalize } from 'rxjs';
import { UiBadgeComponent } from '../../../shared/components/ui-badge/ui-badge.component';
import { UiIconButtonComponent } from '../../../shared/components/ui-icon-button/ui-icon-button.component';
import { UiNavigationItemComponent } from '../../../shared/components/ui-navigation-item/ui-navigation-item.component';
import { AuthService } from '../../services/auth.service';
import { ThemePreference, ThemeService } from '../../services/theme.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    UiNavigationItemComponent,
    UiIconButtonComponent,
    UiBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closeOverlays()',
  },
  template: `
    <div class="flex min-h-screen bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <!-- خلفية معتمة للقائمة المنزلقة على التابلت والهاتف -->
      @if (mobileDrawerOpen()) {
        <div
          class="fixed inset-0 z-30 bg-stone-950/45 transition-opacity duration-300 lg:hidden dark:bg-black/65"
          aria-hidden="true"
          (click)="mobileDrawerOpen.set(false)"
        ></div>
      }

      <!-- القائمة الجانبية: تنسدل بانسيابية بعرض w-64 <-> 0 على الكمبيوتر، وتنزلق على التابلت -->
      <aside
        aria-label="التنقل الرئيسي"
        [class]="sidebarClasses()"
      >
        <!-- حاوية داخلية ثابتة العرض تمنع التفاف النصوص وتنسحب بهدوء نحو الحافة اليمنى -->
        <div [class]="sidebarInnerClasses()">
          <div class="flex h-16 shrink-0 items-center justify-between border-b border-stone-200 px-4 dark:border-stone-800">
            <a
              routerLink="/dashboard"
              class="flex items-center gap-2.5 rounded-xl py-1 text-start"
              (click)="mobileDrawerOpen.set(false)"
            >
              <img
                src="/icons/icon-192.png"
                alt=""
                width="36"
                height="36"
                class="size-9 shrink-0 rounded-xl object-cover shadow-xs ring-1 ring-black/5 dark:ring-white/10"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <p class="truncate text-sm font-bold text-stone-900 dark:text-stone-100">
                  مساعدي الشخصي
                </p>
                <p class="truncate text-xs text-stone-600 dark:text-stone-300">
                  لتعلم الإنجليزية
                </p>
              </div>
            </a>

            <app-icon-button
              ariaLabel="إغلاق القائمة الجانبية"
              class="lg:hidden"
              (pressed)="mobileDrawerOpen.set(false)"
            >
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </app-icon-button>
          </div>

          <nav class="flex-1 space-y-1 overflow-y-auto p-3" (click)="mobileDrawerOpen.set(false)">
            <app-navigation-item route="/dashboard" label="الرئيسية" [exact]="true">
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
            </app-navigation-item>

            <app-navigation-item route="/practice" label="المراجعة اليومية">
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6l4 2m6-2a10 10 0 11-20 0 10 10 0 0120 0z" />
              </svg>
            </app-navigation-item>

            <app-navigation-item route="/vocabulary" label="خزنة المفردات">
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
              </svg>
            </app-navigation-item>

            <app-navigation-item route="/grammar" label="بوابة القواعد">
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </app-navigation-item>

            <app-navigation-item route="/sources" label="المصادر والمكتبة">
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
            </app-navigation-item>

            <app-navigation-item route="/recordings" label="مختبر النطق">
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
              </svg>
            </app-navigation-item>

            <div class="my-3 border-t border-stone-200 dark:border-stone-800"></div>

            <app-navigation-item route="/settings" label="الحساب والتفضيلات">
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </app-navigation-item>

            @if (authService.isAdmin()) {
              <app-navigation-item route="/admin" label="لوحة الإدارة">
                <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                </svg>
              </app-navigation-item>
            }
          </nav>

          <!-- تذييل القائمة الجانبية: معلومات المستخدم وتسجيل الخروج -->
          <div class="shrink-0 border-t border-stone-200 p-3 dark:border-stone-800">
            <div class="mb-2.5 flex items-center justify-between gap-2 px-2">
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-stone-900 dark:text-stone-100">
                  {{ userName() }}
                </p>
                <p class="en-text truncate text-xs text-stone-600 dark:text-stone-300">
                  {{ authService.user()?.email }}
                </p>
              </div>
              @if (authService.isAdmin()) {
                <app-badge tone="primary">مدير</app-badge>
              }
            </div>

            <button
              type="button"
              [disabled]="isLoggingOut()"
              class="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-start text-sm font-medium text-rose-700 transition-colors duration-150 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-300 dark:hover:bg-rose-950"
              (click)="logout()"
            >
              <svg class="size-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
              </svg>
              <span>{{ isLoggingOut() ? 'جارٍ تسجيل الخروج...' : 'تسجيل الخروج' }}</span>
            </button>
          </div>
        </div>
      </aside>

      <!-- منطقة المحتوى الرئيسية -->
      <div class="flex min-w-0 flex-1 flex-col">
        <!-- الشريط العلوي النظيف -->
        <header
          class="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-stone-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 dark:border-stone-800 dark:bg-stone-900/95"
        >
          <div class="flex items-center gap-2">
            <!-- زر فتح القائمة على التابلت -->
            <app-icon-button
              ariaLabel="فتح قائمة التنقل"
              class="hidden md:inline-flex lg:hidden"
              (pressed)="mobileDrawerOpen.set(true)"
            >
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </app-icon-button>

            <!-- زر طي/إظهار القائمة الجانبية على الكمبيوتر بأيقونة لوحة جانبية تفاعلية -->
            <app-icon-button
              [ariaLabel]="desktopSidebarCollapsed() ? 'إظهار القائمة الجانبية' : 'إخفاء القائمة الجانبية'"
              class="hidden lg:inline-flex"
              (pressed)="toggleDesktopSidebar()"
            >
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="2.5" />
                <path stroke-linecap="round" d="M15 4v16" />
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M8.75 9.5L11.25 12l-2.5 2.5"
                  style="transform-box: fill-box; transform-origin: center;"
                  class="transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  [class.rotate-180]="desktopSidebarCollapsed()"
                />
              </svg>
            </app-icon-button>

            <a
              routerLink="/dashboard"
              class="flex items-center gap-2 rounded-xl py-1 md:hidden"
            >
              <img
                src="/icons/icon-192.png"
                alt=""
                width="28"
                height="28"
                class="size-7 shrink-0 rounded-lg object-cover shadow-xs ring-1 ring-black/5 dark:ring-white/10"
                aria-hidden="true"
              />
              <span class="text-sm font-semibold text-stone-900 dark:text-stone-100">
                مساعدي الشخصي
              </span>
            </a>
          </div>

          <div class="flex items-center gap-2">
            <!-- مبدّل المظهر الثلاثي: فاتح / داكن / تلقائي -->
            <div
              role="group"
              aria-label="اختيار مظهر الواجهة"
              class="inline-flex items-center rounded-xl border border-stone-200 bg-stone-50 p-0.5 dark:border-stone-800 dark:bg-stone-950"
            >
              @for (item of themeOptions; track item.value) {
                <button
                  type="button"
                  [attr.aria-pressed]="themeService.preference() === item.value"
                  [class]="themeButtonClasses(item.value)"
                  (click)="themeService.setPreference(item.value)"
                >
                  {{ item.label }}
                </button>
              }
            </div>

            <a
              routerLink="/vocabulary"
              class="hidden min-h-11 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-teal-800 sm:inline-flex dark:bg-teal-700 dark:hover:bg-teal-600"
            >
              <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              <span>كلمة جديدة</span>
            </a>
          </div>
        </header>

        <!-- المساحة الرئيسية للمحتوى مع هامش سفلي يحمي المحتوى من شريط الهاتف الثابت -->
        <main class="flex-1 px-4 py-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 md:pb-8">
          <div class="mx-auto w-full max-w-6xl">
            <router-outlet />
          </div>
        </main>
      </div>

      <!-- نافذة «المزيد» للهاتف للوجهات الثانوية -->
      @if (moreMenuOpen()) {
        <div
          class="fixed inset-0 z-40 flex items-end bg-stone-950/45 md:hidden dark:bg-black/65"
          (click)="moreMenuOpen.set(false)"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="المزيد من الأقسام"
            class="w-full rounded-t-2xl border-t border-stone-200 bg-white p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl dark:border-stone-800 dark:bg-stone-900"
            (click)="$event.stopPropagation()"
          >
            <div class="mb-3 flex items-center justify-between px-1">
              <p class="text-sm font-semibold text-stone-900 dark:text-stone-100">
                المزيد من الأقسام
              </p>
              <app-icon-button ariaLabel="إغلاق قائمة المزيد" (pressed)="moreMenuOpen.set(false)">
                <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </app-icon-button>
            </div>

            <nav class="space-y-1" (click)="moreMenuOpen.set(false)">
              <app-navigation-item route="/sources" label="المصادر والمكتبة">
                <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                </svg>
              </app-navigation-item>

              <app-navigation-item route="/recordings" label="مختبر النطق">
                <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
                </svg>
              </app-navigation-item>

              <app-navigation-item route="/settings" label="الحساب والتفضيلات">
                <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </app-navigation-item>

              @if (authService.isAdmin()) {
                <app-navigation-item route="/admin" label="لوحة الإدارة">
                  <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                  </svg>
                </app-navigation-item>
              }
            </nav>

            <div class="mt-3 border-t border-stone-200 pt-3 dark:border-stone-800">
              <button
                type="button"
                [disabled]="isLoggingOut()"
                class="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-start text-sm font-medium text-rose-700 transition-colors duration-150 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950"
                (click)="logout()"
              >
                <svg class="size-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
                </svg>
                <span>{{ isLoggingOut() ? 'جارٍ تسجيل الخروج...' : 'تسجيل الخروج' }}</span>
              </button>
            </div>
          </div>
        </div>
      }

      <!-- شريط التنقل السفلي الثابت للهاتف (4 وجهات رئيسية + المزيد) -->
      <nav
        aria-label="التنقل السريع للهاتف"
        class="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur-xs md:hidden dark:border-stone-800 dark:bg-stone-900/95"
      >
        <div class="grid grid-cols-5 items-center gap-1">
          <app-navigation-item route="/dashboard" label="الرئيسية" layout="bottom" [exact]="true">
            <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
          </app-navigation-item>

          <app-navigation-item route="/practice" label="المراجعة" layout="bottom">
            <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6l4 2m6-2a10 10 0 11-20 0 10 10 0 0120 0z" />
            </svg>
          </app-navigation-item>

          <app-navigation-item route="/vocabulary" label="المفردات" layout="bottom">
            <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
            </svg>
          </app-navigation-item>

          <app-navigation-item route="/grammar" label="القواعد" layout="bottom">
            <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </app-navigation-item>

          <button
            type="button"
            [attr.aria-expanded]="moreMenuOpen()"
            aria-label="المزيد من الأقسام"
            class="flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-stone-600 transition-colors duration-150 hover:text-stone-900 dark:text-stone-300 dark:hover:text-stone-100"
            [class.text-teal-700]="moreMenuOpen()"
            [class.dark:text-teal-300]="moreMenuOpen()"
            (click)="toggleMoreMenu()"
          >
            <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            <span class="text-xs leading-tight">المزيد</span>
          </button>
        </div>
      </nav>
    </div>
  `,
})
export class AppShellComponent {
  protected readonly authService = inject(AuthService);
  protected readonly themeService = inject(ThemeService);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly mobileDrawerOpen = signal(false);
  protected readonly moreMenuOpen = signal(false);
  protected readonly desktopSidebarCollapsed = signal(false);
  protected readonly isLoggingOut = signal(false);

  protected readonly themeOptions: readonly { value: ThemePreference; label: string }[] = [
    { value: 'light', label: 'فاتح' },
    { value: 'dark', label: 'داكن' },
    { value: 'system', label: 'تلقائي' },
  ];

  protected readonly userName = computed(() => this.authService.user()?.fullName || 'حسابي');

  protected readonly sidebarClasses = computed(() => {
    const base =
      'fixed inset-y-0 start-0 z-40 flex shrink-0 justify-end overflow-hidden border-e border-stone-200 bg-white ' +
      'transition-[width,transform,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ' +
      'dark:border-stone-800 dark:bg-stone-900';

    const mobileState = this.mobileDrawerOpen()
      ? 'w-64 translate-x-0 shadow-xl lg:shadow-none'
      : 'w-64 translate-x-full shadow-none';

    const desktopState = this.desktopSidebarCollapsed()
      ? 'lg:sticky lg:top-0 lg:h-screen lg:w-0 lg:translate-x-0 lg:border-e-0 lg:pointer-events-none'
      : 'lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:translate-x-0';

    return `${base} ${mobileState} ${desktopState}`;
  });

  protected readonly sidebarInnerClasses = computed(() => {
    const base =
      'flex h-full w-64 shrink-0 flex-col transition-[opacity,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]';

    return this.desktopSidebarCollapsed()
      ? `${base} lg:opacity-0 lg:invisible`
      : `${base} lg:opacity-100 lg:visible`;
  });

  protected themeButtonClasses(value: ThemePreference): string {
    const active = this.themeService.preference() === value;
    const base =
      'min-h-9 rounded-lg px-2.5 text-xs font-medium transition-colors duration-150 cursor-pointer';

    return active
      ? `${base} bg-white text-teal-800 shadow-xs dark:bg-stone-800 dark:text-teal-200`
      : `${base} text-stone-600 hover:text-stone-900 dark:text-stone-300 dark:hover:text-stone-100`;
  }

  protected toggleDesktopSidebar(): void {
    this.desktopSidebarCollapsed.update((collapsed) => !collapsed);
  }

  protected toggleMoreMenu(): void {
    this.moreMenuOpen.update((open) => !open);
  }

  protected closeOverlays(): void {
    this.mobileDrawerOpen.set(false);
    this.moreMenuOpen.set(false);
  }

  protected logout(): void {
    if (this.isLoggingOut()) {
      return;
    }

    this.isLoggingOut.set(true);
    this.closeOverlays();

    this.authService
      .logout()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoggingOut.set(false)),
      )
      .subscribe({
        next: () => {
          this.toastService.info('تم تسجيل الخروج بنجاح.');
          void this.router.navigateByUrl('/login');
        },
      });
  }
}