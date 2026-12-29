import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { CefrLevel, SourceStatus, SourceType } from '../../../../core/models/enums';
import { SourceDto } from '../../../sources/models/sources.models';
import { GrammarNoteDto } from '../../models/grammar.models';
import { GrammarFormModalComponent } from './grammar-form-modal.component';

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
    grammarNotesCount: 1,
    createdAtUtc: '2026-12-01T00:00:00Z',
    updatedAtUtc: '2026-12-01T00:00:00Z',
    rowVersion: 'src-v1',
  },
];

const EXISTING_NOTE: GrammarNoteDto = {
  id: 7,
  learningSourceId: 1,
  sourceTitle: 'General Vault',
  sourceType: SourceType.Book,
  isSourceDefaultVault: true,
  originalSourceTitle: null,
  originalSourceType: null,
  ruleTitle: 'Past Perfect for earlier past state',
  grammarCategory: 'Past Tenses',
  contextSentence: 'His wife had been a good cook.',
  highlightedStructure: 'had been',
  whyUsedExplanation: 'للدلالة على حالة انتهت قبل نقطة ماضية أخرى.',
  alternativeComparison: 'مقارنة مع was',
  userImitationSentence: null,
  pageNumber: 12,
  audioTimestampSeconds: null,
  cefrLevel: CefrLevel.B2,
  isFavorite: false,
  masteryScore: 2,
  isMastered: false,
  isNeverReviewed: false,
  lastReviewedAtUtc: '2026-12-19T10:00:00Z',
  nextReviewAtUtc: '2026-12-23T10:00:00Z',
  createdAtUtc: '2026-12-15T10:00:00Z',
  updatedAtUtc: '2026-12-19T10:00:00Z',
  rowVersion: 'grammar-v1',
  recordings: [],
};

const UPDATED_SERVER_NOTE: GrammarNoteDto = {
  ...EXISTING_NOTE,
  ruleTitle: 'Past Perfect (Server Edition)',
  rowVersion: 'grammar-v2',
};

function findButtonByText(root: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find((btn) =>
    btn.textContent?.includes(text),
  );
}

describe('GrammarFormModalComponent ومعالجة 409 Conflict', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GrammarFormModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('يعرض معاينة تظليل آمنة بوسم mark وينشئ قاعدة جديدة عبر POST /api/grammar', () => {
    const fixture = TestBed.createComponent(GrammarFormModalComponent);
    const savedSpy = vi.fn();
    fixture.componentInstance.saved.subscribe(savedSpy);

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('note', null);
    fixture.componentRef.setInput('sources', SAMPLE_SOURCES);
    fixture.detectChanges();

    const titleInput = fixture.nativeElement.querySelector(
      'input[placeholder*="Past Perfect"]',
    ) as HTMLInputElement;
    titleInput.value = 'Past Perfect Usage';
    titleInput.dispatchEvent(new Event('input'));

    findButtonByText(fixture.nativeElement, 'Past Tenses')?.click();

    const sentenceTextarea = fixture.nativeElement.querySelector(
      'textarea[placeholder*="good cook"]',
    ) as HTMLTextAreaElement;
    sentenceTextarea.value = 'His wife had been a <script>good</script> cook.';
    sentenceTextarea.dispatchEvent(new Event('input'));

    const highlightInput = fixture.nativeElement.querySelector(
      'input[placeholder*="had been"]',
    ) as HTMLInputElement;
    highlightInput.value = 'had been';
    highlightInput.dispatchEvent(new Event('input'));

    const whyTextarea = fixture.nativeElement.querySelector(
      'textarea[placeholder*="لماذا اختار الكاتب"]',
    ) as HTMLTextAreaElement;
    whyTextarea.value = 'لإبراز أسبقية الحدث الماضي.';
    whyTextarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    // التحقق من التظليل الآمن بـ <mark> وعدم حقن أي عنصر <script>
    const markEl = fixture.nativeElement.querySelector('mark');
    expect(markEl?.textContent).toBe('had been');
    expect(fixture.nativeElement.querySelector('script')).toBeNull();

    findButtonByText(fixture.nativeElement, 'إضافة القاعدة')?.click();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/grammar`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.ruleTitle).toBe('Past Perfect Usage');
    expect(req.request.body.grammarCategory).toBe('Past Tenses');
    expect(req.request.body.highlightedStructure).toBe('had been');
    expect(req.request.body.learningSourceId).toBe(1);

    req.flush(EXISTING_NOTE, { status: 201, statusText: 'Created' });
    expect(savedSpy).toHaveBeenCalledTimes(1);
  });

  it('يحفظ المسودة عند 409 ولا يستبدلها إلا بعد تأكيد «تحميل نسخة السيرفر»', () => {
    const fixture = TestBed.createComponent(GrammarFormModalComponent);
    const serverLoadedSpy = vi.fn();
    fixture.componentInstance.serverVersionLoaded.subscribe(serverLoadedSpy);

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('note', EXISTING_NOTE);
    fixture.componentRef.setInput('sources', SAMPLE_SOURCES);
    fixture.detectChanges();

    const titleInput = fixture.nativeElement.querySelector(
      'input[placeholder*="Past Perfect"]',
    ) as HTMLInputElement;
    titleInput.value = 'مسودتي المحلية للقاعدة';
    titleInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حفظ التعديلات')?.click();

    const putReq = httpMock.expectOne(`${environment.apiBaseUrl}/grammar/7`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body.rowVersion).toBe('grammar-v1');
    putReq.flush(
      { code: 'GrammarNote.ConcurrencyConflict', description: 'تعارض تزامن', statusCode: 409 },
      { status: 409, statusText: 'Conflict' },
    );

    const getReq = httpMock.expectOne(`${environment.apiBaseUrl}/grammar/7`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(UPDATED_SERVER_NOTE);
    fixture.detectChanges();

    expect(titleInput.value).toBe('مسودتي المحلية للقاعدة');

    findButtonByText(fixture.nativeElement, 'تحميل نسخة السيرفر')?.click();
    fixture.detectChanges();
    expect(titleInput.value).toBe('مسودتي المحلية للقاعدة');

    findButtonByText(fixture.nativeElement, 'نعم، حمّل نسخة السيرفر')?.click();
    fixture.detectChanges();

    expect(titleInput.value).toBe('Past Perfect (Server Edition)');
    expect(serverLoadedSpy).toHaveBeenCalledWith(UPDATED_SERVER_NOTE);
  });

  it('يعيد إرسال المسودة المحلية بـ rowVersion الأحدث فقط بعد تأكيد «اعتماد تعديلاتي»', () => {
    const fixture = TestBed.createComponent(GrammarFormModalComponent);
    const savedSpy = vi.fn();
    fixture.componentInstance.saved.subscribe(savedSpy);

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('note', EXISTING_NOTE);
    fixture.componentRef.setInput('sources', SAMPLE_SOURCES);
    fixture.detectChanges();

    const titleInput = fixture.nativeElement.querySelector(
      'input[placeholder*="Past Perfect"]',
    ) as HTMLInputElement;
    titleInput.value = 'تعديل القاعدة المعتمد';
    titleInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حفظ التعديلات')?.click();

    httpMock.expectOne(`${environment.apiBaseUrl}/grammar/7`).flush(
      { code: 'GrammarNote.ConcurrencyConflict', description: 'تعارض تزامن', statusCode: 409 },
      { status: 409, statusText: 'Conflict' },
    );
    httpMock.expectOne(`${environment.apiBaseUrl}/grammar/7`).flush(UPDATED_SERVER_NOTE);
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'اعتماد تعديلاتي')?.click();
    fixture.detectChanges();
    httpMock.expectNone(`${environment.apiBaseUrl}/grammar/7`);

    findButtonByText(fixture.nativeElement, 'نعم، اعتمد تعديلاتي')?.click();

    const retryPut = httpMock.expectOne(`${environment.apiBaseUrl}/grammar/7`);
    expect(retryPut.request.method).toBe('PUT');
    expect(retryPut.request.body.ruleTitle).toBe('تعديل القاعدة المعتمد');
    expect(retryPut.request.body.rowVersion).toBe('grammar-v2');

    const finalNote: GrammarNoteDto = {
      ...UPDATED_SERVER_NOTE,
      ruleTitle: 'تعديل القاعدة المعتمد',
      rowVersion: 'grammar-v3',
    };
    retryPut.flush(finalNote);

    expect(savedSpy).toHaveBeenCalledWith(finalNote);
  });
});