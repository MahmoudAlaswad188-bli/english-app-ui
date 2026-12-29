import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { PagedResult } from '../../../core/models/pagination.model';
import { VoiceRecordingDto } from '../models/recordings.models';
import { RecordingsService } from './recordings.service';

const SAMPLE_RECORDING: VoiceRecordingDto = {
  id: 4,
  vocabularyItemId: 12,
  vocabularyWord: 'Reluctant',
  grammarNoteId: null,
  grammarRuleTitle: null,
  practicedText: 'He seemed reluctant to answer the question.',
  targetAccent: 'en-GB',
  originalFileName: 'shadowing-1.webm',
  contentType: 'audio/webm',
  fileSizeInBytes: 42800,
  durationSeconds: 5,
  selfRating: 4,
  notes: 'مخرج حرف R تحسّن في نهاية الجملة',
  createdAtUtc: '2026-12-23T12:00:00Z',
  updatedAtUtc: '2026-12-23T12:00:00Z',
};

describe('RecordingsService', () => {
  let service: RecordingsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RecordingsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('يرسل فلاتر البحث واللكنة والترقيم الصفحي النشطة فقط في GET /api/recordings', async () => {
    const promise = firstValueFrom(
      service.getAll({
        search: '  reluctant  ',
        vocabularyItemId: 12,
        targetAccent: 'en-GB',
        unlinkedOnly: null,
        pageNumber: 1,
        pageSize: 12,
      }),
    );

    const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/recordings`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('search')).toBe('reluctant');
    expect(req.request.params.get('vocabularyItemId')).toBe('12');
    expect(req.request.params.get('targetAccent')).toBe('en-GB');
    expect(req.request.params.has('unlinkedOnly')).toBe(false);
    expect(req.request.params.get('pageNumber')).toBe('1');
    expect(req.request.params.get('pageSize')).toBe('12');

    const paged: PagedResult<VoiceRecordingDto> = {
      items: [SAMPLE_RECORDING],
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
    expect(result.items[0].vocabularyWord).toBe('Reluctant');
  });

  it('يرفع التسجيل الصوتي عبر FormData إلى POST /api/recordings بالحقول الصحيحة', async () => {
    const audioBlob = new Blob(['fake-audio-bytes'], { type: 'audio/webm' });

    const promise = firstValueFrom(
      service.upload({
        file: audioBlob,
        fileName: 'clip.webm',
        practicedText: '  He seemed reluctant.  ',
        targetAccent: 'en-GB',
        durationSeconds: 4.6,
        vocabularyItemId: 12,
        selfRating: 4,
        notes: '  نبرة واضحة  ',
      }),
    );

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/recordings`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body instanceof FormData).toBe(true);

    const body = req.request.body as FormData;
    expect(body.get('practicedText')).toBe('He seemed reluctant.');
    expect(body.get('targetAccent')).toBe('en-GB');
    expect(body.get('durationSeconds')).toBe('5');
    expect(body.get('vocabularyItemId')).toBe('12');
    expect(body.has('grammarNoteId')).toBe(false);
    expect(body.get('selfRating')).toBe('4');
    expect(body.get('notes')).toBe('نبرة واضحة');
    expect(body.get('file')).toBeTruthy();

    req.flush(SAMPLE_RECORDING, { status: 201, statusText: 'Created' });
    const created = await promise;
    expect(created.id).toBe(4);
  });

  it('يجلب البث المحمي كـ Blob عبر GET /api/recordings/{id}/stream', async () => {
    const promise = firstValueFrom(service.getAudioBlob(4));

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/recordings/4/stream`);
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');

    const streamBlob = new Blob(['binary-audio'], { type: 'audio/webm' });
    req.flush(streamBlob);

    const result = await promise;
    expect(result).toBeInstanceOf(Blob);
    expect(result.size).toBe(streamBlob.size);
  });

  it('يحدّث التقييم الذاتي والملاحظات عبر PATCH /feedback ويحذف التسجيل عبر DELETE', async () => {
    const patchPromise = firstValueFrom(
      service.updateFeedback(4, {
        selfRating: 5,
        notes: 'نطق متقن تماماً',
      }),
    );

    const patchReq = httpMock.expectOne(`${environment.apiBaseUrl}/recordings/4/feedback`);
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({
      selfRating: 5,
      notes: 'نطق متقن تماماً',
    });
    patchReq.flush({ ...SAMPLE_RECORDING, selfRating: 5, notes: 'نطق متقن تماماً' });

    const updated = await patchPromise;
    expect(updated.selfRating).toBe(5);

    const deletePromise = firstValueFrom(service.delete(4));
    const deleteReq = httpMock.expectOne(`${environment.apiBaseUrl}/recordings/4`);
    expect(deleteReq.request.method).toBe('DELETE');
    deleteReq.flush(null, { status: 204, statusText: 'No Content' });
    await deletePromise;
  });
});