import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../../environments/environment';
import {
  CefrLevel,
  LanguageRegister,
  PartOfSpeech,
  ReviewQuality,
  SourceStatus,
  SourceType,
  VocabularyEntryType,
} from '../../../../core/models/enums';
import { GrammarNoteDto } from '../../../grammar/models/grammar.models';
import { SourceDto } from '../../../sources/models/sources.models';
import { VocabularyCardDto } from '../../../vocabulary/models/vocabulary.models';
import {
  DailyProgressSnapshotDto,
  GrammarReviewOutcomeDto,
  ReviewQueueDto,
  VocabularyReviewHistoryItemDto,
  VocabularyReviewOutcomeDto,
} from '../../models/practice.models';
import { PracticePageComponent } from './practice.component';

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
    uniqueWordsCount: 1,
    contextsCount: 1,
    grammarNotesCount: 1,
    createdAtUtc: '2026-12-01T00:00:00Z',
    updatedAtUtc: '2026-12-01T00:00:00Z',
    rowVersion: 'src-v1',
  },
];

const DUE_WORD: VocabularyCardDto = {
  id: 12,
  word: 'Reluctant',
  entryType: VocabularyEntryType.Word,
  phoneticIpa: '/rɪˈlʌk.tənt/',
  collocations: 'reluctant to admit',
  synonyms: null,
  wordFamily: null,
  usageNote: 'Often followed by to + infinitive.',
  personalNotes: null,
  cefrLevel: CefrLevel.B2,
  isFavorite: false,
  repetitionCount: 0,
  intervalDays: 0,
  easeFactor: 2.5,
  masteryScore: 1,
  isMastered: false,
  isNeverReviewed: true,
  lastReviewedAtUtc: null,
  nextReviewAtUtc: '2026-12-22T00:00:00Z',
  createdAtUtc: '2026-12-20T00:00:00Z',
  updatedAtUtc: '2026-12-20T00:00:00Z',
  rowVersion: 'word-v1',
  contexts: [
    {
      id: 101,
      learningSourceId: 1,
      sourceTitle: 'General Vault',
      sourceType: SourceType.Book,
      isSourceDefaultVault: true,
      originalSourceTitle: null,
      originalSourceType: null,
      partOfSpeech: PartOfSpeech.Adjective,
      register: LanguageRegister.Neutral,
      arabicTranslation: 'متردد',
      englishDefinition: 'Unwilling and hesitant',
      contextSentence: 'He seemed reluctant to answer.',
      contextTranslation: 'بدا متردداً في الإجابة.',
      personalExampleSentence: null,
      pageNumber: null,
      audioTimestampSeconds: null,
      createdAtUtc: '2026-12-20T00:00:00Z',
      updatedAtUtc: '2026-12-20T00:00:00Z',
      rowVersion: 'ctx-v1',
    },
  ],
  recordings: [],
};

const DUE_GRAMMAR: GrammarNoteDto = {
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
  whyUsedExplanation: 'للدلالة على حالة انتهت قبل الزمن الماضي الرئيسي.',
  alternativeComparison: 'مقارنة مع was',
  userImitationSentence: 'He had been a teacher.',
  pageNumber: null,
  audioTimestampSeconds: null,
  cefrLevel: CefrLevel.B2,
  isFavorite: false,
  masteryScore: 3,
  isMastered: false,
  isNeverReviewed: false,
  lastReviewedAtUtc: '2026-12-20T00:00:00Z',
  nextReviewAtUtc: '2026-12-22T00:00:00Z',
  createdAtUtc: '2026-12-18T00:00:00Z',
  updatedAtUtc: '2026-12-20T00:00:00Z',
  rowVersion: 'grammar-v1',
  recordings: [],
};

const SAMPLE_QUEUE: ReviewQueueDto = {
  totalDueVocabularyCount: 1,
  totalDueGrammarCount: 1,
  dueVocabulary: [DUE_WORD],
  dueGrammar: [DUE_GRAMMAR],
};

const PROGRESS_AFTER_WORD: DailyProgressSnapshotDto = {
  localActivityDate: '2026-12-22',
  todayReviewedWordsCount: 1,
  todayReviewedGrammarCount: 0,
  dailyTargetSnapshot: 2,
  isGoalMet: false,
  currentStreakDays: 3,
};

function findButtonByText(root: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find((btn) =>
    btn.textContent?.includes(text),
  );
}

describe('PracticePageComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PracticePageComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  function flushInitialLoad(queue: ReviewQueueDto = SAMPLE_QUEUE): void {
    httpMock.expectOne(`${environment.apiBaseUrl}/sources`).flush(SAMPLE_SOURCES);
    httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/practice/queue`).flush(queue);
  }

  it('يكمل جلسة مراجعة لمفردة ثم قاعدة ويحدّث الـ Streak والهدف اليومي لحظياً', () => {
    const fixture = TestBed.createComponent(PracticePageComponent);
    fixture.detectChanges();
    flushInitialLoad();
    fixture.detectChanges();

    // قبل الكشف: تظهر الكلمة ويُخفى المعنى وأزرار التقييم
    expect(fixture.nativeElement.textContent).toContain('Reluctant');
    expect(fixture.nativeElement.textContent).not.toContain('متردد');

    findButtonByText(fixture.nativeElement, 'كشف الإجابة')?.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('متردد');
    expect(findButtonByText(fixture.nativeElement, 'نسيتها تماماً')).toBeTruthy();
    expect(findButtonByText(fixture.nativeElement, 'صعب')).toBeTruthy();
    expect(findButtonByText(fixture.nativeElement, 'جيد')).toBeTruthy();
    expect(findButtonByText(fixture.nativeElement, 'سهل')).toBeTruthy();

    // تقييم الكلمة بـ "جيد" (ReviewQuality = 4)
    findButtonByText(fixture.nativeElement, 'جيد')?.click();

    const vocabReviewReq = httpMock.expectOne(
      `${environment.apiBaseUrl}/practice/vocabulary/12/review`,
    );
    expect(vocabReviewReq.request.method).toBe('POST');
    expect(vocabReviewReq.request.body).toEqual({
      quality: ReviewQuality.CorrectWithHesitation,
      rowVersion: 'word-v1',
    });

    const vocabOutcome: VocabularyReviewOutcomeDto = {
      vocabularyItemId: 12,
      repetitionCount: 1,
      intervalDays: 1,
      easeFactor: 2.5,
      masteryScore: 2,
      isMastered: false,
      lastReviewedAtUtc: '2026-12-22T22:00:00Z',
      nextReviewAtUtc: '2026-12-23T22:00:00Z',
      newRowVersion: 'word-v2',
      progress: PROGRESS_AFTER_WORD,
    };
    vocabReviewReq.flush(vocabOutcome);
    fixture.detectChanges();

    // تحديث لحظي للـ Streak والهدف والانتقال إلى بطاقة القاعدة مع تظليل <mark>
    expect(fixture.nativeElement.textContent).toContain('سلسلة 3 يوم');
    expect(fixture.nativeElement.textContent).toContain('1 / 2');
    expect(fixture.nativeElement.querySelector('mark')?.textContent).toBe('had been');

    findButtonByText(fixture.nativeElement, 'كشف الشرح والقاعدة')?.click();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'أتقنتها وتذكّرت السبب')?.click();

    const grammarReviewReq = httpMock.expectOne(
      `${environment.apiBaseUrl}/practice/grammar/7/review`,
    );
    expect(grammarReviewReq.request.method).toBe('POST');
    expect(grammarReviewReq.request.body).toEqual({
      isCorrect: true,
      rowVersion: 'grammar-v1',
    });

    const grammarOutcome: GrammarReviewOutcomeDto = {
      grammarNoteId: 7,
      masteryScore: 4,
      isMastered: true,
      lastReviewedAtUtc: '2026-12-22T22:01:00Z',
      nextReviewAtUtc: '2026-12-29T22:01:00Z',
      newRowVersion: 'grammar-v2',
      progress: {
        ...PROGRESS_AFTER_WORD,
        todayReviewedGrammarCount: 1,
        isGoalMet: true,
      },
    };
    grammarReviewReq.flush(grammarOutcome);
    fixture.detectChanges();

    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('أحسنت! أتممت هذه الجلسة بنجاح');
    expect(text).toContain('أكملت هدفك اليومي');
  });

  it('يجلب ويعرض السجل التاريخي لمراجعات الكلمة عند فتح نافذة السجل', () => {
    const fixture = TestBed.createComponent(PracticePageComponent);
    fixture.detectChanges();
    flushInitialLoad();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'كشف الإجابة')?.click();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'عرض سجل مراجعات هذه الكلمة')?.click();
    fixture.detectChanges();

    const historyReq = httpMock.expectOne(
      `${environment.apiBaseUrl}/practice/vocabulary/12/history`,
    );
    expect(historyReq.request.method).toBe('GET');

    const history: VocabularyReviewHistoryItemDto[] = [
      {
        id: 1,
        reviewedAtUtc: '2026-12-21T18:00:00Z',
        quality: ReviewQuality.PerfectRecall,
        previousIntervalDays: 1,
        newIntervalDays: 6,
        previousEaseFactor: 2.5,
        newEaseFactor: 2.6,
        previousMasteryScore: 2,
        newMasteryScore: 3,
      },
    ];
    historyReq.flush(history);
    fixture.detectChanges();

    const dialogText: string = fixture.nativeElement.querySelector('[role="dialog"]')?.textContent;
    expect(dialogText).toContain('سهل (5)');
    expect(dialogText).toContain('1 ← 6 يوم');
  });

  it('يعالج 409 Conflict عند تقييم بطاقة بإعادة جلب القائمة دون إعادة إرسال المراجعة تلقائياً', () => {
    const fixture = TestBed.createComponent(PracticePageComponent);
    fixture.detectChanges();
    flushInitialLoad();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'كشف الإجابة')?.click();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'سهل')?.click();

    const reviewReq = httpMock.expectOne(
      `${environment.apiBaseUrl}/practice/vocabulary/12/review`,
    );
    reviewReq.flush(
      { code: 'Vocabulary.ConcurrencyConflict', description: 'تعارض تزامن', statusCode: 409 },
      { status: 409, statusText: 'Conflict' },
    );

    // لا يعاد إرسال POST تلقائياً بل يُعاد جلب GET /practice/queue فقط
    httpMock.expectNone(`${environment.apiBaseUrl}/practice/vocabulary/12/review`);

    const reloadReq = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/practice/queue`,
    );
    expect(reloadReq.request.method).toBe('GET');
    reloadReq.flush({
      totalDueVocabularyCount: 0,
      totalDueGrammarCount: 1,
      dueVocabulary: [],
      dueGrammar: [DUE_GRAMMAR],
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('mark')?.textContent).toBe('had been');
  });

  it('يعرض الحالة الفارغة الهادئة عندما لا توجد بطاقات مستحقة للمراجعة', () => {
    const fixture = TestBed.createComponent(PracticePageComponent);
    fixture.detectChanges();
    flushInitialLoad({
      totalDueVocabularyCount: 0,
      totalDueGrammarCount: 0,
      dueVocabulary: [],
      dueGrammar: [],
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('لا توجد بطاقات مستحقة للمراجعة الآن');
  });
});