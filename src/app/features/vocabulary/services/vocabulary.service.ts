import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { EntityId } from '../../../core/models/auth.models';
import { PagedResult } from '../../../core/models/pagination.model';
import {
  CreateVocabularyContextRequestDto,
  CreateVocabularyRequestDto,
  DuplicateCheckResultDto,
  UpdateVocabularyContextRequestDto,
  UpdateVocabularyRequestDto,
  VocabularyCardDto,
  VocabularyContextDto,
  VocabularyFilterParams,
} from '../models/vocabulary.models';

@Injectable({
  providedIn: 'root',
})
export class VocabularyService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/vocabulary`;

  search(filters?: VocabularyFilterParams): Observable<PagedResult<VocabularyCardDto>> {
    let params = new HttpParams();

    const search = filters?.search?.trim();
    if (search) {
      params = params.set('search', search);
    }
    if (filters?.learningSourceId !== null && filters?.learningSourceId !== undefined) {
      params = params.set('learningSourceId', String(filters.learningSourceId));
    }
    if (filters?.masteryScore !== null && filters?.masteryScore !== undefined) {
      params = params.set('masteryScore', String(filters.masteryScore));
    }
    if (filters?.partOfSpeech !== null && filters?.partOfSpeech !== undefined) {
      params = params.set('partOfSpeech', String(filters.partOfSpeech));
    }
    if (filters?.neverReviewedOnly !== null && filters?.neverReviewedOnly !== undefined) {
      params = params.set('neverReviewedOnly', String(filters.neverReviewedOnly));
    }
    if (filters?.masteredOnly !== null && filters?.masteredOnly !== undefined) {
      params = params.set('masteredOnly', String(filters.masteredOnly));
    }
    if (filters?.favoritesOnly !== null && filters?.favoritesOnly !== undefined) {
      params = params.set('favoritesOnly', String(filters.favoritesOnly));
    }
    if (filters?.entryType !== null && filters?.entryType !== undefined) {
      params = params.set('entryType', String(filters.entryType));
    }
    if (filters?.cefrLevel !== null && filters?.cefrLevel !== undefined) {
      params = params.set('cefrLevel', String(filters.cefrLevel));
    }
    if (filters?.pageNumber !== undefined) {
      params = params.set('pageNumber', String(filters.pageNumber));
    }
    if (filters?.pageSize !== undefined) {
      params = params.set('pageSize', String(filters.pageSize));
    }

    return this.http.get<PagedResult<VocabularyCardDto>>(this.baseUrl, { params });
  }

  checkDuplicate(word: string): Observable<DuplicateCheckResultDto> {
    const params = new HttpParams().set('word', word.trim());
    return this.http.get<DuplicateCheckResultDto>(`${this.baseUrl}/check-duplicate`, { params });
  }

  getById(id: EntityId): Observable<VocabularyCardDto> {
    return this.http.get<VocabularyCardDto>(`${this.baseUrl}/${id}`);
  }

  create(payload: CreateVocabularyRequestDto): Observable<VocabularyCardDto> {
    return this.http.post<VocabularyCardDto>(this.baseUrl, payload);
  }

  update(id: EntityId, payload: UpdateVocabularyRequestDto): Observable<VocabularyCardDto> {
    return this.http.put<VocabularyCardDto>(`${this.baseUrl}/${id}`, payload);
  }

  toggleFavorite(id: EntityId): Observable<boolean> {
    return this.http.patch<boolean>(`${this.baseUrl}/${id}/favorite`, {});
  }

  delete(id: EntityId): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  addContext(
    vocabularyId: EntityId,
    payload: CreateVocabularyContextRequestDto,
  ): Observable<VocabularyContextDto> {
    return this.http.post<VocabularyContextDto>(
      `${this.baseUrl}/${vocabularyId}/contexts`,
      payload,
    );
  }

  updateContext(
    vocabularyId: EntityId,
    contextId: EntityId,
    payload: UpdateVocabularyContextRequestDto,
  ): Observable<VocabularyContextDto> {
    return this.http.put<VocabularyContextDto>(
      `${this.baseUrl}/${vocabularyId}/contexts/${contextId}`,
      payload,
    );
  }

  deleteContext(vocabularyId: EntityId, contextId: EntityId): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${vocabularyId}/contexts/${contextId}`);
  }
}