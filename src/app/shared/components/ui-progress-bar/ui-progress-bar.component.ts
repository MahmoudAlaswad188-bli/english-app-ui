import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type ProgressBarTone = 'primary' | 'success' | 'highlight';

@Component({
  selector: 'app-progress-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full',
  },
  template: `
    <div class="space-y-1.5">
      @if (label() || valueText() || showPercentage()) {
        <div class="flex items-center justify-between gap-2 text-sm">
          @if (label()) {
            <span class="font-medium text-stone-700 dark:text-stone-200">{{ label() }}</span>
          }
          <span class="ms-auto font-medium text-stone-600 tabular-nums dark:text-stone-300">
            @if (valueText()) {
              {{ valueText() }}
            } @else if (showPercentage()) {
              {{ percentage() }}%
            }
          </span>
        </div>
      }

      <div
        role="progressbar"
        [attr.aria-label]="ariaLabel() || label() || 'نسبة التقدم'"
        [attr.aria-valuemin]="0"
        [attr.aria-valuemax]="safeMax()"
        [attr.aria-valuenow]="clampedValue()"
        class="h-2.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800"
      >
        <div
          [class]="fillClasses()"
          [style.width.%]="percentage()"
        ></div>
      </div>
    </div>
  `,
})
export class UiProgressBarComponent {
  readonly value = input<number>(0);
  readonly max = input<number>(100);
  readonly label = input<string>('');
  readonly valueText = input<string>('');
  readonly ariaLabel = input<string>('');
  readonly showPercentage = input<boolean>(false);
  readonly tone = input<ProgressBarTone>('primary');

  // حماية من القسمة على صفر أو القيم السالبة عند عدم توفر هدف أو صفحات بعد
  protected readonly safeMax = computed(() => (this.max() > 0 ? this.max() : 100));

  protected readonly clampedValue = computed(() => {
    const raw = this.value();
    const upper = this.safeMax();
    if (raw < 0) return 0;
    if (raw > upper) return upper;
    return raw;
  });

  protected readonly percentage = computed(() => {
    if (this.max() <= 0) {
      return 0;
    }
    return Math.round((this.clampedValue() / this.safeMax()) * 100);
  });

  protected readonly fillClasses = computed(() => {
    const base = 'h-full rounded-full transition-[width] duration-200 ease-out';

    const toneMap: Record<ProgressBarTone, string> = {
      primary: 'bg-teal-700 dark:bg-teal-500',
      success: 'bg-emerald-600 dark:bg-emerald-500',
      highlight: 'bg-amber-600 dark:bg-amber-500',
    };

    return `${base} ${toneMap[this.tone()]}`;
  });
}