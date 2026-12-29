import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CefrLevel,
  PartOfSpeech,
  ReviewQuality,
  SourceDeleteMode,
  VOCABULARY_REVIEW_UI_OPTIONS,
} from '../../../core/models/enums';
import { ToastService } from '../../../core/services/toast.service';
import { UiConfirmationDialogComponent } from '../ui-confirmation-dialog/ui-confirmation-dialog.component';

describe('التعدادات ومكونات الإشعارات والتأكيد', () => {
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('تطابق القيم الرقمية في enums.ts عقود الباك إند وتضبط خيارات المراجعة الأربعة', () => {
    expect(PartOfSpeech.Adverb).toBe(4);
    expect(PartOfSpeech.Phrase).toBe(9);
    expect(CefrLevel.A1).toBe(1);
    expect(CefrLevel.C2).toBe(6);
    expect(SourceDeleteMode.DeleteWithAllItems).toBe(1);
    expect(SourceDeleteMode.MoveItemsToDefaultVault).toBe(2);

    // التأكد من أن الواجهة تعرض القيم 0 و3 و4 و5 فقط بالتسميات المعتمدة
    expect(VOCABULARY_REVIEW_UI_OPTIONS.map((o) => o.quality)).toEqual([
      ReviewQuality.CompleteBlackout,
      ReviewQuality.CorrectWithDifficulty,
      ReviewQuality.CorrectWithHesitation,
      ReviewQuality.PerfectRecall,
    ]);
    expect(VOCABULARY_REVIEW_UI_OPTIONS.map((o) => o.label)).toEqual([
      'نسيتها تماماً',
      'صعب',
      'جيد',
      'سهل',
    ]);
  });

  it('يضيف ToastService الإشعار ويخفيه تلقائياً بعد انتهاء المدة أو يدوياً', () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    const toastService = TestBed.inject(ToastService);

    const id = toastService.success('تم حفظ الكلمة بنجاح', 2000);
    expect(toastService.toasts()).toHaveLength(1);
    expect(toastService.toasts()[0].id).toBe(id);

    vi.advanceTimersByTime(2000);
    expect(toastService.toasts()).toHaveLength(0);

    const secondId = toastService.error('تعذر الحفظ', 5000);
    toastService.dismiss(secondId);
    expect(toastService.toasts()).toHaveLength(0);
  });

  it('يدير UiConfirmationDialogComponent التأكيد والإلغاء ويمنع الإغلاق أثناء التحميل', () => {
    TestBed.configureTestingModule({
      imports: [UiConfirmationDialogComponent],
    });

    const fixture = TestBed.createComponent(UiConfirmationDialogComponent);
    const confirmSpy = vi.fn();
    const cancelSpy = vi.fn();
    fixture.componentInstance.confirmed.subscribe(confirmSpy);
    fixture.componentInstance.cancelled.subscribe(cancelSpy);

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('title', 'حذف المصدر');
    fixture.componentRef.setInput('message', 'هل تريد المتابعة؟');
    fixture.componentRef.setInput('confirmLabel', 'حذف نهائي');
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('aria-modal')).toBe('true');

    // أثناء التحميل لا يغلق الحوار بمفتاح Escape
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(cancelSpy).not.toHaveBeenCalled();

    // بعد انتهاء التحميل يعمل التأكيد وEscape
    fixture.componentRef.setInput('loading', false);
    fixture.detectChanges();

    const buttons: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('button');
    const confirmButton = Array.from(buttons).find((btn) => btn.textContent?.includes('حذف نهائي'));
    confirmButton?.click();
    expect(confirmSpy).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(cancelSpy).toHaveBeenCalledTimes(1);
  });
});