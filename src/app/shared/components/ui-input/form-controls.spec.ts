import { Component } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { UiInputComponent } from './ui-input.component';
import { UiSelectComponent, UiSelectOption } from '../ui-select/ui-select.component';
import { UiTextareaComponent } from '../ui-textarea/ui-textarea.component';

@Component({
  imports: [ReactiveFormsModule, UiInputComponent, UiTextareaComponent, UiSelectComponent],
  template: `
    <form [formGroup]="form">
      <app-input
        formControlName="word"
        label="الكلمة الإنجليزية"
        dir="ltr"
        [error]="wordError"
      />
      <app-textarea
        formControlName="note"
        label="ملاحظاتي الشخصية"
      />
      <app-select
        formControlName="status"
        label="حالة المصدر"
        placeholder="اختر الحالة"
        [allowEmpty]="true"
        [options]="statusOptions"
      />
    </form>
  `,
})
class TestHostFormComponent {
  wordError: string | null = 'هذا الحقل مطلوب';

  readonly statusOptions: readonly UiSelectOption<number>[] = [
    { value: 1, label: 'مخطط له' },
    { value: 2, label: 'قيد الدراسة' },
    { value: 4, label: 'مكتمل' },
  ];

  readonly form = new FormGroup({
    word: new FormControl<string>('', { nonNullable: true }),
    note: new FormControl<string>('', { nonNullable: true }),
    status: new FormControl<number | null>(2),
  });
}

describe('مكونات حقول النماذج الموحدة', () => {
  it('تربط Reactive Forms وتحافظ على سمات الوصول والخطأ في UiInputComponent', () => {
    TestBed.configureTestingModule({
      imports: [TestHostFormComponent],
    });

    const fixture = TestBed.createComponent(TestHostFormComponent);
    fixture.detectChanges();

    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    const errorParagraph: HTMLElement | null = fixture.nativeElement.querySelector('p[role="alert"]');

    expect(input.getAttribute('dir')).toBe('ltr');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(errorParagraph?.textContent?.trim()).toBe('هذا الحقل مطلوب');
    expect(input.getAttribute('aria-describedby')).toBe(errorParagraph?.id);

    input.value = 'Reluctant';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(fixture.componentInstance.form.controls.word.value).toBe('Reluctant');
  });

  it('تحافظ على نوع القيمة الرقمية في UiSelectComponent دون تحويلها إلى نص', () => {
    TestBed.configureTestingModule({
      imports: [TestHostFormComponent],
    });

    const fixture = TestBed.createComponent(TestHostFormComponent);
    fixture.detectChanges();

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');

    // اختيار العنصر الثالث في القائمة (فهرس 2 -> القيمة الرقمية 4)
    select.value = '2';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.componentInstance.form.controls.status.value).toBe(4);
    expect(typeof fixture.componentInstance.form.controls.status.value).toBe('number');
  });
});