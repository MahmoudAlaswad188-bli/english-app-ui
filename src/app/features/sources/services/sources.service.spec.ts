import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import {
  CefrLevel,
  SourceDeleteMode,
  SourceStatus,
  SourceType,
} from '../../../core/models/enums';
import {
  CloneSourceResultDto,
  SourceDto,
} from '../models/sources.models';
import { SourcesService } from './sources.service';

const SAMPLE_SOURCE: SourceDto = {
  id: 10,
  title: 'The Big Sleep',
  authorOrCreator: 'Raymond Chandler',
  publisher: 'Oxford Bookworms',
  type: SourceType.Novel,
  targetLevel: CefrLevel.B2,
  status: SourceStatus.InProgress,
  coverColorHex: '#0F766E',
  coverImagePath: null,
  sourceUrl: null,
  totalPages: 96,
  currentPage: 40,
  totalDurationSeconds: null,
  currentPositionSeconds: null,
  startedAtUtc: '2026-12-01T10:00:00Z',
  completedAtUtc: null,
  isDefaultVault: false,
  isPublicCatalog: false,
  clonedFromSourceId: null,
  uniqueWordsCount: 18,
  contextsCount: 22,
  grammarNotesCount: 5,
  createdAtUtc: '2026-12-01T10:00:00Z',
  updatedAtUtc: '2026-12-20T10:00:00Z',
  rowVersion: 'AAAAAAAAB9E=',
};

describe('SourcesService', () => {
  let service: SourcesService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SourcesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('يرسل معاملات الفلترة غير الفارغة فقط عند جلب المصادر', async () => {
    const promise = firstValueFrom(
      service.getSources({
        search: '  Sleep  ',
        type: SourceType.Novel,
        status: null,
      }),
    );

    const req = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/sources`,
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('search')).toBe('Sleep');
    expect(req.request.params.get('type')).toBe('2');
    expect(req.request.params.has('status')).toBe(false);

    req.flush([SAMPLE_SOURCE]);
    const sources = await promise;
    expect(sources).toHaveLength(1);
    expect(sources[0].title).toBe('The Big Sleep');
  });

  it('يرسل rowVersion مع طلب التعديل PUT وتحديث التقدم PATCH', async () => {
    const updatePromise = firstValueFrom(
      service.updateSource(10, {
        title: 'The Big Sleep (Updated)',
        type: SourceType.Novel,
        targetLevel: CefrLevel.B2,
        status: SourceStatus.InProgress,
        totalPages: 96,
        currentPage: 55,
        rowVersion: 'AAAAAAAAB9E=',
      }),
    );

    const putReq = httpMock.expectOne(`${environment.apiBaseUrl}/sources/10`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body.rowVersion).toBe('AAAAAAAAB9E=');
    putReq.flush({ ...SAMPLE_SOURCE, title: 'The Big Sleep (Updated)', rowVersion: 'AAAAAAAAB9F=' });
    await updatePromise;

    const progressPromise = firstValueFrom(
      service.updateProgress(10, {
        rowVersion: 'AAAAAAAAB9F=',
        currentPage: 70,
        status: SourceStatus.InProgress,
      }),
    );

    const patchReq = httpMock.expectOne(`${environment.apiBaseUrl}/sources/10/progress`);
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({
      rowVersion: 'AAAAAAAAB9F=',
      currentPage: 70,
      status: SourceStatus.InProgress,
    });
    patchReq.flush({ ...SAMPLE_SOURCE, currentPage: 70, rowVersion: 'AAAAAAAAB9G=' });
    await progressPromise;
  });

  it('يرسل معامل mode الإلزامي عند حذف مصدر ويستدعي POST /clone للاستنساخ الذكي', async () => {
    const deletePromise = firstValueFrom(
      service.deleteSource(10, SourceDeleteMode.MoveItemsToDefaultVault),
    );

    const deleteReq = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/sources/10`,
    );
    expect(deleteReq.request.method).toBe('DELETE');
    expect(deleteReq.request.params.get('mode')).toBe('2');
    deleteReq.flush(null, { status: 204, statusText: 'No Content' });
    await deletePromise;

    const cloneResponse: CloneSourceResultDto = {
      clonedSource: { ...SAMPLE_SOURCE, id: 25, clonedFromSourceId: 10 },
      createdWordsCount: 12,
      mergedExistingWordsCount: 6,
      clonedContextsCount: 22,
      clonedGrammarNotesCount: 5,
    };

    const clonePromise = firstValueFrom(service.cloneSource(10));
    const cloneReq = httpMock.expectOne(`${environment.apiBaseUrl}/sources/10/clone`);
    expect(cloneReq.request.method).toBe('POST');
    cloneReq.flush(cloneResponse, { status: 201, statusText: 'Created' });

    const result = await clonePromise;
    expect(result.createdWordsCount).toBe(12);
    expect(result.mergedExistingWordsCount).toBe(6);
  });
});