import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import {
  CefrLevel,
  SourceStatus,
  SourceType,
} from '../../../../core/models/enums';
import {
  CloneSourceResultDto,
  PublicSourceDto,
  SourceDto,
} from '../../models/sources.models';
import { SourcesPageComponent } from './sources.component';

const DEFAULT_VAULT: SourceDto = {
  id: 1,
  title: 'General Vault',
  authorOrCreator: null,
  publisher: null,
  type: SourceType.Book,
  targetLevel: CefrLevel.B1,
  status: SourceStatus.InProgress,
  coverColorHex: null,
  coverImagePath: null,
  sourceUrl: null,
  totalPages: null,
  currentPage: null,
  totalDurationSeconds: null,
  currentPositionSeconds: null,
  startedAtUtc: null,
  completedAtUtc: null,
  isDefaultVault: true,
  isPublicCatalog: false,
  clonedFromSourceId: null,
  uniqueWordsCount: 5,
  contextsCount: 6,
  grammarNotesCount: 2,
  createdAtUtc: '2026-12-01T00:00:00Z',
  updatedAtUtc: '2026-12-01T00:00:00Z',
  rowVersion: 'vault-v1',
};

const NOVEL_SOURCE: SourceDto = {
  id: 10,
  title: 'The Big Sleep',
  authorOrCreator: 'Raymond Chandler',
  publisher: 'Oxford Bookworms',
  type: SourceType.Novel,
  targetLevel: CefrLevel.B2,
  status: SourceStatus.InProgress,
  coverColorHex: '#0F766E',
  coverImagePath: null,
  sourceUrl: 'https://example.com/big-sleep',
  totalPages: 96,
  currentPage: 40,
  totalDurationSeconds: null,
  currentPositionSeconds: null,
  startedAtUtc: '2026-12-05T00:00:00Z',
  completedAtUtc: null,
  isDefaultVault: false,
  isPublicCatalog: false,
  clonedFromSourceId: null,
  uniqueWordsCount: 18,
  contextsCount: 21,
  grammarNotesCount: 4,
  createdAtUtc: '2026-12-05T00:00:00Z',
  updatedAtUtc: '2026-12-18T00:00:00Z',
  rowVersion: 'novel-v1',
};

const PUBLIC_SOURCE: PublicSourceDto = {
  id: 99,
  title: 'BBC 6 Minute English — Pack 1',
  authorOrCreator: 'BBC Learning English',
  publisher: 'BBC',
  type: SourceType.Podcast,
  targetLevel: CefrLevel.B1,
  coverColorHex: '#4338CA',
  sourceUrl: null,
  totalPages: null,
  totalDurationSeconds: 3600,
  uniqueWordsCount: 30,
  contextsCount: 36,
  grammarNotesCount: 8,
  isAlreadyClonedByCurrentUser: false,
};

function findButtonByText(root: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find((btn) =>
    btn.textContent?.includes(text),
  );
}

describe('SourcesPageComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SourcesPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('يُظهر شارة الخزنة العامة ويُخفي أزرار التعديل والتقدم والحذف عن General Vault فقط', () => {
    const fixture = TestBed.createComponent(SourcesPageComponent);
    fixture.detectChanges();

    httpMock
      .expectOne(`${environment.apiBaseUrl}/sources`)
      .flush([DEFAULT_VAULT, NOVEL_SOURCE]);
    fixture.detectChanges();

    const cards = Array.from(
      fixture.nativeElement.querySelectorAll('article') as NodeListOf<HTMLElement>,
    );
    expect(cards).toHaveLength(2);

    const vaultCard = cards[0];
    expect(vaultCard.textContent).toContain('الخزنة العامة (افتراضي)');
    expect(vaultCard.querySelector('button[aria-label="تعديل المصدر"]')).toBeNull();
    expect(vaultCard.querySelector('button[aria-label="حذف المصدر"]')).toBeNull();
    expect(vaultCard.textContent).not.toContain('تحديث التقدّم');

    const novelCard = cards[1];
    expect(novelCard.querySelector('button[aria-label="تعديل المصدر"]')).not.toBeNull();
    expect(novelCard.querySelector('button[aria-label="حذف المصدر"]')).not.toBeNull();
    expect(novelCard.textContent).toContain('تحديث التقدّم');
  });

  it('يلغي طلب البحث السابق عبر switchMap عند إدخال بحث أحدث', () => {
    vi.useFakeTimers();

    const fixture = TestBed.createComponent(SourcesPageComponent);
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiBaseUrl}/sources`).flush([NOVEL_SOURCE]);
    fixture.detectChanges();

    const searchInput = fixture.nativeElement.querySelector(
      'input[type="search"]',
    ) as HTMLInputElement;

    searchInput.value = 'Sleep';
    searchInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);

    const firstSearchReq = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/sources` && r.params.get('search') === 'Sleep',
    );
    expect(firstSearchReq.cancelled).toBe(false);

    // كتابة بحث جديد قبل عودة الرد الأول يلغي الطلب الأول عبر switchMap
    searchInput.value = 'Secret';
    searchInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);

    expect(firstSearchReq.cancelled).toBe(true);

    const secondSearchReq = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/sources` && r.params.get('search') === 'Secret',
    );
    secondSearchReq.flush([]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('لا توجد مصادر مطابقة للبحث');
  });

  it('يعالج 409 في تحديث التقدم السريع بإعادة جلب أحدث نسخة دون إعادة إرسال PATCH تلقائياً', () => {
    const fixture = TestBed.createComponent(SourcesPageComponent);
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiBaseUrl}/sources`).flush([NOVEL_SOURCE]);
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'تحديث التقدّم')?.click();
    fixture.detectChanges();

    const pageInput = fixture.nativeElement.querySelector(
      '[role="dialog"] input[type="number"]',
    ) as HTMLInputElement;
    pageInput.value = '60';
    pageInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حفظ التقدّم')?.click();

    const patchReq = httpMock.expectOne(`${environment.apiBaseUrl}/sources/10/progress`);
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body.rowVersion).toBe('novel-v1');
    patchReq.flush(
      { code: 'Source.ConcurrencyConflict', description: 'تعارض تزامن', statusCode: 409 },
      { status: 409, statusText: 'Conflict' },
    );

    // يجب جلب النسخة الأحدث فقط، دون إعادة إرسال PATCH تلقائياً
    httpMock.expectNone(`${environment.apiBaseUrl}/sources/10/progress`);
    const refreshReq = httpMock.expectOne(`${environment.apiBaseUrl}/sources/10`);
    expect(refreshReq.request.method).toBe('GET');
    refreshReq.flush({ ...NOVEL_SOURCE, currentPage: 75, rowVersion: 'novel-v2' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('75 / 96 صفحة');
  });

  it('يرسل mode=2 افتراضياً عند حذف مصدر لنقل المحتويات إلى الخزنة العامة', () => {
    const fixture = TestBed.createComponent(SourcesPageComponent);
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiBaseUrl}/sources`).flush([DEFAULT_VAULT, NOVEL_SOURCE]);
    fixture.detectChanges();

    const deleteBtn = fixture.nativeElement.querySelector(
      'button[aria-label="حذف المصدر"]',
    ) as HTMLButtonElement;
    deleteBtn.click();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حذف المصدر ونقل المحتويات')?.click();

    const deleteReq = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/sources/10` && r.method === 'DELETE',
    );
    expect(deleteReq.request.params.get('mode')).toBe('2');
    deleteReq.flush(null, { status: 204, statusText: 'No Content' });

    // بعد النقل إلى الخزنة العامة يعاد جلب القائمة لتحديث عدّادات General Vault
    httpMock
      .expectOne(`${environment.apiBaseUrl}/sources`)
      .flush([{ ...DEFAULT_VAULT, uniqueWordsCount: 23 }]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('The Big Sleep');
    expect(fixture.nativeElement.textContent).toContain('23 كلمة فريدة');
  });

  it('يجلب المكتبة العامة وينفّذ الاستنساخ الذكي ويعرض ملخص Smart Merge', () => {
    const fixture = TestBed.createComponent(SourcesPageComponent);
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiBaseUrl}/sources`).flush([DEFAULT_VAULT]);
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'المكتبة العامة')?.click();
    fixture.detectChanges();

    const publicReq = httpMock.expectOne(`${environment.apiBaseUrl}/sources/public`);
    expect(publicReq.request.method).toBe('GET');
    publicReq.flush([PUBLIC_SOURCE]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('BBC 6 Minute English — Pack 1');

    findButtonByText(fixture.nativeElement, 'استنساخ إلى مكتبتي')?.click();

    const cloneReq = httpMock.expectOne(`${environment.apiBaseUrl}/sources/99/clone`);
    expect(cloneReq.request.method).toBe('POST');

    const cloneResult: CloneSourceResultDto = {
      clonedSource: {
        ...NOVEL_SOURCE,
        id: 105,
        title: PUBLIC_SOURCE.title,
        clonedFromSourceId: 99,
      },
      createdWordsCount: 22,
      mergedExistingWordsCount: 8,
      clonedContextsCount: 36,
      clonedGrammarNotesCount: 8,
    };
    cloneReq.flush(cloneResult, { status: 201, statusText: 'Created' });
    fixture.detectChanges();

    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Smart Merge');
    expect(text).toContain('22');
    expect(text).toContain('8');
    expect(text).toContain('مُضاف إلى مكتبتك');
  });
});