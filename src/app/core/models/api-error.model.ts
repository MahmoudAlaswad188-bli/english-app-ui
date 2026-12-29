import { HttpErrorResponse } from '@angular/common/http';

/**
 * كائن خطأ منطق الأعمال (400, 401, 403, 404, 409)
 */
export interface ApiBusinessError {
  readonly code: string;
  readonly description: string;
  readonly statusCode: number;
}

/**
 * كائن ProblemDetails لأخطاء الخادم (500) وتحديد المعدل (429)
 */
export interface ApiProblemDetails {
  readonly status?: number;
  readonly title?: string;
  readonly detail?: string;
  readonly code?: string;
  readonly retryAfterSeconds?: number;
  readonly traceId?: string;
  readonly errors?: Readonly<Record<string, readonly string[]>>;
}

export interface ParsedHttpError {
  readonly status: number;
  readonly code: string | null;
  readonly message: string;
  readonly retryAfterSeconds: number | null;
  readonly isNetworkError: boolean;
  readonly isRateLimited: boolean;
  readonly isConcurrencyConflict: boolean;
  readonly fieldErrors: Readonly<Record<string, readonly string[]>> | null;
}

export const NETWORK_ERROR_MESSAGE =
  'تعذر إكمال الاتصال بالخادم. تحقق من الشبكة وحاول مجدداً';

export const DEFAULT_UNEXPECTED_ERROR_MESSAGE =
  'حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.';

export const AUTH_ERROR_CODES = {
  TokenReuseDetected: 'Auth.TokenReuseDetected',
  ExpiredOrRevokedToken: 'Auth.ExpiredOrRevokedToken',
  AccountDisabled: 'Auth.AccountDisabled',
} as const;

export const SESSION_INVALIDATION_ERROR_CODES: readonly string[] = [
  AUTH_ERROR_CODES.TokenReuseDetected,
  AUTH_ERROR_CODES.ExpiredOrRevokedToken,
  AUTH_ERROR_CODES.AccountDisabled,
];

export function isSessionInvalidationCode(code: string | null | undefined): boolean {
  return Boolean(code && SESSION_INVALIDATION_ERROR_CODES.includes(code));
}

export function isConcurrencyConflictError(error: unknown): boolean {
  const parsed = parseHttpError(error);
  return parsed.isConcurrencyConflict;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractRetryAfterSeconds(error: HttpErrorResponse, body: Record<string, unknown> | null): number | null {
  if (body && typeof body['retryAfterSeconds'] === 'number' && body['retryAfterSeconds'] > 0) {
    return Math.ceil(body['retryAfterSeconds']);
  }

  const headerValue = error.headers?.get('Retry-After');
  if (headerValue) {
    const parsed = Number(headerValue);
    if (!Number.isNaN(parsed) && parsed > 0) {
      return Math.ceil(parsed);
    }
  }

  return null;
}

function extractValidationErrors(
  body: Record<string, unknown> | null,
): Readonly<Record<string, readonly string[]>> | null {
  if (!body || !isObjectRecord(body['errors'])) {
    return null;
  }

  const result: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(body['errors'])) {
    if (Array.isArray(value)) {
      const messages = value.filter((item): item is string => typeof item === 'string');
      if (messages.length > 0) {
        result[key] = messages;
      }
    }
  }

  return Object.keys(result).length > 0 ? result : null;
}

/**
 * تحويل أي خطأ HTTP إلى بنية موحّدة آمنة للعرض في الواجهة والخدمات
 */
export function parseHttpError(error: unknown): ParsedHttpError {
  if (!(error instanceof HttpErrorResponse)) {
    return {
      status: -1,
      code: null,
      message: DEFAULT_UNEXPECTED_ERROR_MESSAGE,
      retryAfterSeconds: null,
      isNetworkError: false,
      isRateLimited: false,
      isConcurrencyConflict: false,
      fieldErrors: null,
    };
  }

  if (error.status === 0) {
    return {
      status: 0,
      code: null,
      message: NETWORK_ERROR_MESSAGE,
      retryAfterSeconds: null,
      isNetworkError: true,
      isRateLimited: false,
      isConcurrencyConflict: false,
      fieldErrors: null,
    };
  }

  const body = isObjectRecord(error.error) ? error.error : null;
  const code = body && typeof body['code'] === 'string' ? body['code'] : null;
  const retryAfterSeconds = extractRetryAfterSeconds(error, body);
  const fieldErrors = extractValidationErrors(body);

  let message = DEFAULT_UNEXPECTED_ERROR_MESSAGE;

  if (body && typeof body['description'] === 'string' && body['description'].trim()) {
    message = body['description'].trim();
  } else if (body && typeof body['detail'] === 'string' && body['detail'].trim()) {
    message = body['detail'].trim();
  } else if (fieldErrors) {
    const firstGroup = Object.values(fieldErrors)[0];
    if (firstGroup && firstGroup.length > 0) {
      message = firstGroup[0];
    }
  } else if (body && typeof body['title'] === 'string' && body['title'].trim()) {
    message = body['title'].trim();
  } else if (error.status === 429) {
    message = 'تم تجاوز الحد المسموح من الطلبات. يرجى الانتظار قليلاً ثم المحاولة مجدداً.';
  }

  const isConcurrencyConflict =
    error.status === 409 && Boolean(code && code.endsWith('.ConcurrencyConflict'));

  return {
    status: error.status,
    code,
    message,
    retryAfterSeconds,
    isNetworkError: false,
    isRateLimited: error.status === 429,
    isConcurrencyConflict,
    fieldErrors,
  };
}