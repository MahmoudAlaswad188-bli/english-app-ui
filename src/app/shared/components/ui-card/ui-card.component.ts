import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

@Component({
  selector: 'app-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <div [class]="cardClasses()">
      <ng-content />
    </div>
  `,
})
export class UiCardComponent {
  readonly padding = input<CardPadding>('md');
  readonly interactive = input<boolean>(false);

  readonly cardClasses = computed(() => {
    const base =
      'rounded-2xl border border-stone-200 bg-white shadow-xs ' +
      'dark:border-stone-800 dark:bg-stone-900';

    const paddingMap: Record<CardPadding, string> = {
      none: '',
      sm: 'p-4',
      md: 'p-5 sm:p-6',
      lg: 'p-6 sm:p-8',
    };

    const interactiveClass = this.interactive()
      ? 'transition-colors duration-150 hover:border-stone-300 dark:hover:border-stone-700'
      : '';

    return `${base} ${paddingMap[this.padding()]} ${interactiveClass}`;
  });
}