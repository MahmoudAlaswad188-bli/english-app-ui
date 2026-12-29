import { EntityId } from '../../../core/models/auth.models';
import { CefrLevel, SourceStatus, SourceType } from '../../../core/models/enums';

export interface SourcesFilterParams {
  readonly search?: string;
  readonly type?: SourceType | null;
  readonly status?: SourceStatus | null;
}

export interface CreateSourceRequestDto {
  readonly title: string;
  readonly type: SourceType;
  readonly targetLevel: CefrLevel;
  readonly status: SourceStatus;
  readonly authorOrCreator?: string | null;
  readonly publisher?: string | null;
  readonly coverColorHex?: string | null;
  readonly sourceUrl?: string | null;
  readonly totalPages?: number | null;
  readonly currentPage?: number | null;
  readonly totalDurationSeconds?: number | null;
  readonly currentPositionSeconds?: number | null;
}

export interface UpdateSourceRequestDto extends CreateSourceRequestDto {
  readonly rowVersion: string;
}

export interface UpdateSourceProgressRequestDto {
  readonly rowVersion: string;
  readonly currentPage?: number | null;
  readonly currentPositionSeconds?: number | null;
  readonly status?: SourceStatus | null;
}

export interface SourceDto {
  readonly id: EntityId;
  readonly title: string;
  readonly authorOrCreator: string | null;
  readonly publisher: string | null;
  readonly type: SourceType;
  readonly targetLevel: CefrLevel;
  readonly status: SourceStatus;
  readonly coverColorHex: string | null;
  readonly coverImagePath: string | null;
  readonly sourceUrl: string | null;
  readonly totalPages: number | null;
  readonly currentPage: number | null;
  readonly totalDurationSeconds: number | null;
  readonly currentPositionSeconds: number | null;
  readonly startedAtUtc: string | null;
  readonly completedAtUtc: string | null;
  readonly isDefaultVault: boolean;
  readonly isPublicCatalog: boolean;
  readonly clonedFromSourceId: EntityId | null;
  readonly uniqueWordsCount: number;
  readonly contextsCount: number;
  readonly grammarNotesCount: number;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
  readonly rowVersion: string;
}

export interface PublicSourceDto {
  readonly id: EntityId;
  readonly title: string;
  readonly authorOrCreator: string | null;
  readonly publisher: string | null;
  readonly type: SourceType;
  readonly targetLevel: CefrLevel;
  readonly coverColorHex: string | null;
  readonly sourceUrl: string | null;
  readonly totalPages: number | null;
  readonly totalDurationSeconds: number | null;
  readonly uniqueWordsCount: number;
  readonly contextsCount: number;
  readonly grammarNotesCount: number;
  readonly isAlreadyClonedByCurrentUser: boolean;
}

export interface CloneSourceResultDto {
  readonly clonedSource: SourceDto;
  readonly createdWordsCount: number;
  readonly mergedExistingWordsCount: number;
  readonly clonedContextsCount: number;
  readonly clonedGrammarNotesCount: number;
}