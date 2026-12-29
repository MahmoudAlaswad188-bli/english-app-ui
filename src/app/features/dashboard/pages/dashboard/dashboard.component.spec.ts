import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { NETWORK_ERROR_MESSAGE } from '../../../../core/models/api-error.model';
import { SourceType } from '../../../../core/models/enums';
import { DashboardStatsDto } from '../../models/dashboard.models';
import { DashboardComponent } from './dashboard.component';

const POPULATED_STATS: DashboardStatsDto = {
  totalWordsCount: 40,
  totalGrammarNotesCount: 10,
  masteredWordsCount: 20,
  masteredGrammarNotesCount: 5,
  dueVocabularyCount: 7,
  dueGrammarCount: 3,
  reviewedUniqueWordsLast7Days: 18,
  totalWordReviewsLast7Days: 35,
  topVocabularySource: {
    sourceId: 12,
    title: 'The Big Sleep',
    type: SourceType.Novel,
    uniqueWordsCount: 15,
    contextsCount: 19,
  },
  currentStreakDays: 6,
  todayLocalDate: '2026-12-21',
  todayReviewedWordsCount: 12,
  todayReviewedGrammarCount: 3,
  dailyReviewTarget: 20,
  isGoalMetToday: false,
};

const EMPTY_STATS: DashboardStatsDto = {
  totalWordsCount: 0,
  totalGrammarNotesCount: 0,
  masteredWordsCount: 0,
  masteredGrammarNotesCount: 0,
  dueVocabularyCount: 0,
  dueGrammarCount: 0,
  reviewedUniqueWordsLast7Days: 0,
  totalWordReviewsLast7Days: 0,
  topVocabularySource: null,
  currentStreakDays: 0,
  todayLocalDate: '2026-12-21',
  todayReviewedWordsCount: 0,
  todayReviewedGrammarCount: 0,
  dailyReviewTarget: 20,
  isGoalMetToday: false,
};

describe('DashboardComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('يجلب إحصائيات اللوحة ويعرض المستحقات والاستمرارية والهدف اليومي وأغنى مصدر', () => {
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();

    // التحقق من ظهور حالة التحميل قبل وصول الاستجابة
    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).not.toBeNull();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/dashboard/stats`);
    expect(req.request.method).toBe('GET');
    req.flush(POPULATED_STATS);
    fixture.detectChanges();

    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('10 عنصر بانتظارك');
    expect(text).toContain('سلسلة 6 يوم');
    expect(text).toContain('15 / 20');
    expect(text).toContain('The Big Sleep');
    expect(text).toContain('رواية');
    expect(text).toContain('50%');
  });

  it('يعرض الحالة الفارغة الترحيبية عندما لا توجد كلمات أو قواعد بعد', () => {
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();

    httpMock.expectOne(`${environment.apiBaseUrl}/dashboard/stats`).flush(EMPTY_STATS);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('خزنتك اللغوية جاهزة للبداية');
    expect(fixture.nativeElement.textContent).toContain('أضف كلمتك الأولى');
  });

  it('يعرض رسالة خطأ الشبكة ويعيد المحاولة بنجاح عند الضغط على إعادة المحاولة', () => {
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();

    const firstReq = httpMock.expectOne(`${environment.apiBaseUrl}/dashboard/stats`);
    firstReq.error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(NETWORK_ERROR_MESSAGE);

    const retryButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((btn) => btn.textContent?.includes('إعادة المحاولة'));
    retryButton?.click();
    fixture.detectChanges();

    const retryReq = httpMock.expectOne(`${environment.apiBaseUrl}/dashboard/stats`);
    retryReq.flush(POPULATED_STATS);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('The Big Sleep');
  });
});