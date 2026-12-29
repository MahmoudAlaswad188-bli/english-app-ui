import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type BadgeTone = 'neutral' | 'primary' | 'highlight' | 'success' | 'danger' | 'grammar';

@Component({
  selector: 'app-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex',
  },
  template: `
    <span [class]="badgeClasses()">
      <ng-content />
    </span>
  `,
})
export class UiBadgeComponent {
  readonly tone = input<BadgeTone>('neutral');

  readonly badgeClasses = computed(() => {
    const base = 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-medium leading-5';

    // تطبيق دقيق لجدول الألوان الوظيفية المعتمد (بما في ذلك amber-800 فوق amber-100 لضمان التباين)
    const toneMap: Record<BadgeTone, string> = {
      neutral: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-200',
      primary: 'bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200',
      highlight: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
      success: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200',
      danger: 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-200',
      grammar: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200',
    };

    return `${base} ${toneMap[this.tone()]}`;
  });
}