import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { CefrLevel, SourceStatus, SourceType } from '../../../../core/models/enums';
import { PagedResult } from '../../../../core/models/pagination.model';
import { SourceDto } from '../../../sources/models/sources.models';
import {
  AdminCatalogSourceDto,
  AdminSystemStatsDto,
  AdminUserDto,
  AdminUserRole,
} from '../../models/admin.models';
import { AdminPageComponent } from './admin.component';

const SAMPLE_STATS: AdminSystemStatsDto = {
  totalUsersCount: 10,
  activeUsersCount: 9,
  disabledUsersCount: 1,
  publicCatalogSourcesCount: 2,
  totalVocabularyItemsCount: 300,
  totalGrammarNotesCount: 80,
  totalVoiceRecordingsCount: 45,
};

const USER_ACTIVE: AdminUserDto = {
  id: 5,
  fullName: 'أحمد العلي',
  email: 'ahmad@example.com',
  role: AdminUserRole.User,
  isActive: true,
  preferredAccent: 'en-GB',
  timeZoneId: 'Asia/Damascus',
  currentStreakDays: 4,
  lastPracticeDateLocal: '2026-12-23',
  sourcesCount: 3,
  vocabularyCount: 40,
  grammarNotesCount: 10,
  voiceRecordingsCount: 5,
  createdAtUtc: '2026-11-01T10:00:00Z',
  updatedAtUtc: '2026-12-23T10:00:00Z',
};

const USER_DISABLED: AdminUserDto = {
  ...USER_ACTIVE,
  id: 6,
  fullName: 'سارة حسن',
  email: 'sara@example.com',
  isActive: false,
};

const CATALOG_SOURCE: AdminCatalogSourceDto = {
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
  clonedUsersCount: 7,
  updatedAtUtc: '2026-12-22T18:00:00Z',
  rowVersion: 'cat-v1',
};

const PERSONAL_UNPUBLISHED_SOURCE: SourceDto = {
  id: 11,
  title: 'Chemical Secret',
  authorOrCreator: 'Tim Vicary',
  publisher: 'Oxford',
  type: SourceType.Novel,
  targetLevel: CefrLevel.B1,
  status: SourceStatus.Completed,
  coverColorHex: null,
  coverImagePath: null,
  sourceUrl: null,
  totalPages: 80,
  currentPage: 80,
  totalDurationSeconds: null,
  currentPositionSeconds: null,
  startedAtUtc: null,
  completedAtUtc: null,
  isDefaultVault: false,
  isPublicCatalog: false,
  clonedFromSourceId: null,
  uniqueWordsCount: 30,
  contextsCount: 35,
  grammarNotesCount: 8,
  createdAtUtc: '2026-11-15T00:00:00Z',
  updatedAtUtc: '2026-11-20T00:00:00Z',
  rowVersion: 'pers-v1',
};

function makeUsersPage(
  items: readonly AdminUserDto[],
  pageNumber = 1,
  totalPages = 1,
  totalCount = items.length,
): PagedResult<AdminUserDto> {
  return {
    items,
    pageNumber,
    pageSize: 15,
    totalCount,
    totalPages,
    hasPreviousPage: pageNumber > 1,
    hasNextPage: pageNumber < totalPages,
  };
}

function findButtonByText(root: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find((btn) =>
    btn.textContent?.includes(text),
  );
}

describe('AdminPageComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  function flushInitialLoad(users: readonly AdminUserDto[] = [USER_ACTIVE]): void {
    httpMock.expectOne(`${environment.apiBaseUrl}/admin/stats`).flush(SAMPLE_STATS);
    httpMock
      .expectOne((r) => r.url === `${environment.apiBaseUrl}/admin/users`)
      .flush(makeUsersPage(users));
  }

  it('يعرض مؤشرات النظام وقائمة المستخدمين ويوقف حساب مستخدم بعد التأكيد', () => {
    const fixture = TestBed.createComponent(AdminPageComponent);
    fixture.detectChanges();
    flushInitialLoad([USER_ACTIVE]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('300');
    expect(fixture.nativeElement.textContent).toContain('أحمد العلي');

    findButtonByText(fixture.nativeElement, 'إيقاف الحساب')?.click();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'نعم، أوقف الحساب')?.click();

    const patchReq = httpMock.expectOne(`${environment.apiBaseUrl}/admin/users/5/status`);
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({ isActive: false });
    patchReq.flush({ ...USER_ACTIVE, isActive: false });

    httpMock.expectOne(`${environment.apiBaseUrl}/admin/stats`).flush({
      ...SAMPLE_STATS,
      activeUsersCount: 8,
      disabledUsersCount: 2,
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('موقوف');
    expect(fixture.nativeElement.textContent).toContain('تفعيل الحساب');
  });

  it('يلغي طلب البحث الأقدم في المستخدمين عبر switchMap عند إدخال بحث أحدث', () => {
    vi.useFakeTimers();

    const fixture = TestBed.createComponent(AdminPageComponent);
    fixture.detectChanges();
    flushInitialLoad([USER_ACTIVE]);
    fixture.detectChanges();

    const searchInput = fixture.nativeElement.querySelector(
      'input[type="search"]',
    ) as HTMLInputElement;

    searchInput.value = 'ahmad';
    searchInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);

    const req1 = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/admin/users` && r.params.get('search') === 'ahmad',
    );
    expect(req1.cancelled).toBe(false);

    searchInput.value = 'sara';
    searchInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);

    expect(req1.cancelled).toBe(true);

    const req2 = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/admin/users` && r.params.get('search') === 'sara',
    );
    req2.flush(makeUsersPage([USER_DISABLED]));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('سارة حسن');
  });

  it('يعرض المكتبة العامة والمصادر الجاهزة للنشر وينشر مصدراً شخصياً مع rowVersion', () => {
    const fixture = TestBed.createComponent(AdminPageComponent);
    fixture.detectChanges();
    flushInitialLoad();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'المكتبة العامة')?.click();
    fixture.detectChanges();

    httpMock.expectOne(`${environment.apiBaseUrl}/admin/catalog`).flush([CATALOG_SOURCE]);
    httpMock.expectOne(`${environment.apiBaseUrl}/sources`).flush([PERSONAL_UNPUBLISHED_SOURCE]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('The Big Sleep');
    expect(fixture.nativeElement.textContent).toContain('استنسخه 7 مستخدم');
    expect(fixture.nativeElement.textContent).toContain('Chemical Secret');

    findButtonByText(fixture.nativeElement, 'نشر في المكتبة العامة')?.click();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'نعم، انشر المصدر')?.click();

    const patchReq = httpMock.expectOne(
      `${environment.apiBaseUrl}/admin/sources/11/public-status`,
    );
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({
      isPublicCatalog: true,
      rowVersion: 'pers-v1',
    });
    patchReq.flush({ ...CATALOG_SOURCE, id: 11, title: 'Chemical Secret' });

    httpMock.expectOne(`${environment.apiBaseUrl}/admin/catalog`).flush([
      CATALOG_SOURCE,
      { ...CATALOG_SOURCE, id: 11, title: 'Chemical Secret' },
    ]);
    httpMock.expectOne(`${environment.apiBaseUrl}/sources`).flush([
      { ...PERSONAL_UNPUBLISHED_SOURCE, isPublicCatalog: true },
    ]);
    httpMock.expectOne(`${environment.apiBaseUrl}/admin/stats`).flush({
      ...SAMPLE_STATS,
      publicCatalogSourcesCount: 3,
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('لا توجد مصادر شخصية غير منشورة حالياً');
  });

  it('يعالج 409 Conflict عند سحب مصدر بتحديث القائمة دون إعادة إرسال الطلب تلقائياً', () => {
    const fixture = TestBed.createComponent(AdminPageComponent);
    fixture.detectChanges();
    flushInitialLoad();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'المكتبة العامة')?.click();
    fixture.detectChanges();

    httpMock.expectOne(`${environment.apiBaseUrl}/admin/catalog`).flush([CATALOG_SOURCE]);
    httpMock.expectOne(`${environment.apiBaseUrl}/sources`).flush([]);
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'سحب من المكتبة العامة')?.click();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'نعم، اسحب المصدر')?.click();

    const patchReq = httpMock.expectOne(
      `${environment.apiBaseUrl}/admin/sources/10/public-status`,
    );
    patchReq.flush(
      { code: 'Source.ConcurrencyConflict', description: 'تعارض تزامن', statusCode: 409 },
      { status: 409, statusText: 'Conflict' },
    );

    // لا يعاد إرسال PATCH تلقائياً بل تُحدّث القائمة الأحدث فقط
    httpMock.expectNone(`${environment.apiBaseUrl}/admin/sources/10/public-status`);
    httpMock
      .expectOne(`${environment.apiBaseUrl}/admin/catalog`)
      .flush([{ ...CATALOG_SOURCE, rowVersion: 'cat-v2' }]);
    httpMock.expectOne(`${environment.apiBaseUrl}/sources`).flush([]);
  });
});