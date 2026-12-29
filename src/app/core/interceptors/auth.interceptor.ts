import {
  HttpContextToken,
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, ReplaySubject, catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AUTH_ERROR_CODES, parseHttpError } from '../models/api-error.model';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { TokenStorageService } from '../services/token-storage.service';

// علامة داخلية لمنع تكرار إعادة المحاولة أكثر من مرة واحدة للطلب نفسه
const IS_RETRY_ATTEMPT = new HttpContextToken<boolean>(() => false);

const NORMALIZED_API_BASE = environment.apiBaseUrl.replace(/\/+$/, '');

// نقاط نهاية المصادقة العامة التي لا تحتاج ترويسة Bearer
const NO_BEARER_PATHS = ['/auth/login', '/auth/register', '/auth/refresh'] as const;

// يُستثنى /auth/logout أيضاً من التجديد التلقائي لأن تدوير refreshToken قبل إعادة إرسال جسم logout القديم قد يثير TokenReuseDetected
const NO_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
] as const;

function isApiRequest(url: string): boolean {
  return url.startsWith(NORMALIZED_API_BASE);
}

function getApiRelativePath(url: string): string {
  const withoutBase = url.slice(NORMALIZED_API_BASE.length);
  const queryStart = withoutBase.indexOf('?');
  const path = queryStart >= 0 ? withoutBase.slice(0, queryStart) : withoutBase;
  return path.toLowerCase();
}

function withBearerToken(
  req: HttpRequest<unknown>,
  token: string,
  markAsRetry: boolean,
): HttpRequest<unknown> {
  return req.clone({
    setHeaders: {
      Authorization: `Bearer ${token}`,
    },
    context: markAsRetry ? req.context.set(IS_RETRY_ATTEMPT, true) : req.context,
  });
}

/**
 * ينسّق عملية تجديد التوكن داخل authInterceptor بحيث لا يخرج أكثر من طلب refresh واحد
 * في اللحظة نفسها، مع ضمان عزل الحالة تلقائياً بين الاختبارات.
 */
@Injectable({
  providedIn: 'root',
})
export class AuthRefreshCoordinator {
  private readonly authService = inject(AuthService);
  private readonly tokenStorage = inject(TokenStorageService);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);

  private inFlightRefresh$: Observable<string> | null = null;

  getOrStartRefresh(): Observable<string> {
    if (this.inFlightRefresh$) {
      return this.inFlightRefresh$;
    }

    const subject = new ReplaySubject<string>(1);
    const result$ = subject.asObservable();
    this.inFlightRefresh$ = result$;

    if (!this.tokenStorage.hasRefreshToken()) {
      this.inFlightRefresh$ = null;
      this.terminateSession(AUTH_ERROR_CODES.ExpiredOrRevokedToken);
      subject.error(new Error('NO_REFRESH_TOKEN'));
      return result$;
    }

    this.authService.refreshSession().subscribe({
      next: (response) => {
        this.inFlightRefresh$ = null;
        subject.next(response.accessToken);
        subject.complete();
      },
      error: (refreshError: unknown) => {
        this.inFlightRefresh$ = null;
        const parsed = parseHttpError(refreshError);
        this.terminateSession(parsed.code);
        subject.error(refreshError);
      },
    });

    return result$;
  }

  terminateSession(errorCode: string | null): void {
    this.authService.clearSession();
    this.toastService.error(this.buildSessionMessage(errorCode));

    if (this.router.url !== '/login') {
      void this.router.navigateByUrl('/login');
    }
  }

  private buildSessionMessage(errorCode: string | null): string {
    switch (errorCode) {
      case AUTH_ERROR_CODES.TokenReuseDetected:
        return 'تم إنهاء الجلسة لدواعي أمنية. يرجى تسجيل الدخول مجدداً.';
      case AUTH_ERROR_CODES.AccountDisabled:
        return 'تم تعطيل هذا الحساب. يرجى التواصل مع إدارة النظام.';
      case AUTH_ERROR_CODES.ExpiredOrRevokedToken:
      default:
        return 'انتهت صلاحية جلستك. يرجى تسجيل الدخول مجدداً.';
    }
  }
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req.url)) {
    return next(req);
  }

  const authService = inject(AuthService);
  const coordinator = inject(AuthRefreshCoordinator);
  const relativePath = getApiRelativePath(req.url);

  const shouldAttachBearer = !NO_BEARER_PATHS.includes(
    relativePath as (typeof NO_BEARER_PATHS)[number],
  );
  const attachedToken = shouldAttachBearer ? authService.getAccessToken() : null;
  const outgoingRequest = attachedToken ? withBearerToken(req, attachedToken, false) : req;

  return next(outgoingRequest).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        // تمرير جميع الأخطاء الأخرى (بما فيها 409 و429 وstatus === 0) دون تعديل لتعالجها الميزات
        return throwError(() => error);
      }

      const skipRefresh = NO_REFRESH_PATHS.includes(
        relativePath as (typeof NO_REFRESH_PATHS)[number],
      );
      if (skipRefresh) {
        return throwError(() => error);
      }

      const parsed = parseHttpError(error);

      // إذا كان الحساب معطلاً أو كُشف استغلال للتوكن ننهي الجلسة مباشرة دون محاولة تجديد
      if (
        parsed.code === AUTH_ERROR_CODES.AccountDisabled ||
        parsed.code === AUTH_ERROR_CODES.TokenReuseDetected
      ) {
        coordinator.terminateSession(parsed.code);
        return throwError(() => error);
      }

      // منع إعادة التجديد اللانهائية إذا فشل الطلب نفسه بعد التجديد
      if (req.context.get(IS_RETRY_ATTEMPT)) {
        coordinator.terminateSession(parsed.code);
        return throwError(() => error);
      }

      // في حال تم تجديد التوكن للتو بواسطة طلب متزامن سابق، أعد الإرسال مباشرة بالتوكن الأحدث
      const latestToken = authService.getAccessToken();
      if (latestToken && attachedToken && latestToken !== attachedToken) {
        return next(withBearerToken(req, latestToken, true));
      }

      return coordinator.getOrStartRefresh().pipe(
        switchMap((newAccessToken) => next(withBearerToken(req, newAccessToken, true))),
      );
    }),
  );
};