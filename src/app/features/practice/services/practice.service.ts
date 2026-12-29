import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { EntityId } from '../../../core/models/auth.models';
import {
  GrammarReviewOutcomeDto,
  ReviewQueueDto,
  ReviewQueueFilterParams,
  SubmitGrammarReviewRequestDto,
  SubmitVocabularyReviewRequestDto,
  VocabularyReviewHistoryItemDto,
  VocabularyReviewOutcomeDto,
} from '../models/practice.models';

@Injectable({
  providedIn: 'root',
})
export class PracticeService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/practice`;

  getReviewQueue(filters?: ReviewQueueFilterParams): Observable<ReviewQueueDto> {
    let params = new HttpParams();

    if (filters?.learningSourceId !== null && filters?.learningSourceId !== undefined) {
      params = params.set('learningSourceId', String(filters.learningSourceId));
    }
    if (filters?.includeVocabulary !== undefined) {
      params = params.set('includeVocabulary', String(filters.includeVocabulary));
    }
    if (filters?.includeGrammar !== undefined) {
      params = params.set('includeGrammar', String(filters.includeGrammar));
    }
    if (filters?.vocabularyLimit !== undefined) {
      params = params.set('vocabularyLimit', String(filters.vocabularyLimit));
    }
    if (filters?.grammarLimit !== undefined) {
      params = params.set('grammarLimit', String(filters.grammarLimit));
    }

    return this.http.get<ReviewQueueDto>(`${this.baseUrl}/queue`, { params });
  }

  submitVocabularyReview(
    vocabularyId: EntityId,
    payload: SubmitVocabularyReviewRequestDto,
  ): Observable<VocabularyReviewOutcomeDto> {
    return this.http.post<VocabularyReviewOutcomeDto>(
      `${this.baseUrl}/vocabulary/${vocabularyId}/review`,
      payload,
    );
  }

  submitGrammarReview(
    grammarId: EntityId,
    payload: SubmitGrammarReviewRequestDto,
  ): Observable<GrammarReviewOutcomeDto> {
    return this.http.post<GrammarReviewOutcomeDto>(
      `${this.baseUrl}/grammar/${grammarId}/review`,
      payload,
    );
  }

  getVocabularyHistory(vocabularyId: EntityId): Observable<VocabularyReviewHistoryItemDto[]> {
    return this.http.get<VocabularyReviewHistoryItemDto[]>(
      `${this.baseUrl}/vocabulary/${vocabularyId}/history`,
    );
  }
}