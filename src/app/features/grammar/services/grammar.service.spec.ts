import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { CefrLevel, SourceType } from '../../../core/models/enums';
import { PagedResult } from '../../../core/models/pagination.model';
import { GrammarNoteDto } from '../models/grammar.models';
import { GrammarService } from './grammar.service';

const SAMPLE_NOTE: GrammarNoteDto = {
  id: 7,
  learningSourceId: 2,
  sourceTitle: 'The Big Sleep',
  sourceType: SourceType.Novel,
  isSourceDefaultVault: false,
  originalSourceTitle: null,
  originalSourceType: null,
  ruleTitle: 'Past Perfect for a state ended before another past point',
  grammarCategory: 'Past Tenses',
  contextSentence: 'His wife had been a good cook.',
  highlightedStructure: 'had been',
  whyUsedExplanation: 'استخدم الكاتب الماضي التام للإشارة إلى حالة انتهت قبل الزمن الماضي الرئيسي في القصة.',
  alternativeComparison: 'استخدام was يدل على ماضٍ بسيط فقط دون إبراز أسبقية زمنية واضحة.',
  userImitationSentence: 'He had been a teacher before moving abroad.',
  pageNumber: 18,
  audioTimestampSeconds: null,
  cefrLevel: CefrLevel.B2,
  isFavorite: false,
  masteryScore: 3,
  isMastered: false,
  isNeverReviewed: false,
  lastReviewedAtUtc: '2026-12-20T10:00:00Z',
  nextReviewAtUtc: '2026-12-24T10:00:00Z',
  createdAtUtc: '2026-12-15T10:00:00Z',
  updatedAtUtc: '2026-12-20T10:00:00Z',
  rowVersion: 'grammar-v1',
  recordings: [],
};

describe('GrammarService', () => {
  let service: GrammarService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(GrammarService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('يرسل معاملات البحث والفلاتر النشطة والترقيم الصفحي فقط في GET /api/grammar', async () => {
    const promise = firstValueFrom(
      service.search({
        search: '  had been  ',
        learningSourceId: 2,
        grammarCategory: '  Past Tenses ',
        cefrLevel: CefrLevel.B2,
        favoritesOnly: true,
        neverReviewedOnly: null,
        pageNumber: 1,
        pageSize: 12,
      }),
    );

    const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/grammar`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('search')).toBe('had been');
    expect(req.request.params.get('learningSourceId')).toBe('2');
    expect(req.request.params.get('grammarCategory')).toBe('Past Tenses');
    expect(req.request.params.get('cefrLevel')).toBe('4');
    expect(req.request.params.get('favoritesOnly')).toBe('true');
    expect(req.request.params.has('neverReviewedOnly')).toBe(false);
    expect(req.request.params.get('pageNumber')).toBe('1');
    expect(req.request.params.get('pageSize')).toBe('12');

    const paged: PagedResult<GrammarNoteDto> = {
      items: [SAMPLE_NOTE],
      pageNumber: 1,
      pageSize: 12,
      totalCount: 1,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    };
    req.flush(paged);

    const result = await promise;
    expect(result.items).toHaveLength(1);
    expect(result.items[0].highlightedStructure).toBe('had been');
  });

  it('ينشئ قاعدة جديدة عبر POST ويعدّلها مع rowVersion عبر PUT', async () => {
    const createPromise = firstValueFrom(
      service.create({
        learningSourceId: 2,
        ruleTitle: SAMPLE_NOTE.ruleTitle,
        grammarCategory: SAMPLE_NOTE.grammarCategory,
        contextSentence: SAMPLE_NOTE.contextSentence,
        highlightedStructure: SAMPLE_NOTE.highlightedStructure,
        whyUsedExplanation: SAMPLE_NOTE.whyUsedExplanation,
        cefrLevel: CefrLevel.B2,
      }),
    );

    const postReq = httpMock.expectOne(`${environment.apiBaseUrl}/grammar`);
    expect(postReq.request.method).toBe('POST');
    postReq.flush(SAMPLE_NOTE, { status: 201, statusText: 'Created' });
    await createPromise;

    const updatePromise = firstValueFrom(
      service.update(7, {
        learningSourceId: 2,
        ruleTitle: 'Updated Title',
        grammarCategory: 'Past Tenses',
        contextSentence: SAMPLE_NOTE.contextSentence,
        highlightedStructure: 'had been',
        whyUsedExplanation: SAMPLE_NOTE.whyUsedExplanation,
        cefrLevel: CefrLevel.B2,
        isFavorite: true,
        rowVersion: 'grammar-v1',
      }),
    );

    const putReq = httpMock.expectOne(`${environment.apiBaseUrl}/grammar/7`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body.rowVersion).toBe('grammar-v1');
    putReq.flush({ ...SAMPLE_NOTE, ruleTitle: 'Updated Title', rowVersion: 'grammar-v2' });
    await updatePromise;
  });

  it('يبدّل المفضلة عبر PATCH ويحذف القاعدة عبر DELETE', async () => {
    const favPromise = firstValueFrom(service.toggleFavorite(7));
    const favReq = httpMock.expectOne(`${environment.apiBaseUrl}/grammar/7/favorite`);
    expect(favReq.request.method).toBe('PATCH');
    favReq.flush(true);
    expect(await favPromise).toBe(true);

    const delPromise = firstValueFrom(service.delete(7));
    const delReq = httpMock.expectOne(`${environment.apiBaseUrl}/grammar/7`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null, { status: 204, statusText: 'No Content' });
    await delPromise;
  });
});