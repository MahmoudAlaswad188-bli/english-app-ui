import { EntityId } from '../../../core/models/auth.models';
import {
  CefrLevel,
  LanguageRegister,
  PartOfSpeech,
  SourceType,
  VocabularyEntryType,
} from '../../../core/models/enums';

export interface CreateVocabularyContextRequestDto {
  readonly learningSourceId: EntityId;
  readonly partOfSpeech: PartOfSpeech;
  readonly arabicTranslation: string;
  readonly contextSentence: string;
  readonly register?: LanguageRegister;
  readonly englishDefinition?: string | null;
  readonly contextTranslation?: string | null;
  readonly personalExampleSentence?: string | null;
  readonly pageNumber?: number | null;
  readonly audioTimestampSeconds?: number | null;
}

export interface CreateVocabularyRequestDto {
  readonly word: string;
  readonly entryType: VocabularyEntryType;
  readonly cefrLevel: CefrLevel;
  readonly initialContext: CreateVocabularyContextRequestDto;
  readonly phoneticIpa?: string | null;
  readonly collocations?: string | null;
  readonly synonyms?: string | null;
  readonly wordFamily?: string | null;
  readonly usageNote?: string | null;
  readonly personalNotes?: string | null;
  readonly isFavorite?: boolean;
}

export interface UpdateVocabularyRequestDto {
  readonly word: string;
  readonly entryType: VocabularyEntryType;
  readonly cefrLevel: CefrLevel;
  readonly isFavorite: boolean;
  readonly rowVersion: string;
  readonly phoneticIpa?: string | null;
  readonly collocations?: string | null;
  readonly synonyms?: string | null;
  readonly wordFamily?: string | null;
  readonly usageNote?: string | null;
  readonly personalNotes?: string | null;
}

export interface UpdateVocabularyContextRequestDto {
  readonly learningSourceId: EntityId;
  readonly partOfSpeech: PartOfSpeech;
  readonly register: LanguageRegister;
  readonly arabicTranslation: string;
  readonly contextSentence: string;
  readonly rowVersion: string;
  readonly englishDefinition?: string | null;
  readonly contextTranslation?: string | null;
  readonly personalExampleSentence?: string | null;
  readonly pageNumber?: number | null;
  readonly audioTimestampSeconds?: number | null;
}

export interface VocabularyFilterParams {
  readonly search?: string;
  readonly learningSourceId?: EntityId | null;
  readonly masteryScore?: number | null;
  readonly partOfSpeech?: PartOfSpeech | null;
  readonly neverReviewedOnly?: boolean | null;
  readonly masteredOnly?: boolean | null;
  readonly favoritesOnly?: boolean | null;
  readonly entryType?: VocabularyEntryType | null;
  readonly cefrLevel?: CefrLevel | null;
  readonly pageNumber?: number;
  readonly pageSize?: number;
}

export interface VocabularyContextDto {
  readonly id: EntityId;
  readonly learningSourceId: EntityId;
  readonly sourceTitle: string;
  readonly sourceType: SourceType;
  readonly isSourceDefaultVault: boolean;
  readonly originalSourceTitle: string | null;
  readonly originalSourceType: SourceType | null;
  readonly partOfSpeech: PartOfSpeech;
  readonly register: LanguageRegister;
  readonly arabicTranslation: string;
  readonly englishDefinition: string | null;
  readonly contextSentence: string;
  readonly contextTranslation: string | null;
  readonly personalExampleSentence: string | null;
  readonly pageNumber: number | null;
  readonly audioTimestampSeconds: number | null;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
  readonly rowVersion: string;
}

export interface VocabularyVoiceRecordingDto {
  readonly id: EntityId;
  readonly practicedText: string;
  readonly targetAccent: string;
  readonly durationSeconds: number;
  readonly selfRating: number | null;
  readonly notes: string | null;
  readonly createdAtUtc: string;
}

export interface VocabularyCardDto {
  readonly id: EntityId;
  readonly word: string;
  readonly entryType: VocabularyEntryType;
  readonly phoneticIpa: string | null;
  readonly collocations: string | null;
  readonly synonyms: string | null;
  readonly wordFamily: string | null;
  readonly usageNote: string | null;
  readonly personalNotes: string | null;
  readonly cefrLevel: CefrLevel;
  readonly isFavorite: boolean;
  readonly repetitionCount: number;
  readonly intervalDays: number;
  readonly easeFactor: number;
  readonly masteryScore: number;
  readonly isMastered: boolean;
  readonly isNeverReviewed: boolean;
  readonly lastReviewedAtUtc: string | null;
  readonly nextReviewAtUtc: string;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
  readonly rowVersion: string;
  readonly contexts: readonly VocabularyContextDto[];
  readonly recordings: readonly VocabularyVoiceRecordingDto[];
}

export interface DuplicateCheckResultDto {
  readonly exists: boolean;
  readonly message: string;
  readonly existingWord: VocabularyCardDto | null;
}