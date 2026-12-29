import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { CefrLevel, SourceStatus, SourceType } from '../../../../core/models/enums';
import { PagedResult } from '../../../../core/models/pagination.model';
import { SourceDto } from '../../../sources/models/sources.models';
import { GrammarNoteDto } from '../../models/grammar.models';
import { GrammarPageComponent } from './grammar.component';

const SAMPLE_SOURCES: readonly SourceDto[] = [
  {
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
    uniqueWordsCount: 0,
    contextsCount: 0,
    grammarNotesCount: 2,
    createdAtUtc: '2026-12-01T00:00:00Z',
    updatedAtUtc: '2026-12-01T00:00:00Z',
    rowVersion: 'src-v1',
  },
];

const NOTE_ONE: GrammarNoteDto = {
  id: 7,
  learningSourceId: 1,
  sourceTitle: 'General Vault',
  sourceType: SourceType.Book,
  isSourceDefaultVault: true,
  originalSourceTitle: 'The Big Sleep',
  originalSourceType: SourceType.Novel,
  ruleTitle: 'Past Perfect for earlier past state',
  grammarCategory: 'Past Tenses',
  contextSentence: 'His wife had been a good cook.',
  highlightedStructure: 'had been',
  whyUsedExplanation: 'للدلالة على حالة انتهت قبل الزمن الماضي الرئيسي في السرد.',
  alternativeComparison: 'استخدام was يدل على ماضٍ بسيط دون إبراز الأسبقية.',
  userImitationSentence: 'He had been a teacher before moving abroad.',
  pageNumber: 18,
  audioTimestampSeconds: null,
  cefrLevel: CefrLevel.B2,
  isFavorite: false,
  masteryScore: 4,
  isMastered: true,
  isNeverReviewed: false,
  lastReviewedAtUtc: '2026-12-20T10:00:00Z',
  nextReviewAtUtc: '2026-12-28T10:00:00Z',
  createdAtUtc: '2026-12-15T10:00:00Z',
  updatedAtUtc: '2026-12-20T10:00:00Z',
  rowVersion: 'grammar-v1',
  recordings: [],
};

const NOTE_TWO: GrammarNoteDto = {
  ...NOTE_ONE,
  id: 8,
  originalSourceTitle: null,
  originalSourceType: null,
  ruleTitle: 'Third Conditional for past regrets',
  grammarCategory: 'Conditionals',
  contextSentence: 'If he had studied harder, he would have passed.',
  highlightedStructure: 'would have passed',
  whyUsedExplanation: 'للتعبير عن نتيجة افتراضية لم تحدث في الماضي.',
  masteryScore: 1,
  isMastered: false,
  isNeverReviewed: true,
  rowVersion: 'grammar-v2',
};

function makePage(
  items: readonly GrammarNoteDto[],
  pageNumber = 1,
  totalPages = 1,
  totalCount = items.length,
): PagedResult<GrammarNoteDto> {
  return {
    items,
    pageNumber,
    pageSize: 12,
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

describe('GrammarPageComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GrammarPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  function flushInitialLoad(page: PagedResult<GrammarNoteDto>): void {
    httpMock.expectOne(`${environment.apiBaseUrl}/sources`).flush(SAMPLE_SOURCES);
    httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/grammar`).flush(page);
  }

  it('يعرض بطاقة القاعدة مع تظليل التركيب بوسم mark ولقطة المصدر الأصلي', () => {
    const fixture = TestBed.createComponent(GrammarPageComponent);
    fixture.detectChanges();
    flushInitialLoad(makePage([NOTE_ONE]));
    fixture.detectChanges();

    const markEl = fixture.nativeElement.querySelector('mark');
    expect(markEl?.textContent).toBe('had been');

    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Past Perfect for earlier past state');
    expect(text).toContain('Past Tenses');
    expect(text).toContain('منقولة من المصدر الأصلي');
    expect(text).toContain('The Big Sleep');
  });

  it('يلغي طلب البحث الأقدم عبر switchMap عند إدخال عبارة بحث أحدث', () => {
    vi.useFakeTimers();

    const fixture = TestBed.createComponent(GrammarPageComponent);
    fixture.detectChanges();
    flushInitialLoad(makePage([NOTE_ONE]));
    fixture.detectChanges();

    const searchInput = fixture.nativeElement.querySelector(
      'input[type="search"]',
    ) as HTMLInputElement;

    searchInput.value = 'had been';
    searchInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);

    const req1 = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/grammar` && r.params.get('search') === 'had been',
    );
    expect(req1.cancelled).toBe(false);

    searchInput.value = 'would have';
    searchInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);

    expect(req1.cancelled).toBe(true);

    const req2 = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiBaseUrl}/grammar` && r.params.get('search') === 'would have',
    );
    req2.flush(makePage([NOTE_TWO]));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Third Conditional for past regrets');
  });

  it('يبدّل المفضلة عبر PATCH وينتقل للصفحة التالية عبر الترقيم الصفحي', () => {
    const fixture = TestBed.createComponent(GrammarPageComponent);
    fixture.detectChanges();
    flushInitialLoad(makePage([NOTE_ONE], 1, 2, 15));
    fixture.detectChanges();

    const favBtn = fixture.nativeElement.querySelector(
      'button[aria-label="إضافة إلى المفضلة"]',
    ) as HTMLButtonElement;
    favBtn.click();

    const favReq = httpMock.expectOne(`${environment.apiBaseUrl}/grammar/7/favorite`);
    expect(favReq.request.method).toBe('PATCH');
    favReq.flush(true);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('button[aria-label="إزالة من المفضلة"]'),
    ).not.toBeNull();

    findButtonByText(fixture.nativeElement, 'التالي')?.click();

    const page2Req = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/grammar` && r.params.get('pageNumber') === '2',
    );
    page2Req.flush(makePage([NOTE_TWO], 2, 2, 15));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('صفحة 2 من 2');
  });

  it('يعرض الشرح الكامل ومقارنة البدائل في نافذة التفاصيل ويحذف القاعدة بعد التأكيد', () => {
    const fixture = TestBed.createComponent(GrammarPageComponent);
    fixture.detectChanges();
    flushInitialLoad(makePage([NOTE_ONE]));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'عرض الشرح الكامل')?.click();
    fixture.detectChanges();

    const dialogText: string = fixture.nativeElement.querySelector('[role="dialog"]')?.textContent;
    expect(dialogText).toContain('استخدام was يدل على ماضٍ بسيط');
    expect(dialogText).toContain('He had been a teacher before moving abroad.');

    findButtonByText(fixture.nativeElement, 'إغلاق')?.click();
    fixture.detectChanges();

    const deleteBtn = fixture.nativeElement.querySelector(
      'button[aria-label="حذف القاعدة"]',
    ) as HTMLButtonElement;
    deleteBtn.click();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حذف القاعدة نهائياً')?.click();

    const delReq = httpMock.expectOne(`${environment.apiBaseUrl}/grammar/7`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null, { status: 204, statusText: 'No Content' });

    httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/grammar`).flush(makePage([]));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('بوابة القواعد جاهزة لأول ملاحظة');
  });
});