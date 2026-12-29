import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { UiPrimaryButtonComponent } from '../ui-primary-button/ui-primary-button.component';

@Component({
  selector: 'app-empty-state',
  imports: [UiPrimaryButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <div
      class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-10 text-center dark:border-stone-700 dark:bg-stone-900"
    >
      <div
        class="mb-4 flex size-12 items-center justify-center rounded-2xl bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
        aria-hidden="true"
      >
        <ng-content select="[emptyIcon]">
          <!-- أيقونة افتراضية هادئة في حال لم تُمرر أيقونة مخصصة -->
          <svg class="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 6v12m6-6H6" />
          </svg>
        </ng-content>
      </div>

      <h3 class="text-lg font-semibold text-stone-900 dark:text-stone-100">
        {{ title() }}
      </h3>

      @if (description()) {
        <p class="mt-1.5 max-w-md text-sm leading-relaxed text-stone-600 dark:text-stone-300">
          {{ description() }}
        </p>
      }

      @if (actionLabel()) {
        <div class="mt-5">
          <app-primary-button (pressed)="actionClicked.emit()">
            {{ actionLabel() }}
          </app-primary-button>
        </div>
      }

      <ng-content />
    </div>
  `,
})
export class UiEmptyStateComponent {
  readonly title = input.required<string>();
  readonly description = input<string>('');
  readonly actionLabel = input<string>('');

  readonly actionClicked = output<void>();
}