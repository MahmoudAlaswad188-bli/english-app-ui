import { PreferredAccent, UserRoleName } from './enums';

// نوع مرن للمعرّفات إلى أن نؤكد من Swagger ما إذا كانت رقمية (int/long) أم نصية (Guid)
export type EntityId = string | number;

export interface UserProfileDto {
  readonly id: EntityId;
  readonly fullName: string;
  readonly email: string;
  readonly role: UserRoleName;
  readonly preferredAccent: PreferredAccent;
  readonly timeZoneId: string;
  readonly dailyReviewTarget: number;
  readonly currentStreakDays: number;
  readonly lastPracticeDateLocal: string | null;
}

export interface AuthResponseDto {
  readonly accessToken: string;
  readonly accessTokenExpiresAtUtc: string;
  readonly refreshToken: string;
  readonly refreshTokenExpiresAtUtc: string;
  readonly user: UserProfileDto;
}

export interface RegisterRequestDto {
  readonly fullName: string;
  readonly email: string;
  readonly password: string;
  readonly timeZoneId?: string;
  readonly preferredAccent?: PreferredAccent;
  readonly deviceInfo?: string;
}

export interface LoginRequestDto {
  readonly email: string;
  readonly password: string;
  readonly deviceInfo?: string;
}

export interface RefreshTokenRequestDto {
  readonly refreshToken: string;
  readonly deviceInfo?: string;
}

export interface LogoutRequestDto {
  readonly refreshToken: string;
}

export interface UpdateUserPreferencesRequestDto {
  readonly preferredAccent: PreferredAccent;
  readonly timeZoneId: string;
  readonly dailyReviewTarget: number;
}