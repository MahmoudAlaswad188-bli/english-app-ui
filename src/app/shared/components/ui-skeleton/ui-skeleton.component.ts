import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type SkeletonVariant = 'text' | 'title' | 'circle' | 'card';

@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
    'aria-hidden': 'true',
  },
  template: `
    @if (variant() === 'card') {
      <div
        class="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900"
      >
        <div class="animate-pulse space-y-3">
          <div class="flex items-center justify-between gap-3">
            <div class="h-5 w-1/3 rounded-lg bg-stone-200/80 dark:bg-stone-800"></div>
            <div class="h-5 w-16 rounded-full bg-stone-200/80 dark:bg-stone-800"></div>
          </div>
          <div class="h-4 w-5/6 rounded-lg bg-stone-200/70 dark:bg-stone-800/80"></div>
          <div class="h-4 w-2/3 rounded-lg bg-stone-200/70 dark:bg-stone-800/80"></div>
        </div>
      </div>
    } @else if (variant() === 'text' && lineIndexes().length > 1) {
      <div class="animate-pulse space-y-2.5">
        @for (line of lineIndexes(); track line; let last = $last) {
          <div
            class="h-4 rounded-lg bg-stone-200/80 dark:bg-stone-800"
            [class.w-3/4]="last"
            [class.w-full]="!last"
          ></div>
        }
      </div>
    } @else {
      <div [class]="singleBlockClasses()"></div>
    }
  `,
})
export class UiSkeletonComponent {
  readonly variant = input<SkeletonVariant>('text');
  readonly lines = input<number>(1);
  readonly widthClass = input<string>('');
  readonly heightClass = input<string>('');

  protected readonly lineIndexes = computed(() => {
    const count = Math.max(1, Math.floor(this.lines()));
    return Array.from({ length: count }, (_, idx) => idx);
  });

  protected readonly singleBlockClasses = computed(() => {
    const base = 'animate-pulse bg-stone-200/80 dark:bg-stone-800';

    if (this.variant() === 'circle') {
      const size = `${this.widthClass() || 'w-10'} ${this.heightClass() || 'h-10'}`;
      return `${base} rounded-full ${size}`;
    }

    if (this.variant() === 'title') {
      const size = `${this.widthClass() || 'w-48'} ${this.heightClass() || 'h-6'}`;
      return `${base} rounded-lg ${size}`;
    }

    const size = `${this.widthClass() || 'w-full'} ${this.heightClass() || 'h-4'}`;
    return `${base} rounded-lg ${size}`;
  });
}