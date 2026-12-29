import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { EntityId } from '../../../core/models/auth.models';
import { PagedResult } from '../../../core/models/pagination.model';
import {
  UpdateVoiceRecordingFeedbackRequestDto,
  UploadVoiceRecordingPayload,
  VoiceRecordingDto,
  VoiceRecordingFilterParams,
} from '../models/recordings.models';

@Injectable({
  providedIn: 'root',
})
export class RecordingsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/recordings`;

  getAll(filters?: VoiceRecordingFilterParams): Observable<PagedResult<VoiceRecordingDto>> {
    let params = new HttpParams();

    const search = filters?.search?.trim();
    if (search) {
      params = params.set('search', search);
    }
    if (filters?.vocabularyItemId !== null && filters?.vocabularyItemId !== undefined) {
      params = params.set('vocabularyItemId', String(filters.vocabularyItemId));
    }
    if (filters?.grammarNoteId !== null && filters?.grammarNoteId !== undefined) {
      params = params.set('grammarNoteId', String(filters.grammarNoteId));
    }
    if (filters?.unlinkedOnly !== null && filters?.unlinkedOnly !== undefined) {
      params = params.set('unlinkedOnly', String(filters.unlinkedOnly));
    }
    if (filters?.targetAccent) {
      params = params.set('targetAccent', filters.targetAccent);
    }
    if (filters?.pageNumber !== undefined) {
      params = params.set('pageNumber', String(filters.pageNumber));
    }
    if (filters?.pageSize !== undefined) {
      params = params.set('pageSize', String(filters.pageSize));
    }

    return this.http.get<PagedResult<VoiceRecordingDto>>(this.baseUrl, { params });
  }

  getById(id: EntityId): Observable<VoiceRecordingDto> {
    return this.http.get<VoiceRecordingDto>(`${this.baseUrl}/${id}`);
  }

  upload(payload: UploadVoiceRecordingPayload): Observable<VoiceRecordingDto> {
    const formData = new FormData();
    formData.append('file', payload.file, payload.fileName);
    formData.append('practicedText', payload.practicedText.trim());
    formData.append('targetAccent', payload.targetAccent);
    formData.append('durationSeconds', String(Math.max(0, Math.round(payload.durationSeconds))));

    if (payload.vocabularyItemId !== null && payload.vocabularyItemId !== undefined) {
      formData.append('vocabularyItemId', String(payload.vocabularyItemId));
    } else if (payload.grammarNoteId !== null && payload.grammarNoteId !== undefined) {
      formData.append('grammarNoteId', String(payload.grammarNoteId));
    }

    if (payload.selfRating !== null && payload.selfRating !== undefined) {
      formData.append('selfRating', String(payload.selfRating));
    }

    const trimmedNotes = payload.notes?.trim();
    if (trimmedNotes) {
      formData.append('notes', trimmedNotes);
    }

    return this.http.post<VoiceRecordingDto>(this.baseUrl, formData);
  }

  /**
   * يجلب المقطع الصوتي عبر HttpClient كـ Blob لإرسال توكن JWT في الترويسة بأمان
   */
  getAudioBlob(id: EntityId): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${id}/stream`, {
      responseType: 'blob',
    });
  }

  updateFeedback(
    id: EntityId,
    payload: UpdateVoiceRecordingFeedbackRequestDto,
  ): Observable<VoiceRecordingDto> {
    return this.http.patch<VoiceRecordingDto>(`${this.baseUrl}/${id}/feedback`, payload);
  }

  delete(id: EntityId): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}