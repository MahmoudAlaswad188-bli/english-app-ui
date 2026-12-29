import { EntityId } from '../../../core/models/auth.models';
import { CefrLevel, SourceType } from '../../../core/models/enums';

export interface CreateGrammarNoteRequestDto {
  readonly learningSourceId: EntityId;
  readonly ruleTitle: string;
  readonly grammarCategory: string;
  readonly contextSentence: string;
  readonly highlightedStructure: string;
  readonly whyUsedExplanation: string;
  readonly cefrLevel?: CefrLevel;
  readonly alternativeComparison?: string | null;
  readonly userImitationSentence?: string | null;
  readonly pageNumber?: number | null;
  readonly audioTimestampSeconds?: number | null;
  readonly isFavorite?: boolean;
}

export interface UpdateGrammarNoteRequestDto {
  readonly learningSourceId: EntityId;
  readonly ruleTitle: string;
  readonly grammarCategory: string;
  readonly contextSentence: string;
  readonly highlightedStructure: string;
  readonly whyUsedExplanation: string;
  readonly cefrLevel: CefrLevel;
  readonly isFavorite: boolean;
  readonly rowVersion: string;
  readonly alternativeComparison?: string | null;
  readonly userImitationSentence?: string | null;
  readonly pageNumber?: number | null;
  readonly audioTimestampSeconds?: number | null;
}

export interface GrammarFilterParams {
  readonly search?: string;
  readonly learningSourceId?: EntityId | null;
  readonly grammarCategory?: string;
  readonly masteryScore?: number | null;
  readonly neverReviewedOnly?: boolean | null;
  readonly masteredOnly?: boolean | null;
  readonly favoritesOnly?: boolean | null;
  readonly cefrLevel?: CefrLevel | null;
  readonly pageNumber?: number;
  readonly pageSize?: number;
}

export interface GrammarVoiceRecordingDto {
  readonly id: EntityId;
  readonly practicedText: string;
  readonly targetAccent: string;
  readonly durationSeconds: number;
  readonly selfRating: number | null;
  readonly notes: string | null;
  readonly createdAtUtc: string;
}

export interface GrammarNoteDto {
  readonly id: EntityId;
  readonly learningSourceId: EntityId;
  readonly sourceTitle: string;
  readonly sourceType: SourceType;
  readonly isSourceDefaultVault: boolean;
  readonly originalSourceTitle: string | null;
  readonly originalSourceType: SourceType | null;
  readonly ruleTitle: string;
  readonly grammarCategory: string;
  readonly contextSentence: string;
  readonly highlightedStructure: string;
  readonly whyUsedExplanation: string;
  readonly alternativeComparison: string | null;
  readonly userImitationSentence: string | null;
  readonly pageNumber: number | null;
  readonly audioTimestampSeconds: number | null;
  readonly cefrLevel: CefrLevel;
  readonly isFavorite: boolean;
  readonly masteryScore: number;
  readonly isMastered: boolean;
  readonly isNeverReviewed: boolean;
  readonly lastReviewedAtUtc: string | null;
  readonly nextReviewAtUtc: string;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
  readonly rowVersion: string;
  readonly recordings: readonly GrammarVoiceRecordingDto[];
}

export const GRAMMAR_CATEGORY_SUGGESTIONS: readonly string[] = [
  'Past Tenses',
  'Present Tenses',
  'Future Forms',
  'Conditionals',
  'Modal Verbs',
  'Passive Voice',
  'Relative Clauses',
  'Reported Speech',
  'Gerunds & Infinitives',
  'Articles & Determiners',
  'Prepositions',
  'Inversion & Emphasis',
];