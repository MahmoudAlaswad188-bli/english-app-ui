import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import { UiIconButtonComponent } from '../ui-icon-button/ui-icon-button.component';

export type ModalSize = 'sm' | 'md' | 'lg';

let nextModalId = 0;

@Component({
  selector: 'app-modal',
  imports: [UiIconButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape()',
  },
  template: `
    @if (open()) {
      <div
        class="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/50 p-0 sm:items-center sm:p-4 dark:bg-black/70"
        (click)="handleBackdropClick($event)"
      >
        <div
          #dialogPanel
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          [attr.aria-labelledby]="titleId"
          [attr.aria-describedby]="description() ? descriptionId : null"
          [class]="panelClasses()"
        >
          <div class="flex items-start justify-between gap-3 border-b border-stone-200 px-5 py-4 sm:px-6 dark:border-stone-800">
            <div class="min-w-0 space-y-1">
              <h2
                [id]="titleId"
                class="text-lg font-semibold text-stone-900 dark:text-stone-100"
              >
                {{ title() }}
              </h2>
              @if (description()) {
                <p
                  [id]="descriptionId"
                  class="text-sm leading-relaxed text-stone-600 dark:text-stone-300"
                >
                  {{ description() }}
                </p>
              }
            </div>

            @if (dismissible()) {
              <app-icon-button ariaLabel="إغلاق النافذة" (pressed)="closed.emit()">
                <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </app-icon-button>
            }
          </div>

          <div class="max-h-[75vh] overflow-y-auto px-5 py-4 sm:px-6">
            <ng-content />
          </div>

          <div class="border-t border-stone-200 px-5 py-3.5 empty:hidden sm:px-6 dark:border-stone-800">
            <ng-content select="[modalFooter]" />
          </div>
        </div>
      </div>
    }
  `,
})
export class UiModalComponent {
  readonly open = input<boolean>(false);
  readonly title = input.required<string>();
  readonly description = input<string>('');
  readonly size = input<ModalSize>('md');
  readonly dismissible = input<boolean>(true);
  readonly closeOnBackdrop = input<boolean>(true);

  readonly closed = output<void>();

  protected readonly titleId = `ui-modal-title-${++nextModalId}`;
  protected readonly descriptionId = `${this.titleId}-desc`;

  private readonly dialogPanel = viewChild<ElementRef<HTMLElement>>('dialogPanel');

  protected readonly panelClasses = computed(() => {
    const base =
      'w-full rounded-t-2xl border border-stone-200 bg-white shadow-xl outline-none ' +
      'sm:rounded-2xl dark:border-stone-800 dark:bg-stone-900';

    const sizeMap: Record<ModalSize, string> = {
      sm: 'sm:max-w-md',
      md: 'sm:max-w-lg',
      lg: 'sm:max-w-2xl',
    };

    return `${base} ${sizeMap[this.size()]}`;
  });

  constructor() {
    // نقل التركيز إلى النافذة الحوارية فور فتحها لتحسين التنقل بلوحة المفاتيح
    effect(() => {
      if (this.open()) {
        this.dialogPanel()?.nativeElement.focus();
      }
    });
  }

  protected handleBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget && this.dismissible() && this.closeOnBackdrop()) {
      this.closed.emit();
    }
  }

  protected handleEscape(): void {
    if (this.open() && this.dismissible()) {
      this.closed.emit();
    }
  }
}