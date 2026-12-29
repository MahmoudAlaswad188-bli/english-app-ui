import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { UiEmptyStateComponent } from '../ui-empty-state/ui-empty-state.component';
import { UiNavigationItemComponent } from '../ui-navigation-item/ui-navigation-item.component';
import { UiProgressBarComponent } from './ui-progress-bar.component';

describe('مكونات العرض والحالات والتنقل المشتركة', () => {
  it('يضبط ProgressBar النسبة بين 0 و100 ويعالج max = 0 بأمان', () => {
    TestBed.configureTestingModule({
      imports: [UiProgressBarComponent],
    });

    const fixture = TestBed.createComponent(UiProgressBarComponent);
    fixture.componentRef.setInput('label', 'الهدف اليومي');
    fixture.componentRef.setInput('value', 15);
    fixture.componentRef.setInput('max', 20);
    fixture.componentRef.setInput('showPercentage', true);
    fixture.detectChanges();

    const bar: HTMLElement = fixture.nativeElement.querySelector('[role="progressbar"]');
    expect(bar.getAttribute('aria-valuenow')).toBe('15');
    expect(bar.getAttribute('aria-valuemax')).toBe('20');
    expect(fixture.nativeElement.textContent).toContain('75%');

    // تجاوز الحد الأقصى لا يتخطى 100%
    fixture.componentRef.setInput('value', 40);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('100%');

    // max = 0 يعرض 0% دون NaN
    fixture.componentRef.setInput('max', 0);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('0%');
  });

  it('يعرض EmptyState العنوان والوصف ويُطلق actionClicked عند الضغط', () => {
    TestBed.configureTestingModule({
      imports: [UiEmptyStateComponent],
    });

    const fixture = TestBed.createComponent(UiEmptyStateComponent);
    const spy = vi.fn();
    fixture.componentInstance.actionClicked.subscribe(spy);

    fixture.componentRef.setInput('title', 'لم تضف أي كلمات بعد');
    fixture.componentRef.setInput('description', 'ابدأ بإضافة أول كلمة من روايتك أو بودكاستك المفضل.');
    fixture.componentRef.setInput('actionLabel', 'أضف كلمتك الأولى');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('لم تضف أي كلمات بعد');
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    button.click();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('يعرض NavigationItem المسار والشارة ويختصر الأعداد الأكبر من 99 إلى +99', () => {
    TestBed.configureTestingModule({
      imports: [UiNavigationItemComponent],
      providers: [provideRouter([])],
    });

    const fixture = TestBed.createComponent(UiNavigationItemComponent);
    fixture.componentRef.setInput('route', '/practice');
    fixture.componentRef.setInput('label', 'المراجعة');
    fixture.componentRef.setInput('badgeCount', 120);
    fixture.detectChanges();

    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a');
    expect(link.getAttribute('href')).toBe('/practice');
    expect(link.textContent).toContain('المراجعة');
    expect(link.textContent).toContain('99+');
  });
});