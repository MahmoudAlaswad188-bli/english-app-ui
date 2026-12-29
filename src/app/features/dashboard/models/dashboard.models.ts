import { EntityId } from '../../../core/models/auth.models';
import { SourceType } from '../../../core/models/enums';

export interface TopVocabularySourceDto {
  readonly sourceId: EntityId;
  readonly title: string;
  readonly type: SourceType;
  readonly uniqueWordsCount: number;
  readonly contextsCount: number;
}

/**
 * يطابق DashboardStatsDto من GET /api/dashboard/stats
 */
export interface DashboardStatsDto {
  readonly totalWordsCount: number;
  readonly totalGrammarNotesCount: number;
  readonly masteredWordsCount: number;
  readonly masteredGrammarNotesCount: number;
  readonly dueVocabularyCount: number;
  readonly dueGrammarCount: number;
  readonly reviewedUniqueWordsLast7Days: number;
  readonly totalWordReviewsLast7Days: number;
  readonly topVocabularySource: TopVocabularySourceDto | null;
  readonly currentStreakDays: number;
  readonly todayLocalDate: string;
  readonly todayReviewedWordsCount: number;
  readonly todayReviewedGrammarCount: number;
  readonly dailyReviewTarget: number;
  readonly isGoalMetToday: boolean;
}