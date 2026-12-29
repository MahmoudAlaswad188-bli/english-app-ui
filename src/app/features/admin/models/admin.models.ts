import { EntityId } from '../../../core/models/auth.models';
import { CefrLevel, SourceType } from '../../../core/models/enums';
import { UiSelectOption } from '../../../shared/components/ui-select/ui-select.component';

export enum AdminUserRole {
  User = 1,
  Admin = 2,
}

export const ADMIN_USER_ROLE_LABELS: Record<AdminUserRole, string> = {
  [AdminUserRole.User]: 'مستخدم',
  [AdminUserRole.Admin]: 'مدير النظام',
};

export const ADMIN_USER_ROLE_OPTIONS: readonly UiSelectOption<AdminUserRole>[] = [
  { value: AdminUserRole.User, label: 'مستخدم (User)' },
  { value: AdminUserRole.Admin, label: 'مدير النظام (Admin)' },
];

export interface AdminUserFilterParams {
  readonly search?: string;
  readonly isActive?: boolean | null;
  readonly role?: AdminUserRole | null;
  readonly pageNumber?: number;
  readonly pageSize?: number;
}

export interface AdminUserDto {
  readonly id: EntityId;
  readonly fullName: string;
  readonly email: string;
  readonly role: AdminUserRole;
  readonly isActive: boolean;
  readonly preferredAccent: string;
  readonly timeZoneId: string;
  readonly currentStreakDays: number;
  readonly lastPracticeDateLocal: string | null;
  readonly sourcesCount: number;
  readonly vocabularyCount: number;
  readonly grammarNotesCount: number;
  readonly voiceRecordingsCount: number;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface SetUserActiveStatusRequestDto {
  readonly isActive: boolean;
}

export interface SetSourcePublicStatusRequestDto {
  readonly isPublicCatalog: boolean;
  readonly rowVersion: string;
}

export interface AdminCatalogSourceDto {
  readonly id: EntityId;
  readonly ownerUserId: EntityId;
  readonly ownerFullName: string;
  readonly title: string;
  readonly authorOrCreator: string | null;
  readonly type: SourceType;
  readonly targetLevel: CefrLevel;
  readonly isPublicCatalog: boolean;
  readonly uniqueWordsCount: number;
  readonly contextsCount: number;
  readonly grammarNotesCount: number;
  readonly clonedUsersCount: number;
  readonly updatedAtUtc: string;
  readonly rowVersion: string;
}

export interface AdminSystemStatsDto {
  readonly totalUsersCount: number;
  readonly activeUsersCount: number;
  readonly disabledUsersCount: number;
  readonly publicCatalogSourcesCount: number;
  readonly totalVocabularyItemsCount: number;
  readonly totalGrammarNotesCount: number;
  readonly totalVoiceRecordingsCount: number;
}