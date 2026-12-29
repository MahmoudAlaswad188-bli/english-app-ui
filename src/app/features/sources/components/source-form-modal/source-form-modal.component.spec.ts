import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { CefrLevel, SourceStatus, SourceType } from '../../../../core/models/enums';
import { SourceDto } from '../../models/sources.models';
import { SourceFormModalComponent } from './source-form-modal.component';

const EXISTING_SOURCE: SourceDto = {
  id: 15,
  title: 'Chemical Secret',
  authorOrCreator: 'Tim Vicary',
  publisher: 'Oxford Bookworms',
  type: SourceType.Novel,
  targetLevel: CefrLevel.B1,
  status: SourceStatus.InProgress,
  coverColorHex: '#0F766E',
  coverImagePath: null,
  sourceUrl: null,
  totalPages: 64,
  currentPage: 30,
  totalDurationSeconds: null,
  currentPositionSeconds: null,
  startedAtUtc: '2026-11-01T10:00:00Z',
  completedAtUtc: null,
  isDefaultVault: false,
  isPublicCatalog: false,
  clonedFromSourceId: null,
  uniqueWordsCount: 24,
  contextsCount: 28,
  grammarNotesCount: 4,
  createdAtUtc: '2026-11-01T10:00:00Z',
  updatedAtUtc: '2026-11-20T10:00:00Z',
  rowVersion: 'v1-row-version',
};

const UPDATED_SERVER_SOURCE: SourceDto = {
  ...EXISTING_SOURCE,
  title: 'Chemical Secret (Server Edition)',
  status: SourceStatus.Completed,
  currentPage: 64,
  rowVersion: 'v2-row-version',
};

function findButtonByText(root: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find((btn) =>
    btn.textContent?.includes(text),
  );
}

describe('SourceFormModalComponent ومعالجة 409 Conflict', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SourceFormModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('ينشئ مصدراً جديداً عبر POST /api/sources ويطلق حدث saved', () => {
    const fixture = TestBed.createComponent(SourceFormModalComponent);
    const savedSpy = vi.fn();
    fixture.componentInstance.saved.subscribe(savedSpy);

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('source', null);
    fixture.detectChanges();

    const titleInput = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    titleInput.value = 'The Big Sleep';
    titleInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'إضافة المصدر')?.click();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/sources`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.title).toBe('The Big Sleep');
    expect(req.request.body.type).toBe(SourceType.Book);
    expect(req.request.body.targetLevel).toBe(CefrLevel.B1);
    expect(req.request.body.status).toBe(SourceStatus.InProgress);

    req.flush({ ...EXISTING_SOURCE, id: 20, title: 'The Big Sleep' }, { status: 201, statusText: 'Created' });
    expect(savedSpy).toHaveBeenCalledTimes(1);
  });

  it('يحفظ المسودة عند 409 ويجلب أحدث نسخة ولا يستبدلها إلا بعد تأكيد «تحميل نسخة السيرفر»', () => {
    const fixture = TestBed.createComponent(SourceFormModalComponent);
    const syncedSpy = vi.fn();
    fixture.componentInstance.serverVersionLoaded.subscribe(syncedSpy);

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('source', EXISTING_SOURCE);
    fixture.detectChanges();

    const titleInput = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    titleInput.value = 'مسودتي المحلية غير المحفوظة';
    titleInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حفظ التعديلات')?.click();

    const putReq = httpMock.expectOne(`${environment.apiBaseUrl}/sources/15`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body.rowVersion).toBe('v1-row-version');
    putReq.flush(
      {
        code: 'Source.ConcurrencyConflict',
        description: 'تم تعديل المصدر في نافذة أخرى.',
        statusCode: 409,
      },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();

    // التحقق من جلب أحدث نسخة في الخلفية ومن بقاء المسودة المحلية سليمة
    const getReq = httpMock.expectOne(`${environment.apiBaseUrl}/sources/15`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(UPDATED_SERVER_SOURCE);
    fixture.detectChanges();

    expect(titleInput.value).toBe('مسودتي المحلية غير المحفوظة');
    expect(fixture.nativeElement.textContent).toContain('تم تحديث هذه البيانات في نافذة أخرى');

    // الضغط على «تحميل نسخة السيرفر» يفتح التأكيد أولاً دون تعديل النموذج بعد
    findButtonByText(fixture.nativeElement, 'تحميل نسخة السيرفر')?.click();
    fixture.detectChanges();
    expect(titleInput.value).toBe('مسودتي المحلية غير المحفوظة');

    // بعد التأكيد الصريح فقط تُستبدل الحقول بنسخة السيرفر
    findButtonByText(fixture.nativeElement, 'نعم، حمّل نسخة السيرفر')?.click();
    fixture.detectChanges();

    expect(titleInput.value).toBe('Chemical Secret (Server Edition)');
    expect(syncedSpy).toHaveBeenCalledWith(UPDATED_SERVER_SOURCE);
  });

  it('يعيد إرسال المسودة المحلية بـ rowVersion الجديد فقط بعد تأكيد «اعتماد تعديلاتي»', () => {
    const fixture = TestBed.createComponent(SourceFormModalComponent);
    const savedSpy = vi.fn();
    fixture.componentInstance.saved.subscribe(savedSpy);

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('source', EXISTING_SOURCE);
    fixture.detectChanges();

    const titleInput = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    titleInput.value = 'تعديلي المعتمد';
    titleInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حفظ التعديلات')?.click();

    httpMock.expectOne(`${environment.apiBaseUrl}/sources/15`).flush(
      { code: 'Source.ConcurrencyConflict', description: 'تعارض تزامن', statusCode: 409 },
      { status: 409, statusText: 'Conflict' },
    );
    httpMock.expectOne(`${environment.apiBaseUrl}/sources/15`).flush(UPDATED_SERVER_SOURCE);
    fixture.detectChanges();

    // الضغط على «اعتماد تعديلاتي» يفتح التأكيد أولاً ولا يرسل PUT تلقائياً
    findButtonByText(fixture.nativeElement, 'اعتماد تعديلاتي')?.click();
    fixture.detectChanges();
    httpMock.expectNone(`${environment.apiBaseUrl}/sources/15`);

    // بعد التأكيد الصريح يُرسل PUT بالمسودة المحلية وrowVersion الجديد
    findButtonByText(fixture.nativeElement, 'نعم، اعتمد تعديلاتي')?.click();

    const retryPut = httpMock.expectOne(`${environment.apiBaseUrl}/sources/15`);
    expect(retryPut.request.method).toBe('PUT');
    expect(retryPut.request.body.title).toBe('تعديلي المعتمد');
    expect(retryPut.request.body.rowVersion).toBe('v2-row-version');

    const finalResponse: SourceDto = {
      ...UPDATED_SERVER_SOURCE,
      title: 'تعديلي المعتمد',
      rowVersion: 'v3-row-version',
    };
    retryPut.flush(finalResponse);

    expect(savedSpy).toHaveBeenCalledWith(finalResponse);
  });

  it('يحفظ المسودة ويعرض إعادة محاولة الجلب إذا تعذّر جلب أحدث نسخة بعد 409', () => {
    const fixture = TestBed.createComponent(SourceFormModalComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('source', EXISTING_SOURCE);
    fixture.detectChanges();

    const titleInput = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    titleInput.value = 'مسودة محمية من الفقد';
    titleInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    findButtonByText(fixture.nativeElement, 'حفظ التعديلات')?.click();

    httpMock.expectOne(`${environment.apiBaseUrl}/sources/15`).flush(
      { code: 'Source.ConcurrencyConflict', description: 'تعارض تزامن', statusCode: 409 },
      { status: 409, statusText: 'Conflict' },
    );

    // فشل جلب أحدث نسخة في الخلفية
    httpMock
      .expectOne(`${environment.apiBaseUrl}/sources/15`)
      .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    fixture.detectChanges();

    expect(titleInput.value).toBe('مسودة محمية من الفقد');
    const retryButton = findButtonByText(fixture.nativeElement, 'إعادة محاولة جلب أحدث نسخة');
    expect(retryButton).toBeTruthy();

    retryButton?.click();
    const retryGet = httpMock.expectOne(`${environment.apiBaseUrl}/sources/15`);
    expect(retryGet.request.method).toBe('GET');
    retryGet.flush(UPDATED_SERVER_SOURCE);
    fixture.detectChanges();

    expect(titleInput.value).toBe('مسودة محمية من الفقد');
    expect(findButtonByText(fixture.nativeElement, 'اعتماد تعديلاتي')).toBeTruthy();
  });
});