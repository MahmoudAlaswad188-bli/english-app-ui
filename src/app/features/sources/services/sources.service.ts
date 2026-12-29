import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { EntityId } from '../../../core/models/auth.models';
import { SourceDeleteMode } from '../../../core/models/enums';
import {
  CloneSourceResultDto,
  CreateSourceRequestDto,
  PublicSourceDto,
  SourceDto,
  SourcesFilterParams,
  UpdateSourceProgressRequestDto,
  UpdateSourceRequestDto,
} from '../models/sources.models';

@Injectable({
  providedIn: 'root',
})
export class SourcesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/sources`;

  getSources(filters?: SourcesFilterParams): Observable<SourceDto[]> {
    let params = new HttpParams();

    const search = filters?.search?.trim();
    if (search) {
      params = params.set('search', search);
    }
    if (filters?.type !== null && filters?.type !== undefined) {
      params = params.set('type', String(filters.type));
    }
    if (filters?.status !== null && filters?.status !== undefined) {
      params = params.set('status', String(filters.status));
    }

    return this.http.get<SourceDto[]>(this.baseUrl, { params });
  }

  getPublicSources(): Observable<PublicSourceDto[]> {
    return this.http.get<PublicSourceDto[]>(`${this.baseUrl}/public`);
  }

  getSourceById(id: EntityId): Observable<SourceDto> {
    return this.http.get<SourceDto>(`${this.baseUrl}/${id}`);
  }

  createSource(payload: CreateSourceRequestDto): Observable<SourceDto> {
    return this.http.post<SourceDto>(this.baseUrl, payload);
  }

  updateSource(id: EntityId, payload: UpdateSourceRequestDto): Observable<SourceDto> {
    return this.http.put<SourceDto>(`${this.baseUrl}/${id}`, payload);
  }

  updateProgress(
    id: EntityId,
    payload: UpdateSourceProgressRequestDto,
  ): Observable<SourceDto> {
    return this.http.patch<SourceDto>(`${this.baseUrl}/${id}/progress`, payload);
  }

  deleteSource(id: EntityId, mode: SourceDeleteMode): Observable<void> {
    const params = new HttpParams().set('mode', String(mode));
    return this.http.delete<void>(`${this.baseUrl}/${id}`, { params });
  }

  cloneSource(id: EntityId): Observable<CloneSourceResultDto> {
    return this.http.post<CloneSourceResultDto>(`${this.baseUrl}/${id}/clone`, {});
  }
}