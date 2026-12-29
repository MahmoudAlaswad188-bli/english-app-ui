import { EntityId } from '../../../core/models/auth.models';
import { PreferredAccent } from '../../../core/models/enums';

/** الحد الأقصى لحجم الملف الصوتي المسموح به في الباك إند (5 ميغابايت) */
export const MAX_AUDIO_FILE_BYTES = 5 * 1024 * 1024;

export interface UploadVoiceRecordingPayload {
  readonly file: Blob;
  readonly fileName: string;
  readonly practicedText: string;
  readonly targetAccent: PreferredAccent;
  readonly durationSeconds: number;
  /** اختياري — لا يُجمع مع grammarNoteId */
  readonly vocabularyItemId?: EntityId | null;
  /** اختياري — لا يُجمع مع vocabularyItemId */
  readonly grammarNoteId?: EntityId | null;
  readonly selfRating?: number | null;
  readonly notes?: string | null;
}

export interface UpdateVoiceRecordingFeedbackRequestDto {
  readonly selfRating: number | null;
  readonly notes: string | null;
}

export interface VoiceRecordingFilterParams {
  readonly search?: string;
  readonly vocabularyItemId?: EntityId | null;
  readonly grammarNoteId?: EntityId | null;
  readonly unlinkedOnly?: boolean | null;
  readonly targetAccent?: PreferredAccent | null;
  readonly pageNumber?: number;
  readonly pageSize?: number;
}

export interface VoiceRecordingDto {
  readonly id: EntityId;
  readonly vocabularyItemId: EntityId | null;
  readonly vocabularyWord: string | null;
  readonly grammarNoteId: EntityId | null;
  readonly grammarRuleTitle: string | null;
  readonly practicedText: string;
  readonly targetAccent: string;
  readonly originalFileName: string | null;
  readonly contentType: string;
  readonly fileSizeInBytes: number;
  readonly durationSeconds: number;
  readonly selfRating: number | null;
  readonly notes: string | null;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}