import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import {
  CefrLevel,
  LanguageRegister,
  PartOfSpeech,
  SourceType,
  VocabularyEntryType,
} from '../../../core/models/enums';
import { PagedResult } from '../../../core/models/pagination.model';
import {
  DuplicateCheckResultDto,
  VocabularyCardDto,
  VocabularyContextDto,
} from '../models/vocabulary.models';
import { VocabularyService } from './vocabulary.service';

const SAMPLE_CONTEXT: VocabularyContextDto = {
  id: 101,
  learningSourceId: 10,
  sourceTitle: 'The Big Sleep',
  sourceType: SourceType.Novel,
  isSourceDefaultVault: false,
  originalSourceTitle: null,
  originalSourceType: null,
  partOfSpeech: PartOfSpeech.Adjective,
  register: LanguageRegister.Neutral,
  arabicTranslation: 'متردد',
  englishDefinition: 'Unwilling and hesitant',
  contextSentence: 'He seemed reluctant to answer the question.',
  contextTranslation: 'بدا متردداً في الإجابة عن السؤال.',
  personalExampleSentence: null,
  pageNumber: 24,
  audioTimestampSeconds: null,
  createdAtUtc: '2026-12-20T10:00:00Z',
  updatedAtUtc: '2026-12-20T10:00:00Z',
  rowVersion: 'ctx-v1',
};

const SAMPLE_CARD: VocabularyCardDto = {
  id: 12,
  word: 'Reluctant',
  entryType: VocabularyEntryType.Word,
  phoneticIpa: '/rɪˈlʌk.tənt/',
  collocations: 'reluctant to admit',
  synonyms: 'hesitant, unwilling',
  wordFamily: 'reluctance, reluctantly',
  usageNote: 'Often followed by an infinitive (to + verb).',
  personalNotes: 'كلمة شائعة في الروايات',
  cefrLevel: CefrLevel.B2,
  isFavorite: false,
  repetitionCount: 2,
  intervalDays: 6,
  easeFactor: 2.5,
  masteryScore: 3,
  isMastered: false,
  isNeverReviewed: false,
  lastReviewedAtUtc: '2026-12-19T12:00:00Z',
  nextReviewAtUtc: '2026-12-25T12:00:00Z',
  createdAtUtc: '2026-12-15T10:00:00Z',
  updatedAtUtc: '2026-12-20T10:00:00Z',
  rowVersion: 'card-v1',
  contexts: [SAMPLE_CONTEXT],
  recordings: [],
};

describe('VocabularyService', () => {
  let service: VocabularyService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(VocabularyService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('يرسل معاملات البحث والفلاتر النشطة والترقيم الصفحي فقط في GET /api/vocabulary', async () => {
    const promise = firstValueFrom(
      service.search({
        search: '  Reluctant  ',
        learningSourceId: 10,
        partOfSpeech: PartOfSpeech.Adjective,
        masteredOnly: false,
        favoritesOnly: true,
        neverReviewedOnly: null,
        pageNumber: 2,
        pageSize: 20,
      }),
    );

    const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/vocabulary`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('search')).toBe('Reluctant');
    expect(req.request.params.get('learningSourceId')).toBe('10');
    expect(req.request.params.get('partOfSpeech')).toBe('3');
    expect(req.request.params.get('masteredOnly')).toBe('false');
    expect(req.request.params.get('favoritesOnly')).toBe('true');
    expect(req.request.params.has('neverReviewedOnly')).toBe(false);
    expect(req.request.params.get('pageNumber')).toBe('2');
    expect(req.request.params.get('pageSize')).toBe('20');

    const paged: PagedResult<VocabularyCardDto> = {
      items: [SAMPLE_CARD],
      pageNumber: 2,
      pageSize: 20,
      totalCount: 21,
      totalPages: 2,
      hasPreviousPage: true,
      hasNextPage: false,
    };
    req.flush(paged);

    const result = await promise;
    expect(result.items).toHaveLength(1);
    expect(result.totalCount).toBe(21);
  });

  it('يفحص التكرار الذكي عبر GET /api/vocabulary/check-duplicate ويبدّل المفضلة عبر PATCH', async () => {
    const dupPromise = firstValueFrom(service.checkDuplicate('  Reluctant '));
    const dupReq = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/vocabulary/check-duplicate`,
    );
    expect(dupReq.request.method).toBe('GET');
    expect(dupReq.request.params.get('word')).toBe('Reluctant');

    const dupResult: DuplicateCheckResultDto = {
      exists: true,
      message: 'هذه الكلمة موجودة لديك بالفعل.',
      existingWord: SAMPLE_CARD,
    };
    dupReq.flush(dupResult);
    expect((await dupPromise).exists).toBe(true);

    const favPromise = firstValueFrom(service.toggleFavorite(12));
    const favReq = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary/12/favorite`);
    expect(favReq.request.method).toBe('PATCH');
    favReq.flush(true);
    expect(await favPromise).toBe(true);
  });

  it('يدير إنشاء وتعديل البطاقة والسياقات مع تمرير rowVersion الصحيح', async () => {
    const updateCardPromise = firstValueFrom(
      service.update(12, {
        word: 'Reluctant',
        entryType: VocabularyEntryType.Word,
        cefrLevel: CefrLevel.B2,
        isFavorite: true,
        rowVersion: 'card-v1',
        usageNote: 'Updated usage note',
      }),
    );

    const putCardReq = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary/12`);
    expect(putCardReq.request.method).toBe('PUT');
    expect(putCardReq.request.body.rowVersion).toBe('card-v1');
    putCardReq.flush({ ...SAMPLE_CARD, isFavorite: true, rowVersion: 'card-v2' });
    await updateCardPromise;

    const addCtxPromise = firstValueFrom(
      service.addContext(12, {
        learningSourceId: 10,
        partOfSpeech: PartOfSpeech.Adjective,
        register: LanguageRegister.Formal,
        arabicTranslation: 'كاره / غير راغب',
        contextSentence: 'She was reluctant to speak.',
      }),
    );
    const postCtxReq = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary/12/contexts`);
    expect(postCtxReq.request.method).toBe('POST');
    postCtxReq.flush({ ...SAMPLE_CONTEXT, id: 102 }, { status: 201, statusText: 'Created' });
    await addCtxPromise;

    const updateCtxPromise = firstValueFrom(
      service.updateContext(12, 101, {
        learningSourceId: 10,
        partOfSpeech: PartOfSpeech.Adjective,
        register: LanguageRegister.Neutral,
        arabicTranslation: 'متردد جداً',
        contextSentence: 'He seemed reluctant to answer the question.',
        rowVersion: 'ctx-v1',
      }),
    );
    const putCtxReq = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary/12/contexts/101`);
    expect(putCtxReq.request.method).toBe('PUT');
    expect(putCtxReq.request.body.rowVersion).toBe('ctx-v1');
    putCtxReq.flush({ ...SAMPLE_CONTEXT, arabicTranslation: 'متردد جداً', rowVersion: 'ctx-v2' });
    await updateCtxPromise;

    const deleteCtxPromise = firstValueFrom(service.deleteContext(12, 102));
    const delCtxReq = httpMock.expectOne(`${environment.apiBaseUrl}/vocabulary/12/contexts/102`);
    expect(delCtxReq.request.method).toBe('DELETE');
    delCtxReq.flush(null, { status: 204, statusText: 'No Content' });
    await deleteCtxPromise;
  });
});