import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { EntityId } from '../../../core/models/auth.models';
import { PagedResult } from '../../../core/models/pagination.model';
import {
  CreateGrammarNoteRequestDto,
  GrammarFilterParams,
  GrammarNoteDto,
  UpdateGrammarNoteRequestDto,
} from '../models/grammar.models';

@Injectable({
  providedIn: 'root',
})
export class GrammarService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/grammar`;

  search(filters?: GrammarFilterParams): Observable<PagedResult<GrammarNoteDto>> {
    let params = new HttpParams();

    const search = filters?.search?.trim();
    if (search) {
      params = params.set('search', search);
    }
    if (filters?.learningSourceId !== null && filters?.learningSourceId !== undefined) {
      params = params.set('learningSourceId', String(filters.learningSourceId));
    }
    const category = filters?.grammarCategory?.trim();
    if (category) {
      params = params.set('grammarCategory', category);
    }
    if (filters?.masteryScore !== null && filters?.masteryScore !== undefined) {
      params = params.set('masteryScore', String(filters.masteryScore));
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
    if (filters?.cefrLevel !== null && filters?.cefrLevel !== undefined) {
      params = params.set('cefrLevel', String(filters.cefrLevel));
    }
    if (filters?.pageNumber !== undefined) {
      params = params.set('pageNumber', String(filters.pageNumber));
    }
    if (filters?.pageSize !== undefined) {
      params = params.set('pageSize', String(filters.pageSize));
    }

    return this.http.get<PagedResult<GrammarNoteDto>>(this.baseUrl, { params });
  }

  getById(id: EntityId): Observable<GrammarNoteDto> {
    return this.http.get<GrammarNoteDto>(`${this.baseUrl}/${id}`);
  }

  create(payload: CreateGrammarNoteRequestDto): Observable<GrammarNoteDto> {
    return this.http.post<GrammarNoteDto>(this.baseUrl, payload);
  }

  update(id: EntityId, payload: UpdateGrammarNoteRequestDto): Observable<GrammarNoteDto> {
    return this.http.put<GrammarNoteDto>(`${this.baseUrl}/${id}`, payload);
  }

  toggleFavorite(id: EntityId): Observable<boolean> {
    return this.http.patch<boolean>(`${this.baseUrl}/${id}/favorite`, {});
  }

  delete(id: EntityId): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}