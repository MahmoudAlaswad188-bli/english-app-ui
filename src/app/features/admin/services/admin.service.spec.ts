import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { CefrLevel, SourceType } from '../../../core/models/enums';
import { PagedResult } from '../../../core/models/pagination.model';
import {
  AdminCatalogSourceDto,
  AdminSystemStatsDto,
  AdminUserDto,
  AdminUserRole,
} from '../models/admin.models';
import { AdminService } from './admin.service';

const SAMPLE_STATS: AdminSystemStatsDto = {
  totalUsersCount: 14,
  activeUsersCount: 12,
  disabledUsersCount: 2,
  publicCatalogSourcesCount: 3,
  totalVocabularyItemsCount: 420,
  totalGrammarNotesCount: 95,
  totalVoiceRecordingsCount: 64,
};

const SAMPLE_USER: AdminUserDto = {
  id: 5,
  fullName: 'أحمد العلي',
  email: 'ahmad@example.com',
  role: AdminUserRole.User,
  isActive: true,
  preferredAccent: 'en-GB',
  timeZoneId: 'Asia/Damascus',
  currentStreakDays: 6,
  lastPracticeDateLocal: '2026-12-23',
  sourcesCount: 4,
  vocabularyCount: 55,
  grammarNotesCount: 12,
  voiceRecordingsCount: 8,
  createdAtUtc: '2026-11-01T10:00:00Z',
  updatedAtUtc: '2026-12-23T10:00:00Z',
};

const SAMPLE_CATALOG_SOURCE: AdminCatalogSourceDto = {
  id: 10,
  ownerUserId: 1,
  ownerFullName: 'محمود الأسود',
  title: 'The Big Sleep',
  authorOrCreator: 'Raymond Chandler',
  type: SourceType.Novel,
  targetLevel: CefrLevel.B2,
  isPublicCatalog: true,
  uniqueWordsCount: 48,
  contextsCount: 62,
  grammarNotesCount: 14,
  clonedUsersCount: 9,
  updatedAtUtc: '2026-12-22T18:00:00Z',
  rowVersion: 'src-v1',
};

describe('AdminService', () => {
  let service: AdminService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdminService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('يجلب مؤشرات النظام العامة من GET /api/admin/stats', async () => {
    const promise = firstValueFrom(service.getSystemStats());

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/admin/stats`);
    expect(req.request.method).toBe('GET');
    req.flush(SAMPLE_STATS);

    const result = await promise;
    expect(result.totalUsersCount).toBe(14);
    expect(result.publicCatalogSourcesCount).toBe(3);
  });

  it('يرسل معاملات البحث والفلترة والترقيم الصفحي النشطة فقط في GET /api/admin/users', async () => {
    const promise = firstValueFrom(
      service.getUsers({
        search: '  ahmad  ',
        isActive: true,
        role: AdminUserRole.User,
        pageNumber: 2,
        pageSize: 15,
      }),
    );

    const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/admin/users`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('search')).toBe('ahmad');
    expect(req.request.params.get('isActive')).toBe('true');
    expect(req.request.params.get('role')).toBe('1');
    expect(req.request.params.get('pageNumber')).toBe('2');
    expect(req.request.params.get('pageSize')).toBe('15');

    const paged: PagedResult<AdminUserDto> = {
      items: [SAMPLE_USER],
      pageNumber: 2,
      pageSize: 15,
      totalCount: 16,
      totalPages: 2,
      hasPreviousPage: true,
      hasNextPage: false,
    };
    req.flush(paged);

    const result = await promise;
    expect(result.items).toHaveLength(1);
    expect(result.items[0].email).toBe('ahmad@example.com');
  });

  it('يغيّر حالة تفعيل المستخدم عبر PATCH /api/admin/users/{id}/status', async () => {
    const promise = firstValueFrom(service.setUserActiveStatus(5, { isActive: false }));

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/admin/users/5/status`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ isActive: false });
    req.flush({ ...SAMPLE_USER, isActive: false });

    const updated = await promise;
    expect(updated.isActive).toBe(false);
  });

  it('يجلب المكتبة العامة ويغيّر حالة نشر المصدر مع تمرير rowVersion عبر PATCH', async () => {
    const catalogPromise = firstValueFrom(service.getPublicCatalogSources());
    const getReq = httpMock.expectOne(`${environment.apiBaseUrl}/admin/catalog`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush([SAMPLE_CATALOG_SOURCE]);

    const catalog = await catalogPromise;
    expect(catalog).toHaveLength(1);

    const patchPromise = firstValueFrom(
      service.setSourcePublicStatus(10, {
        isPublicCatalog: false,
        rowVersion: 'src-v1',
      }),
    );
    const patchReq = httpMock.expectOne(
      `${environment.apiBaseUrl}/admin/sources/10/public-status`,
    );
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({
      isPublicCatalog: false,
      rowVersion: 'src-v1',
    });
    patchReq.flush({ ...SAMPLE_CATALOG_SOURCE, isPublicCatalog: false, rowVersion: 'src-v2' });

    const updated = await patchPromise;
    expect(updated.isPublicCatalog).toBe(false);
    expect(updated.rowVersion).toBe('src-v2');
  });
});