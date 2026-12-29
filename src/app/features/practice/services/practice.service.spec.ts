import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { ReviewQuality } from '../../../core/models/enums';
import {
  DailyProgressSnapshotDto,
  GrammarReviewOutcomeDto,
  ReviewQueueDto,
  VocabularyReviewHistoryItemDto,
  VocabularyReviewOutcomeDto,
} from '../models/practice.models';
import { PracticeService } from './practice.service';

const SAMPLE_PROGRESS: DailyProgressSnapshotDto = {
  localActivityDate: '2026-12-22',
  todayReviewedWordsCount: 6,
  todayReviewedGrammarCount: 2,
  dailyTargetSnapshot: 20,
  isGoalMet: false,
  currentStreakDays: 4,
};

describe('PracticeService', () => {
  let service: PracticeService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PracticeService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('يرسل معاملات التصفية المحددة عند جلب قائمة المراجعة اليومية GET /api/practice/queue', async () => {
    const promise = firstValueFrom(
      service.getReviewQueue({
        learningSourceId: 3,
        includeVocabulary: true,
        includeGrammar: false,
        vocabularyLimit: 25,
        grammarLimit: 10,
      }),
    );

    const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/practice/queue`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('learningSourceId')).toBe('3');
    expect(req.request.params.get('includeVocabulary')).toBe('true');
    expect(req.request.params.get('includeGrammar')).toBe('false');
    expect(req.request.params.get('vocabularyLimit')).toBe('25');
    expect(req.request.params.get('grammarLimit')).toBe('10');

    const response: ReviewQueueDto = {
      totalDueVocabularyCount: 5,
      totalDueGrammarCount: 0,
      dueVocabulary: [],
      dueGrammar: [],
    };
    req.flush(response);

    const result = await promise;
    expect(result.totalDueVocabularyCount).toBe(5);
  });

  it('يرسل تقييم SM-2 وrowVersion عند تسجيل مراجعة كلمة عبر POST /api/practice/vocabulary/{id}/review', async () => {
    const promise = firstValueFrom(
      service.submitVocabularyReview(12, {
        quality: ReviewQuality.CorrectWithHesitation,
        rowVersion: 'card-v1',
      }),
    );

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/practice/vocabulary/12/review`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      quality: ReviewQuality.CorrectWithHesitation,
      rowVersion: 'card-v1',
    });

    const outcome: VocabularyReviewOutcomeDto = {
      vocabularyItemId: 12,
      repetitionCount: 2,
      intervalDays: 6,
      easeFactor: 2.5,
      masteryScore: 3,
      isMastered: false,
      lastReviewedAtUtc: '2026-12-22T20:00:00Z',
      nextReviewAtUtc: '2026-12-28T20:00:00Z',
      newRowVersion: 'card-v2',
      progress: SAMPLE_PROGRESS,
    };
    req.flush(outcome);

    const result = await promise;
    expect(result.intervalDays).toBe(6);
    expect(result.progress.currentStreakDays).toBe(4);
  });

  it('يرسل isCorrect وrowVersion عند تسجيل مراجعة قاعدة عبر POST /api/practice/grammar/{id}/review', async () => {
    const promise = firstValueFrom(
      service.submitGrammarReview(7, {
        isCorrect: true,
        rowVersion: 'grammar-v1',
      }),
    );

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/practice/grammar/7/review`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      isCorrect: true,
      rowVersion: 'grammar-v1',
    });

    const outcome: GrammarReviewOutcomeDto = {
      grammarNoteId: 7,
      masteryScore: 4,
      isMastered: true,
      lastReviewedAtUtc: '2026-12-22T20:00:00Z',
      nextReviewAtUtc: '2026-12-29T20:00:00Z',
      newRowVersion: 'grammar-v2',
      progress: { ...SAMPLE_PROGRESS, isGoalMet: true },
    };
    req.flush(outcome);

    const result = await promise;
    expect(result.isMastered).toBe(true);
    expect(result.progress.isGoalMet).toBe(true);
  });

  it('يجلب السجل التاريخي لمراجعات كلمة عبر GET /api/practice/vocabulary/{id}/history', async () => {
    const promise = firstValueFrom(service.getVocabularyHistory(12));

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/practice/vocabulary/12/history`);
    expect(req.request.method).toBe('GET');

    const history: VocabularyReviewHistoryItemDto[] = [
      {
        id: 100,
        reviewedAtUtc: '2026-12-22T20:00:00Z',
        quality: ReviewQuality.PerfectRecall,
        previousIntervalDays: 1,
        newIntervalDays: 6,
        previousEaseFactor: 2.5,
        newEaseFactor: 2.6,
        previousMasteryScore: 2,
        newMasteryScore: 3,
      },
    ];
    req.flush(history);

    const result = await promise;
    expect(result).toHaveLength(1);
    expect(result[0].newIntervalDays).toBe(6);
  });
});