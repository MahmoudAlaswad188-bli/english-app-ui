import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

export type PrimaryButtonVariant = 'primary' | 'danger';
export type ButtonSize = 'md' | 'sm';

@Component({
  selector: 'app-primary-button',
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
export class UiPrimaryButtonComponent {
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly variant = input<PrimaryButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly disabled = input<boolean>(false);
  readonly loading = input<boolean>(false);
  readonly fullWidth = input<boolean>(false);

  // يُطلق فقط عندما لا يكون الزر معطلاً أو في حالة تحميل لمنع الضغط المزدوج
  readonly pressed = output<MouseEvent>();

  readonly isDisabled = computed(() => this.disabled() || this.loading());

  readonly buttonClasses = computed(() => {
    const base =
      'inline-flex items-center justify-center gap-2 rounded-xl font-medium ' +
      'transition-colors duration-150 cursor-pointer select-none ' +
      'disabled:opacity-55 disabled:cursor-not-allowed';

    const widthClass = this.fullWidth() ? 'w-full' : '';

    // الحفاظ على ارتفاع 44px (min-h-11) كحد أدنى لمساحة اللمس المريحة
    const sizeClass =
      this.size() === 'sm' ? 'min-h-11 px-3.5 py-2 text-sm' : 'min-h-11 px-5 py-2.5 text-base';

    const variantClass =
      this.variant() === 'danger'
        ? 'bg-rose-700 text-white hover:bg-rose-800 active:bg-rose-900 dark:bg-rose-700 dark:hover:bg-rose-600'
        : 'bg-teal-700 text-white hover:bg-teal-800 active:bg-teal-900 dark:bg-teal-700 dark:hover:bg-teal-600';

    return `${base} ${widthClass} ${sizeClass} ${variantClass}`;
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