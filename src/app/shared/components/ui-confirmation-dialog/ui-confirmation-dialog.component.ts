import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { UiModalComponent } from '../ui-modal/ui-modal.component';
import {
  PrimaryButtonVariant,
  UiPrimaryButtonComponent,
} from '../ui-primary-button/ui-primary-button.component';
import { UiSecondaryButtonComponent } from '../ui-secondary-button/ui-secondary-button.component';

@Component({
  selector: 'app-confirmation-dialog',
  imports: [UiModalComponent, UiPrimaryButtonComponent, UiSecondaryButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal
      [open]="open()"
      [title]="title()"
      [dismissible]="!loading()"
      [closeOnBackdrop]="!loading()"
      size="sm"
      (closed)="cancelled.emit()"
    >
      <div class="space-y-4">
        @if (message()) {
          <p class="text-sm leading-relaxed text-stone-700 dark:text-stone-300">
            {{ message() }}
          </p>
        }

        <!-- مساحة مرنة لخيارات إضافية مثل خياري حذف المصدر (mode=1 / mode=2) -->
        <ng-content />
      </div>

      <div modalFooter class="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <app-secondary-button
          [disabled]="loading()"
          (pressed)="cancelled.emit()"
        >
          {{ cancelLabel() }}
        </app-secondary-button>

        <app-primary-button
          [variant]="confirmVariant()"
          [loading]="loading()"
          [disabled]="confirmDisabled()"
          (pressed)="confirmed.emit()"
        >
          {{ confirmLabel() }}
        </app-primary-button>
      </div>
    </app-modal>
  `,
})
export class UiConfirmationDialogComponent {
  readonly open = input<boolean>(false);
  readonly title = input.required<string>();
  readonly message = input<string>('');
  readonly confirmLabel = input<string>('تأكيد');
  readonly cancelLabel = input<string>('إلغاء');
  readonly confirmVariant = input<PrimaryButtonVariant>('danger');
  readonly loading = input<boolean>(false);
  readonly confirmDisabled = input<boolean>(false);

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}