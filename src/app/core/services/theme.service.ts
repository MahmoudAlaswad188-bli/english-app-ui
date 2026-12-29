import { DOCUMENT, DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

export type ThemePreference = 'light' | 'dark' | 'system';

// نفس المفتاح المستخدم في السكريبت المبدئي داخل index.html لمنع وميض الألوان عند التحميل
const THEME_STORAGE_KEY = 'englishapp_theme';
const THEME_TRANSITION_CLASS = 'theme-transitioning';
const THEME_TRANSITION_MS = 220;

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  private readonly mediaQuery = this.createMediaQuery();
  private readonly systemPrefersDark = signal<boolean>(this.mediaQuery?.matches ?? false);
  private transitionTimer: ReturnType<typeof setTimeout> | null = null;

  readonly preference = signal<ThemePreference>(this.readStoredPreference());

  // الحالة الفعلية المطبقة على الواجهة بناءً على اختيار المستخدم أو إعدادات الجهاز
  readonly isDark = computed<boolean>(() => {
    const current = this.preference();
    return current === 'dark' || (current === 'system' && this.systemPrefersDark());
  });

  constructor() {
    this.applyThemeClass(false);

    // متابعة تغيّر مظهر نظام التشغيل لحظياً عند اختيار الوضع التلقائي
    if (this.mediaQuery) {
      const handleSystemChange = (event: MediaQueryListEvent): void => {
        const wasDark = this.isDark();
        this.systemPrefersDark.set(event.matches);
        this.applyThemeClass(wasDark !== this.isDark());
      };

      this.mediaQuery.addEventListener('change', handleSystemChange);
      this.destroyRef.onDestroy(() => {
        this.mediaQuery?.removeEventListener('change', handleSystemChange);
      });
    }

    this.destroyRef.onDestroy(() => {
      if (this.transitionTimer !== null) {
        clearTimeout(this.transitionTimer);
        this.transitionTimer = null;
      }
      this.document.documentElement.classList.remove(THEME_TRANSITION_CLASS);
    });
  }

  setPreference(preference: ThemePreference): void {
    const wasDark = this.isDark();
    this.preference.set(preference);
    this.persistPreference(preference);
    this.applyThemeClass(wasDark !== this.isDark());
  }

  private applyThemeClass(animate: boolean): void {
    const root = this.document.documentElement;

    if (animate) {
      if (this.transitionTimer !== null) {
        clearTimeout(this.transitionTimer);
      }

      root.classList.add(THEME_TRANSITION_CLASS);
      // إجبار المتصفح على قراءة الحالة الحالية قبل تبديل الصنف ليبدأ الانتقال بسلاسة متزامنة
      void root.offsetHeight;
    }

    root.classList.toggle('dark', this.isDark());

    if (animate) {
      this.transitionTimer = setTimeout(() => {
        root.classList.remove(THEME_TRANSITION_CLASS);
        this.transitionTimer = null;
      }, THEME_TRANSITION_MS);
    }
  }

  private createMediaQuery(): MediaQueryList | null {
    const win = this.document.defaultView;
    if (!win || typeof win.matchMedia !== 'function') {
      return null;
    }
    return win.matchMedia('(prefers-color-scheme: dark)');
  }

  private readStoredPreference(): ThemePreference {
    try {
      const stored = this.document.defaultView?.localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === 'light' || stored === 'dark' || stored === 'system') {
        return stored;
      }
    } catch {
      // في حال تقييد التخزين المحلي نعود للوضع التلقائي بأمان
    }
    return 'system';
  }

  private persistPreference(preference: ThemePreference): void {
    try {
      this.document.defaultView?.localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // تجاهل أخطاء الحفظ عند تقييد التخزين
    }
  }
}