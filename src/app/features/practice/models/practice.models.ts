import { EntityId } from '../../../core/models/auth.models';
import { ReviewQuality } from '../../../core/models/enums';
import { GrammarNoteDto } from '../../grammar/models/grammar.models';
import { VocabularyCardDto } from '../../vocabulary/models/vocabulary.models';

export interface ReviewQueueFilterParams {
  readonly learningSourceId?: EntityId | null;
  readonly includeVocabulary?: boolean;
  readonly includeGrammar?: boolean;
  readonly vocabularyLimit?: number;
  readonly grammarLimit?: number;
}

export interface ReviewQueueDto {
  readonly totalDueVocabularyCount: number;
  readonly totalDueGrammarCount: number;
  readonly dueVocabulary: readonly VocabularyCardDto[];
  readonly dueGrammar: readonly GrammarNoteDto[];
}

export interface SubmitVocabularyReviewRequestDto {
  readonly quality: ReviewQuality;
  readonly rowVersion: string;
}

export interface SubmitGrammarReviewRequestDto {
  readonly isCorrect: boolean;
  readonly rowVersion: string;
}

export interface DailyProgressSnapshotDto {
  readonly localActivityDate: string;
  readonly todayReviewedWordsCount: number;
  readonly todayReviewedGrammarCount: number;
  readonly dailyTargetSnapshot: number;
  readonly isGoalMet: boolean;
  readonly currentStreakDays: number;
}

export interface VocabularyReviewOutcomeDto {
  readonly vocabularyItemId: EntityId;
  readonly repetitionCount: number;
  readonly intervalDays: number;
  readonly easeFactor: number;
  readonly masteryScore: number;
  readonly isMastered: boolean;
  readonly lastReviewedAtUtc: string;
  readonly nextReviewAtUtc: string;
  readonly newRowVersion: string;
  readonly progress: DailyProgressSnapshotDto;
}

export interface GrammarReviewOutcomeDto {
  readonly grammarNoteId: EntityId;
  readonly masteryScore: number;
  readonly isMastered: boolean;
  readonly lastReviewedAtUtc: string;
  readonly nextReviewAtUtc: string;
  readonly newRowVersion: string;
  readonly progress: DailyProgressSnapshotDto;
}

export interface VocabularyReviewHistoryItemDto {
  readonly id: EntityId;
  readonly reviewedAtUtc: string;
  readonly quality: ReviewQuality;
  readonly previousIntervalDays: number;
  readonly newIntervalDays: number;
  readonly previousEaseFactor: number;
  readonly newEaseFactor: number;
  readonly previousMasteryScore: number;
  readonly newMasteryScore: number;
}