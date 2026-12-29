import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonSize } from '../ui-primary-button/ui-primary-button.component';

export type SecondaryButtonTone = 'neutral' | 'danger';

@Component({
  selector: 'app-secondary-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-block',
    '[class.w-full]': 'fullWidth()',
  },
  template: `
    <button
      [type]="type()"
      [disabled]="isDisabled()"
      [attr.aria-busy]="loading() ? 'true' : null"
      [class]="buttonClasses()"
      (click)="handleClick($event)"
    >
      @if (loading()) {
        <span
          class="inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        ></span>
      }
      <ng-content />
    </button>
  `,
})
export class UiSecondaryButtonComponent {
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly tone = input<SecondaryButtonTone>('neutral');
  readonly size = input<ButtonSize>('md');
  readonly disabled = input<boolean>(false);
  readonly loading = input<boolean>(false);
  readonly fullWidth = input<boolean>(false);

  readonly pressed = output<MouseEvent>();

  readonly isDisabled = computed(() => this.disabled() || this.loading());

  readonly buttonClasses = computed(() => {
    const base =
      'inline-flex items-center justify-center gap-2 rounded-xl border font-medium ' +
      'transition-colors duration-150 cursor-pointer select-none ' +
      'disabled:opacity-55 disabled:cursor-not-allowed';

    const widthClass = this.fullWidth() ? 'w-full' : '';
    const sizeClass =
      this.size() === 'sm' ? 'min-h-11 px-3.5 py-2 text-sm' : 'min-h-11 px-5 py-2.5 text-base';

    const toneClass =
      this.tone() === 'danger'
        ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 active:bg-rose-200/70 ' +
          'dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900/70'
        : 'border-stone-200 bg-white text-stone-900 hover:bg-stone-100 active:bg-stone-200/70 ' +
          'dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800';

    return `${base} ${widthClass} ${sizeClass} ${toneClass}`;
  });

  protected handleClick(event: MouseEvent): void {
    if (this.isDisabled()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    this.pressed.emit(event);
  }
}