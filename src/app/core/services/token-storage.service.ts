import { DOCUMENT, Injectable, inject } from '@angular/core';

const REFRESH_TOKEN_STORAGE_KEY = 'englishapp_refresh_token';

/**
 * تعزل هذه الخدمة التعامل مع localStorage لحفظ refreshToken فقط (استراتيجية V1).
 * يُحفظ accessToken في الذاكرة فقط داخل AuthService، ولا يُمرّر إلى هذه الخدمة إطلاقاً.
 */
@Injectable({
  providedIn: 'root',
})
export class TokenStorageService {
  private readonly document = inject(DOCUMENT);

  getRefreshToken(): string | null {
    try {
      const token = this.document.defaultView?.localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
      return token && token.trim().length > 0 ? token : null;
    } catch {
      return null;
    }
  }

  saveRefreshToken(token: string): void {
    try {
      this.document.defaultView?.localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, token);
    } catch {
      // تجاهل أخطاء التخزين في أوضاع التصفح المقيدة دون كسر تدفق الجلسة الحالية
    }
  }

  clearRefreshToken(): void {
    try {
      this.document.defaultView?.localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
    } catch {
      // تجاهل أخطاء الوصول إلى التخزين المقيد
    }
  }

  hasRefreshToken(): boolean {
    return this.getRefreshToken() !== null;
  }
}