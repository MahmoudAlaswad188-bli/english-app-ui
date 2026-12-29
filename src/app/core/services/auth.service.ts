import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AuthResponseDto,
  LoginRequestDto,
  LogoutRequestDto,
  RefreshTokenRequestDto,
  RegisterRequestDto,
  UpdateUserPreferencesRequestDto,
  UserProfileDto,
} from '../models/auth.models';
import { TokenStorageService } from './token-storage.service';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly tokenStorage = inject(TokenStorageService);
  private readonly authBaseUrl = `${environment.apiBaseUrl}/auth`;

  // يُحفظ accessToken في الذاكرة فقط ولا يُكتب أبداً في localStorage أو sessionStorage
  private readonly _accessToken = signal<string | null>(null);
  private readonly _user = signal<UserProfileDto | null>(null);
  private readonly _isRestoringSession = signal<boolean>(false);

  readonly user = this._user.asReadonly();
  readonly isRestoringSession = this._isRestoringSession.asReadonly();
  readonly isAuthenticated = computed(() => this._accessToken() !== null && this._user() !== null);
  readonly isAdmin = computed(() => this._user()?.role === 'Admin');

  getAccessToken(): string | null {
    return this._accessToken();
  }

  register(payload: RegisterRequestDto): Observable<AuthResponseDto> {
    const body: RegisterRequestDto = {
      ...payload,
      timeZoneId: payload.timeZoneId || this.detectBrowserTimeZone(),
      deviceInfo: payload.deviceInfo ?? this.buildDeviceInfo(),
    };

    return this.http
      .post<AuthResponseDto>(`${this.authBaseUrl}/register`, body)
      .pipe(tap((response) => this.applyAuthResponse(response)));
  }

  login(payload: LoginRequestDto): Observable<AuthResponseDto> {
    const body: LoginRequestDto = {
      ...payload,
      deviceInfo: payload.deviceInfo ?? this.buildDeviceInfo(),
    };

    return this.http
      .post<AuthResponseDto>(`${this.authBaseUrl}/login`, body)
      .pipe(tap((response) => this.applyAuthResponse(response)));
  }

  /**
   * تجديد accessToken وتدوير refreshToken.
   * تُستدعى هذه الدالة عند بدء التطبيق، ومن داخل authInterceptor ضمن قفل Single-Flight Refresh.
   */
  refreshSession(): Observable<AuthResponseDto> {
    const refreshToken = this.tokenStorage.getRefreshToken();
    if (!refreshToken) {
      this.clearSession();
      return throwError(() => new Error('NO_REFRESH_TOKEN'));
    }

    const body: RefreshTokenRequestDto = {
      refreshToken,
      deviceInfo: this.buildDeviceInfo(),
    };

    return this.http
      .post<AuthResponseDto>(`${this.authBaseUrl}/refresh`, body)
      .pipe(tap((response) => this.applyAuthResponse(response)));
  }

  /**
   * استعادة الجلسة عند بدء تشغيل التطبيق:
   * - إذا لم يوجد refreshToken محفوظ: لا يُرسل أي طلب إلى الخادم.
   * - إذا وُجد refreshToken: يُستدعى /api/auth/refresh مرة واحدة ويُحفظ التوكن الجديد المدوَّر.
   */
  restoreSession(): Observable<boolean> {
    if (!this.tokenStorage.hasRefreshToken()) {
      return of(false);
    }

    this._isRestoringSession.set(true);

    return this.refreshSession().pipe(
      map(() => true),
      catchError(() => {
        this.clearSession();
        return of(false);
      }),
      finalize(() => this._isRestoringSession.set(false)),
    );
  }

  logout(): Observable<void> {
    const refreshToken = this.tokenStorage.getRefreshToken();
    if (!refreshToken) {
      this.clearSession();
      return of(void 0);
    }

    const body: LogoutRequestDto = { refreshToken };

    return this.http.post<void>(`${this.authBaseUrl}/logout`, body).pipe(
      catchError(() => of(void 0)),
      finalize(() => this.clearSession()),
    );
  }

  logoutAll(): Observable<void> {
    return this.http.post<void>(`${this.authBaseUrl}/logout-all`, {}).pipe(
      catchError(() => of(void 0)),
      finalize(() => this.clearSession()),
    );
  }

  loadProfile(): Observable<UserProfileDto> {
    return this.http
      .get<UserProfileDto>(`${this.authBaseUrl}/me`)
      .pipe(tap((profile) => this._user.set(profile)));
  }

  updatePreferences(payload: UpdateUserPreferencesRequestDto): Observable<UserProfileDto> {
    return this.http
      .patch<UserProfileDto>(`${this.authBaseUrl}/preferences`, payload)
      .pipe(tap((profile) => this._user.set(profile)));
  }

  /**
   * مسح accessToken من الذاكرة وrefreshToken من التخزين المعزول وبيانات المستخدم فوراً
   */
  clearSession(): void {
    this._accessToken.set(null);
    this._user.set(null);
    this.tokenStorage.clearRefreshToken();
  }

  private applyAuthResponse(response: AuthResponseDto): void {
    this._accessToken.set(response.accessToken);
    this._user.set(response.user);
    this.tokenStorage.saveRefreshToken(response.refreshToken);
  }

  private detectBrowserTimeZone(): string {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }

  private buildDeviceInfo(): string | undefined {
    if (typeof navigator === 'undefined' || !navigator.userAgent) {
      return undefined;
    }
    return navigator.userAgent.slice(0, 200);
  }
}