import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { UiBadgeComponent } from '../ui-badge/ui-badge.component';
import { UiIconButtonComponent } from '../ui-icon-button/ui-icon-button.component';
import { UiPrimaryButtonComponent } from './ui-primary-button.component';

describe('المكونات الأساسية لنظام التصميم', () => {
  it('يعطّل الزر الأساسي ويمنع إطلاق pressed أثناء التحميل', () => {
    TestBed.configureTestingModule({
      imports: [UiPrimaryButtonComponent],
    });

    const fixture = TestBed.createComponent(UiPrimaryButtonComponent);
    const spy = vi.fn();
    fixture.componentInstance.pressed.subscribe(spy);

    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');

    button.click();
    expect(spy).not.toHaveBeenCalled();

    fixture.componentRef.setInput('loading', false);
    fixture.detectChanges();
    button.click();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('يربط aria-label وtitle تلقائياً في زر الأيقونة', () => {
    TestBed.configureTestingModule({
      imports: [UiIconButtonComponent],
    });

    const fixture = TestBed.createComponent(UiIconButtonComponent);
    fixture.componentRef.setInput('ariaLabel', 'الاستماع للنطق');
    fixture.detectChanges();

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.getAttribute('aria-label')).toBe('الاستماع للنطق');
    expect(button.getAttribute('title')).toBe('الاستماع للنطق');
  });

  it('يطبّق ألوان التمييز العنبرية ذات التباين المعتمد في Badge', () => {
    TestBed.configureTestingModule({
      imports: [UiBadgeComponent],
    });

    const fixture = TestBed.createComponent(UiBadgeComponent);
    fixture.componentRef.setInput('tone', 'highlight');
    fixture.detectChanges();

    const badge: HTMLSpanElement = fixture.nativeElement.querySelector('span');
    expect(badge.className).toContain('bg-amber-100');
    expect(badge.className).toContain('text-amber-800');
  });
});