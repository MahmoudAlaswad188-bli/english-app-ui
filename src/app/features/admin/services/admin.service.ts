import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { EntityId } from '../../../core/models/auth.models';
import { PagedResult } from '../../../core/models/pagination.model';
import {
  AdminCatalogSourceDto,
  AdminSystemStatsDto,
  AdminUserDto,
  AdminUserFilterParams,
  SetSourcePublicStatusRequestDto,
  SetUserActiveStatusRequestDto,
} from '../models/admin.models';

@Injectable({
  providedIn: 'root',
})
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/admin`;

  getSystemStats(): Observable<AdminSystemStatsDto> {
    return this.http.get<AdminSystemStatsDto>(`${this.baseUrl}/stats`);
  }

  getUsers(filters?: AdminUserFilterParams): Observable<PagedResult<AdminUserDto>> {
    let params = new HttpParams();

    const search = filters?.search?.trim();
    if (search) {
      params = params.set('search', search);
    }
    if (filters?.isActive !== null && filters?.isActive !== undefined) {
      params = params.set('isActive', String(filters.isActive));
    }
    if (filters?.role !== null && filters?.role !== undefined) {
      params = params.set('role', String(filters.role));
    }
    if (filters?.pageNumber !== undefined) {
      params = params.set('pageNumber', String(filters.pageNumber));
    }
    if (filters?.pageSize !== undefined) {
      params = params.set('pageSize', String(filters.pageSize));
    }

    return this.http.get<PagedResult<AdminUserDto>>(`${this.baseUrl}/users`, { params });
  }

  setUserActiveStatus(
    userId: EntityId,
    payload: SetUserActiveStatusRequestDto,
  ): Observable<AdminUserDto> {
    return this.http.patch<AdminUserDto>(`${this.baseUrl}/users/${userId}/status`, payload);
  }

  getPublicCatalogSources(): Observable<AdminCatalogSourceDto[]> {
    return this.http.get<AdminCatalogSourceDto[]>(`${this.baseUrl}/catalog`);
  }

  setSourcePublicStatus(
    sourceId: EntityId,
    payload: SetSourcePublicStatusRequestDto,
  ): Observable<AdminCatalogSourceDto> {
    return this.http.patch<AdminCatalogSourceDto>(
      `${this.baseUrl}/sources/${sourceId}/public-status`,
      payload,
    );
  }
}