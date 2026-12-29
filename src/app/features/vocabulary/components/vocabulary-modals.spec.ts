import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import {
  CefrLevel,
  LanguageRegister,
  PartOfSpeech,
  SourceStatus,
  SourceType,
  VocabularyEntryType,
} from '../../../core/models/enums';
import { SourceDto } from '../../sources/models/sources.models';
import {
  DuplicateCheckResultDto,
  VocabularyCardDto,
  VocabularyContextDto,
} from '../models/vocabulary.models';
import { VocabularyContextModalComponent } from './vocabulary-context-modal/vocabulary-context-modal.component';
import { VocabularyFormModalComponent } from './vocabulary-form-modal/vocabulary-form-modal.component';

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
    uniqueWordsCount: 2,
    contextsCount: 2,
    grammarNotesCount: 0,
    createdAtUtc: '2026-12-01T00:00:00Z',
    updatedAtUtc: '2026-12-01T00:00:00Z',
    rowVersion: 'src-v1',
  },
];

const SAMPLE_CONTEXT: VocabularyContextDto = {
  id: 101,
  learningSourceId: 1,
  sourceTitle: 'General Vault',
  sourceType: SourceType.Book,
  isSourceDefaultVault: true,
  originalSourceTitle: null,
  originalSourceType: null,
  partOfSpeech: PartOfSpeech.Noun,
  register: LanguageRegister.Neutral,
  arabicTranslation: 'كتاب',
  englishDefinition: null,
  contextSentence: 'I finished reading the book.',
  contextTranslation: null,
  personalExampleSentence: null,
  pageNumber: null,
  audioTimestampSeconds: null,
  createdAtUtc: '2026-12-10T00:00:00Z',
  updatedAtUtc: '2026-12-10T00:00:00Z',
  rowVersion: 'ctx-v1',
};

const SAMPLE_CARD: VocabularyCardDto = {
  id: 12,
  word: 'Book',
  entryType: VocabularyEntryType.Word,
  phoneticIpa: '/bʊk/',
  collocations: null,
  synonyms: null,
  wordFamily: null,
  usageNote: null,
  personalNotes: null,
  cefrLevel: CefrLevel.A2,
  isFavorite: false,
  repetitionCount: 1,
  intervalDays: 1,
  easeFactor: 2.5,
  masteryScore: 2,
  isMastered: false,
  isNeverReviewed: false,
  lastReviewedAtUtc: '2026-12-15T00:00:00Z',
  nextReviewAtUtc: '2026-12-22T00:00:00Z',
  createdAtUtc: '2026-12-10T00:00:00Z',
  updatedAtUtc: '2026-12-10T00:00:00Z',
  rowVersion: 'card-v1',
  contexts: [SAMPLE_CONTEXT],
  recordings: [],
};

function findButtonByText(root: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find((btn) =>
    btn.textContent?.includes(text),
  );
}

describe('نوافذ المفردات: كشف التكرار الذكي ومعالجة 409 Conflict', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [VocabularyFormModalComponent, VocabularyContextModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('يفحص التكرار الذكي أثناء الكتابة ويعرض خيارَي عرض البطاقة أو إضافة معنى جديد تحتها', () => {
    vi.useFakeTimers();

    const fixture = TestBed.createComponent(VocabularyFormModalComponent);
    const viewSpy = vi.fn();
    const addCtxSpy = vi.fn();
    fixture.componentInstance.viewExistingWord.subscribe(viewSpy);
    fixture.componentInstance.addContextToExistingWord.subscribe(addCtxSpy);

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('card', null);
    fixture.componentRef.setInput('sources', SAMPLE_SOURCES);
    fixture.detectChanges();

    const wordInput = fixture.nativeElement.querySelector(
      'input[placeholder*="Reluctant"]',
    ) as HTMLInputElement;
    wordInput.value = 'Book';
    wordInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(350);

    const dupReq = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiBaseUrl}/vocabulary/check-duplicate` &&
        r.params.get('word') === 'Book',
    );
    const dupResponse: DuplicateCheckResultDto = {
      exists: true,
      message: 'هذه الكلمة موجودة لديك بالفعل.',
      existingWord: SAMPLE_CARD,
    };
    dupReq.flush(dupResponse);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('هذه الكلمة موجودة لديك بالفعل.');
    expect(fixture.nativeElement.textContent).toContain('كتاب');

    findButtonByText(fixture.nativeElement, 'عرض البطاقة الموجودة')?.click();
    expect(viewSpy).toHaveBeenCalledWith(SAMPLE_CARD);

    findButtonByText(fixture.nativeElement, 'إضافة معنى وسياق جديد تحتها')?.click();
    expect(addCtxSpy).toHaveBeenCalledWith(SAMPLE_CARD);
  });

  it('ينشئ بطاقة كلمة جديدة مع سياقها الأول عبر POST /api/vocabulary', () => {
    const fixture = TestBed.createComponent(VocabularyFormModalComponent);
    const savedSpy = vi.fn();
    fixture.componentInstance.saved.subscribe(savedSpy);

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('card', null);
    fixture.componentRef.setInput('sources', SAMPLE_SOURCES);
    fixture.detectChanges();

    const wordInput = fixture.nativeElement.querySelector(
      'input[placeholder*="Reluctant"]',
    ) as HTMLInputElement;
    wordInput.value = 'Reluctant';
    wordInput.dispatchEvent(new Event('input'));

    const meaningInput = fixture.nativeElement.querySelector(
      'input[placeholder*="متردد"]',
    ) as HTMLInputElement;
    meaningInput.value = 'متردد';
    meaningInput.dispatchEvent(new Event('input'));

    const sentenceTextarea = fixture.nativeElement.querySelector(
      'textarea[placeholder*="reluctant"]',
    ) as HTMLTextAreaElement;
    sentenceTextarea.value = 'He seemed reluctant to answer.';
    sentenceTextarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'إضافة الكلمة')?.click();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.word).toBe('Reluctant');
    expect(req.request.body.initialContext.learningSourceId).toBe(1);
    expect(req.request.body.initialContext.arabicTranslation).toBe('متردد');
    expect(req.request.body.initialContext.contextSentence).toBe('He seemed reluctant to answer.');

    req.flush({ ...SAMPLE_CARD, id: 50, word: 'Reluctant' }, { status: 201, statusText: 'Created' });
    expect(savedSpy).toHaveBeenCalledTimes(1);
  });

  it('يحفظ المسودة عند 409 في تعديل البطاقة ويعيد الإرسال بـ rowVersion الجديد بعد التأكيد', () => {
    const fixture = TestBed.createComponent(VocabularyFormModalComponent);
    const savedSpy = vi.fn();
    fixture.componentInstance.saved.subscribe(savedSpy);

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('card', SAMPLE_CARD);
    fixture.componentRef.setInput('sources', SAMPLE_SOURCES);
    fixture.detectChanges();

    const wordInput = fixture.nativeElement.querySelector(
      'input[placeholder*="Reluctant"]',
    ) as HTMLInputElement;
    wordInput.value = 'Booking';
    wordInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حفظ التعديلات')?.click();

    const putReq = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary/12`);
    expect(putReq.request.body.rowVersion).toBe('card-v1');
    putReq.flush(
      { code: 'Vocabulary.ConcurrencyConflict', description: 'تعارض تزامن', statusCode: 409 },
      { status: 409, statusText: 'Conflict' },
    );

    const getReq = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary/12`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush({ ...SAMPLE_CARD, word: 'Book (Server)', rowVersion: 'card-v2' });
    fixture.detectChanges();

    // بقاء المسودة المحلية سليمة تماماً
    expect(wordInput.value).toBe('Booking');

    findButtonByText(fixture.nativeElement, 'اعتماد تعديلاتي')?.click();
    fixture.detectChanges();
    httpMock.expectNone(`${environment.apiBaseUrl}/vocabulary/12`);

    findButtonByText(fixture.nativeElement, 'نعم، اعتمد تعديلاتي')?.click();

    const retryPut = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary/12`);
    expect(retryPut.request.method).toBe('PUT');
    expect(retryPut.request.body.word).toBe('Booking');
    expect(retryPut.request.body.rowVersion).toBe('card-v2');
    retryPut.flush({ ...SAMPLE_CARD, word: 'Booking', rowVersion: 'card-v3' });

    expect(savedSpy).toHaveBeenCalledTimes(1);
  });

  it('يحفظ المسودة عند 409 في تعديل السياق ويستبدلها فقط بعد تأكيد «تحميل نسخة السيرفر»', () => {
    const fixture = TestBed.createComponent(VocabularyContextModalComponent);
    const serverLoadedSpy = vi.fn();
    fixture.componentInstance.serverCardLoaded.subscribe(serverLoadedSpy);

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('vocabularyCard', SAMPLE_CARD);
    fixture.componentRef.setInput('context', SAMPLE_CONTEXT);
    fixture.componentRef.setInput('sources', SAMPLE_SOURCES);
    fixture.detectChanges();

    const meaningInput = fixture.nativeElement.querySelector(
      'input[placeholder*="يحجز"]',
    ) as HTMLInputElement;
    meaningInput.value = 'معنى محلي غير محفوظ';
    meaningInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حفظ تعديلات السياق')?.click();

    const putCtx = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary/12/contexts/101`);
    expect(putCtx.request.method).toBe('PUT');
    expect(putCtx.request.body.rowVersion).toBe('ctx-v1');
    putCtx.flush(
      { code: 'VocabularyContext.ConcurrencyConflict', description: 'تعارض', statusCode: 409 },
      { status: 409, statusText: 'Conflict' },
    );

    const updatedServerCtx: VocabularyContextDto = {
      ...SAMPLE_CONTEXT,
      arabicTranslation: 'كتاب (نسخة السيرفر)',
      rowVersion: 'ctx-v2',
    };
    const updatedServerCard: VocabularyCardDto = {
      ...SAMPLE_CARD,
      contexts: [updatedServerCtx],
    };

    httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary/12`).flush(updatedServerCard);
    fixture.detectChanges();

    // بقاء المسودة المحلية سليمة
    expect(meaningInput.value).toBe('معنى محلي غير محفوظ');

    findButtonByText(fixture.nativeElement, 'تحميل نسخة السيرفر')?.click();
    fixture.detectChanges();
    expect(meaningInput.value).toBe('معنى محلي غير محفوظ');

    findButtonByText(fixture.nativeElement, 'نعم، حمّل نسخة السيرفر')?.click();
    fixture.detectChanges();

    expect(meaningInput.value).toBe('كتاب (نسخة السيرفر)');
    expect(serverLoadedSpy).toHaveBeenCalledWith(updatedServerCard);
  });
});