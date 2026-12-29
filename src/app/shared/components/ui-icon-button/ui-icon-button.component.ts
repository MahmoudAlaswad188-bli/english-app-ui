import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

export type IconButtonTone = 'neutral' | 'primary' | 'danger';

@Component({
  selector: 'app-icon-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      [type]="type()"
      [disabled]="disabled()"
      [attr.aria-label]="ariaLabel()"
      [attr.title]="ariaLabel()"
      [attr.aria-pressed]="active() ? 'true' : null"
      [class]="buttonClasses()"
      (click)="handleClick($event)"
    >
      <ng-content />
    </button>
  `,
})
export class UiIconButtonComponent {
  // إلزامية على مستوى TypeScript لضمان الوصول الشامل وعدم ترك أيقونة بدون تسمية
  readonly ariaLabel = input.required<string>();
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly tone = input<IconButtonTone>('neutral');
  readonly active = input<boolean>(false);
  readonly disabled = input<boolean>(false);

  readonly pressed = output<MouseEvent>();

  readonly buttonClasses = computed(() => {
    const base =
      'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border ' +
      'transition-colors duration-150 cursor-pointer select-none ' +
      'disabled:opacity-50 disabled:cursor-not-allowed';

    if (this.tone() === 'danger') {
      return (
        `${base} border-transparent text-rose-700 hover:bg-rose-50 active:bg-rose-100 ` +
        'dark:text-rose-300 dark:hover:bg-rose-950 dark:active:bg-rose-900/70'
      );
    }

    if (this.tone() === 'primary' || this.active()) {
      return (
        `${base} border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 ` +
        'dark:border-teal-900 dark:bg-teal-950 dark:text-teal-200 dark:hover:bg-teal-900/70'
      );
    }

    return (
      `${base} border-transparent text-stone-600 hover:bg-stone-100 hover:text-stone-900 active:bg-stone-200/70 ` +
      'dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-stone-100'
    );
  });

  protected handleClick(event: MouseEvent): void {
    if (this.disabled()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    this.pressed.emit(event);
  }
}