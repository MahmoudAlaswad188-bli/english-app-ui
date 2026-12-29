import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeService } from './theme.service';

type MediaChangeListener = (event: MediaQueryListEvent) => void;

function mockMatchMedia(initialMatches: boolean) {
  let matches = initialMatches;
  const listeners = new Set<MediaChangeListener>();

  const mediaQueryList = {
    get matches() {
      return matches;
    },
    media: '(prefers-color-scheme: dark)',
    addEventListener: vi.fn((_type: string, listener: MediaChangeListener) => {
      listeners.add(listener);
    }),
    removeEventListener: vi.fn((_type: string, listener: MediaChangeListener) => {
      listeners.delete(listener);
    }),
  };

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockReturnValue(mediaQueryList),
  });

  return {
    triggerChange(nextMatches: boolean) {
      matches = nextMatches;
      const event = { matches: nextMatches } as MediaQueryListEvent;
      listeners.forEach((listener) => listener(event));
    },
  };
}

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('يبدأ بوضع system ويطبّق الوضع الداكن تلقائياً إذا كان النظام داكناً', () => {
    mockMatchMedia(true);

    const service = TestBed.inject(ThemeService);

    expect(service.preference()).toBe('system');
    expect(service.isDark()).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('يحفظ اختيار المستخدم الصريح (light / dark) ويطبّقه بغض النظر عن النظام', () => {
    mockMatchMedia(true);

    const service = TestBed.inject(ThemeService);
    service.setPreference('light');

    expect(service.preference()).toBe('light');
    expect(service.isDark()).toBe(false);
    expect(localStorage.getItem('englishapp_theme')).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    service.setPreference('dark');

    expect(service.isDark()).toBe(true);
    expect(localStorage.getItem('englishapp_theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('يستجيب لتغيّر إعدادات النظام لحظياً فقط عندما يكون التفضيل على system', () => {
    const mediaMock = mockMatchMedia(false);

    const service = TestBed.inject(ThemeService);
    expect(service.isDark()).toBe(false);

    mediaMock.triggerChange(true);
    expect(service.isDark()).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // بعد اختيار الوضع الفاتح صراحةً، لا يتأثر المظهر بتبدّل النظام
    service.setPreference('light');
    mediaMock.triggerChange(true);
    expect(service.isDark()).toBe(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});