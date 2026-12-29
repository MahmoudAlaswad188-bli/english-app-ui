import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import {
  CefrLevel,
  LanguageRegister,
  PartOfSpeech,
  SourceStatus,
  SourceType,
  VocabularyEntryType,
} from '../../../../core/models/enums';
import { PagedResult } from '../../../../core/models/pagination.model';
import { SourceDto } from '../../../sources/models/sources.models';
import {
  VocabularyCardDto,
  VocabularyContextDto,
} from '../../models/vocabulary.models';
import { VocabularyPageComponent } from './vocabulary.component';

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
    uniqueWordsCount: 3,
    contextsCount: 4,
    grammarNotesCount: 0,
    createdAtUtc: '2026-12-01T00:00:00Z',
    updatedAtUtc: '2026-12-01T00:00:00Z',
    rowVersion: 'src-v1',
  },
];

const CTX_ONE: VocabularyContextDto = {
  id: 101,
  learningSourceId: 1,
  sourceTitle: 'General Vault',
  sourceType: SourceType.Book,
  isSourceDefaultVault: true,
  originalSourceTitle: 'The Big Sleep',
  originalSourceType: SourceType.Novel,
  partOfSpeech: PartOfSpeech.Noun,
  register: LanguageRegister.Neutral,
  arabicTranslation: 'كتاب',
  englishDefinition: 'A written work',
  contextSentence: 'She picked up the book from the desk.',
  contextTranslation: 'التقطت الكتاب من على المكتب.',
  personalExampleSentence: null,
  pageNumber: 12,
  audioTimestampSeconds: null,
  createdAtUtc: '2026-12-10T00:00:00Z',
  updatedAtUtc: '2026-12-10T00:00:00Z',
  rowVersion: 'ctx-1',
};

const CTX_TWO: VocabularyContextDto = {
  ...CTX_ONE,
  id: 102,
  originalSourceTitle: null,
  originalSourceType: null,
  partOfSpeech: PartOfSpeech.Verb,
  arabicTranslation: 'يحجز',
  contextSentence: 'We need to book a hotel room.',
  rowVersion: 'ctx-2',
};

const CARD_MULTI: VocabularyCardDto = {
  id: 12,
  word: 'Book',
  entryType: VocabularyEntryType.Word,
  phoneticIpa: '/bʊk/',
  collocations: 'book a flight',
  synonyms: null,
  wordFamily: null,
  usageNote: 'يُستخدم اسماً وفعلاً بمعنيين مختلفين.',
  personalNotes: 'مثال ممتاز على تعدد المعاني',
  cefrLevel: CefrLevel.A2,
  isFavorite: false,
  repetitionCount: 3,
  intervalDays: 10,
  easeFactor: 2.5,
  masteryScore: 4,
  isMastered: true,
  isNeverReviewed: false,
  lastReviewedAtUtc: '2026-12-20T00:00:00Z',
  nextReviewAtUtc: '2026-12-30T00:00:00Z',
  createdAtUtc: '2026-12-10T00:00:00Z',
  updatedAtUtc: '2026-12-20T00:00:00Z',
  rowVersion: 'card-v1',
  contexts: [CTX_ONE, CTX_TWO],
  recordings: [],
};

const CARD_SINGLE: VocabularyCardDto = {
  ...CARD_MULTI,
  id: 13,
  word: 'Reluctant',
  phoneticIpa: '/rɪˈlʌk.tənt/',
  isMastered: false,
  isNeverReviewed: true,
  masteryScore: 1,
  contexts: [CTX_ONE],
};

function makePage(
  items: readonly VocabularyCardDto[],
  pageNumber = 1,
  totalPages = 1,
  totalCount = items.length,
): PagedResult<VocabularyCardDto> {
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

describe('VocabularyPageComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [VocabularyPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  function flushInitialLoad(page: PagedResult<VocabularyCardDto>): void {
    httpMock.expectOne(`${environment.apiBaseUrl}/sources`).flush(SAMPLE_SOURCES);
    const vocabReq = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/vocabulary`);
    vocabReq.flush(page);
  }

  it('يعرض البطاقة الموحدة بتعدد السياقات ولقطة المصدر الأصلي بعد النقل إلى General Vault', () => {
    const fixture = TestBed.createComponent(VocabularyPageComponent);
    fixture.detectChanges();
    flushInitialLoad(makePage([CARD_MULTI]));
    fixture.detectChanges();

    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Book');
    expect(text).toContain('/bʊk/');
    expect(text).toContain('2 معانٍ / سياقات');
    expect(text).toContain('كتاب');
    expect(text).toContain('يحجز');
    expect(text).toContain('منقول من المصدر الأصلي');
    expect(text).toContain('The Big Sleep');
  });

  it('يلغي طلب البحث الأقدم عبر switchMap عند إدخال بحث أحدث', () => {
    vi.useFakeTimers();

    const fixture = TestBed.createComponent(VocabularyPageComponent);
    fixture.detectChanges();
    flushInitialLoad(makePage([CARD_MULTI]));
    fixture.detectChanges();

    const searchInput = fixture.nativeElement.querySelector(
      'input[type="search"]',
    ) as HTMLInputElement;

    searchInput.value = 'Book';
    searchInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);

    const req1 = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/vocabulary` && r.params.get('search') === 'Book',
    );
    expect(req1.cancelled).toBe(false);

    searchInput.value = 'Reluctant';
    searchInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);

    expect(req1.cancelled).toBe(true);

    const req2 = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiBaseUrl}/vocabulary` && r.params.get('search') === 'Reluctant',
    );
    req2.flush(makePage([CARD_SINGLE]));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Reluctant');
  });

  it('ينتقل للصفحة التالية عبر الترقيم الصفحي ويبدّل المفضلة عبر PATCH /favorite', () => {
    const fixture = TestBed.createComponent(VocabularyPageComponent);
    fixture.detectChanges();
    flushInitialLoad(makePage([CARD_MULTI], 1, 2, 15));
    fixture.detectChanges();

    const favButton = fixture.nativeElement.querySelector(
      'button[aria-label="إضافة إلى المفضلة"]',
    ) as HTMLButtonElement;
    favButton.click();

    const favReq = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary/12/favorite`);
    expect(favReq.request.method).toBe('PATCH');
    favReq.flush(true);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('button[aria-label="إزالة من المفضلة"]'),
    ).not.toBeNull();

    findButtonByText(fixture.nativeElement, 'التالي')?.click();

    const page2Req = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiBaseUrl}/vocabulary` && r.params.get('pageNumber') === '2',
    );
    page2Req.flush(makePage([CARD_SINGLE], 2, 2, 15));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('صفحة 2 من 2');
  });

  it('يعطّل حذف السياق الأخير في بطاقة بسياق واحد ويسمح بحذف سياق في بطاقة متعددة السياقات', () => {
    const fixture = TestBed.createComponent(VocabularyPageComponent);
    fixture.detectChanges();
    flushInitialLoad(makePage([CARD_SINGLE, CARD_MULTI]));
    fixture.detectChanges();

    // فتح بطاقة بسياق واحد: زر حذف السياق معطّل
    const viewButtons = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).filter((btn) => btn.textContent?.includes('عرض البطاقة'));

    viewButtons[0].click();
    fixture.detectChanges();

    const singleDeleteCtxBtn = fixture.nativeElement.querySelector(
      '[role="dialog"] button[aria-label="حذف السياق"]',
    ) as HTMLButtonElement;
    expect(singleDeleteCtxBtn.disabled).toBe(true);

    findButtonByText(fixture.nativeElement, 'إغلاق')?.click();
    fixture.detectChanges();

    // فتح بطاقة بسياقين: زر حذف السياق مفعّل ويرسل DELETE بعد التأكيد
    viewButtons[1].click();
    fixture.detectChanges();

    const multiDeleteCtxBtns = fixture.nativeElement.querySelectorAll(
      '[role="dialog"] button[aria-label="حذف السياق"]',
    ) as NodeListOf<HTMLButtonElement>;
    expect(multiDeleteCtxBtns[0].disabled).toBe(false);

    multiDeleteCtxBtns[1].click();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حذف السياق')?.click();

    const delCtxReq = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary/12/contexts/102`);
    expect(delCtxReq.request.method).toBe('DELETE');
    delCtxReq.flush(null, { status: 204, statusText: 'No Content' });

    const refreshCardReq = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary/12`);
    refreshCardReq.flush({ ...CARD_MULTI, contexts: [CTX_ONE] });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('المعاني والسياقات (1)');
  });
});