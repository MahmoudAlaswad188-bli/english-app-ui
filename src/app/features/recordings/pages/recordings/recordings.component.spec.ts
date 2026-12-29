import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { PagedResult } from '../../../../core/models/pagination.model';
import { VoiceRecordingDto } from '../../models/recordings.models';
import { RecordingsPageComponent } from './recordings.component';

const REC_ONE: VoiceRecordingDto = {
  id: 4,
  vocabularyItemId: 12,
  vocabularyWord: 'Reluctant',
  grammarNoteId: null,
  grammarRuleTitle: null,
  practicedText: 'He seemed reluctant to answer the question.',
  targetAccent: 'en-GB',
  originalFileName: 'clip-1.webm',
  contentType: 'audio/webm',
  fileSizeInBytes: 24576,
  durationSeconds: 6,
  selfRating: 4,
  notes: 'مخرج حرف R جيد جداً',
  createdAtUtc: '2026-12-23T12:00:00Z',
  updatedAtUtc: '2026-12-23T12:00:00Z',
};

const REC_TWO: VoiceRecordingDto = {
  id: 5,
  vocabularyItemId: null,
  vocabularyWord: null,
  grammarNoteId: 7,
  grammarRuleTitle: 'Past Perfect',
  practicedText: 'His wife had been a good cook.',
  targetAccent: 'en-US',
  originalFileName: 'clip-2.webm',
  contentType: 'audio/webm',
  fileSizeInBytes: 30720,
  durationSeconds: 4,
  selfRating: null,
  notes: null,
  createdAtUtc: '2026-12-23T13:00:00Z',
  updatedAtUtc: '2026-12-23T13:00:00Z',
};

function makePage(
  items: readonly VoiceRecordingDto[],
  pageNumber = 1,
  totalPages = 1,
  totalCount = items.length,
): PagedResult<VoiceRecordingDto> {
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

describe('RecordingsPageComponent', () => {
  let httpMock: HttpTestingController;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let createObjectUrlMock: ReturnType<typeof vi.fn<(obj: Blob | MediaSource) => string>>;
  let revokeObjectUrlMock: ReturnType<typeof vi.fn<(url: string) => void>>;

  beforeEach(() => {
    let seq = 0;
    createObjectUrlMock = vi.fn<(obj: Blob | MediaSource) => string>(
      () => `blob:test-audio-${++seq}`,
    );
    revokeObjectUrlMock = vi.fn<(url: string) => void>();
    URL.createObjectURL = (obj: Blob | MediaSource) => createObjectUrlMock(obj);
    URL.revokeObjectURL = (url: string) => revokeObjectUrlMock(url);

    TestBed.configureTestingModule({
      imports: [RecordingsPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('يجلب البث الصوتي المحمي كـ Blob ويعرض مشغّل audio ويحرّر الرابط عند التدمير', () => {
    const fixture = TestBed.createComponent(RecordingsPageComponent);
    fixture.detectChanges();

    httpMock
      .expectOne((r) => r.url === `${environment.apiBaseUrl}/recordings`)
      .flush(makePage([REC_ONE]));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Reluctant');
    expect(fixture.nativeElement.textContent).toContain('He seemed reluctant to answer the question.');

    findButtonByText(fixture.nativeElement, 'تشغيل التسجيل')?.click();

    const streamReq = httpMock.expectOne(`${environment.apiBaseUrl}/recordings/4/stream`);
    expect(streamReq.request.method).toBe('GET');
    expect(streamReq.request.responseType).toBe('blob');
    streamReq.flush(new Blob(['audio-data'], { type: 'audio/webm' }));
    fixture.detectChanges();

    const audioEl = fixture.nativeElement.querySelector('audio') as HTMLAudioElement | null;
    expect(audioEl).not.toBeNull();
    expect(audioEl?.getAttribute('src')).toBe('blob:test-audio-1');
    expect(createObjectUrlMock).toHaveBeenCalledTimes(1);

    fixture.destroy();
    expect(revokeObjectUrlMock).toHaveBeenCalledWith('blob:test-audio-1');
  });

  it('يرفع ملفاً صوتياً عبر FormData بعد اختياره وإدخال النص المتدرَّب عليه', () => {
    const fixture = TestBed.createComponent(RecordingsPageComponent);
    fixture.detectChanges();

    httpMock
      .expectOne((r) => r.url === `${environment.apiBaseUrl}/recordings`)
      .flush(makePage([]));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'تسجيل صوتي جديد')?.click();
    fixture.detectChanges();

    const textArea = fixture.nativeElement.querySelector(
      'textarea[placeholder*="reluctant"]',
    ) as HTMLTextAreaElement;
    textArea.value = 'Practice makes progress.';
    textArea.dispatchEvent(new Event('input'));

    const fileInput = fixture.nativeElement.querySelector('input[type="file"]') as HTMLInputElement;
    const sampleFile = new File(['audio-bytes'], 'sample.webm', { type: 'audio/webm' });
    Object.defineProperty(fileInput, 'files', { value: [sampleFile], configurable: true });
    fileInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حفظ التسجيل في المختبر')?.click();

    const postReq = httpMock.expectOne(`${environment.apiBaseUrl}/recordings`);
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body instanceof FormData).toBe(true);
    expect((postReq.request.body as FormData).get('practicedText')).toBe('Practice makes progress.');

    postReq.flush(REC_ONE, { status: 201, statusText: 'Created' });

    httpMock
      .expectOne((r) => r.url === `${environment.apiBaseUrl}/recordings`)
      .flush(makePage([REC_ONE]));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('He seemed reluctant to answer the question.');
  });

  it('يحدّث التقييم والملاحظات عبر PATCH ويحذف التسجيل بعد التأكيد', () => {
    const fixture = TestBed.createComponent(RecordingsPageComponent);
    fixture.detectChanges();

    httpMock
      .expectOne((r) => r.url === `${environment.apiBaseUrl}/recordings`)
      .flush(makePage([REC_ONE]));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'تعديل التقييم والملاحظات')?.click();
    fixture.detectChanges();

    const notesTextarea = fixture.nativeElement.querySelector(
      '[role="dialog"] textarea',
    ) as HTMLTextAreaElement;
    notesTextarea.value = 'تحسّن واضح في الإيقاع';
    notesTextarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حفظ التقييم')?.click();

    const patchReq = httpMock.expectOne(`${environment.apiBaseUrl}/recordings/4/feedback`);
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body.notes).toBe('تحسّن واضح في الإيقاع');
    patchReq.flush({ ...REC_ONE, notes: 'تحسّن واضح في الإيقاع' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('تحسّن واضح في الإيقاع');

    const deleteBtn = fixture.nativeElement.querySelector(
      'button[aria-label="حذف التسجيل الصوتي"]',
    ) as HTMLButtonElement;
    deleteBtn.click();
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حذف التسجيل نهائياً')?.click();

    const delReq = httpMock.expectOne(`${environment.apiBaseUrl}/recordings/4`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null, { status: 204, statusText: 'No Content' });

    httpMock
      .expectOne((r) => r.url === `${environment.apiBaseUrl}/recordings`)
      .flush(makePage([]));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('مختبر النطق جاهز لأول تسجيل');
  });

  it('يلغي طلب البحث الأقدم عبر switchMap عند إدخال عبارة أحدث', () => {
    vi.useFakeTimers();

    const fixture = TestBed.createComponent(RecordingsPageComponent);
    fixture.detectChanges();

    httpMock
      .expectOne((r) => r.url === `${environment.apiBaseUrl}/recordings`)
      .flush(makePage([REC_ONE]));
    fixture.detectChanges();

    const searchInput = fixture.nativeElement.querySelector(
      'input[type="search"]',
    ) as HTMLInputElement;

    searchInput.value = 'reluctant';
    searchInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);

    const req1 = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/recordings` && r.params.get('search') === 'reluctant',
    );
    expect(req1.cancelled).toBe(false);

    searchInput.value = 'cook';
    searchInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);

    expect(req1.cancelled).toBe(true);

    const req2 = httpMock.expectOne(
      (r) => r.url === `${environment.apiBaseUrl}/recordings` && r.params.get('search') === 'cook',
    );
    req2.flush(makePage([REC_TWO]));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('His wife had been a good cook.');
  });
});