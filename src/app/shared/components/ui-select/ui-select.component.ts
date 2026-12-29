import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface UiSelectOption<T extends string | number = string | number> {
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
}

let nextSelectId = 0;

@Component({
  selector: 'app-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => UiSelectComponent),
      multi: true,
    },
  ],
  host: {
    class: 'block w-full',
  },
  template: `
    <div class="space-y-1.5">
      @if (label()) {
        <label
          [for]="controlId"
          class="block text-sm font-medium text-stone-900 dark:text-stone-100"
        >
          {{ label() }}
          @if (required()) {
            <span class="ms-0.5 text-rose-700 dark:text-rose-300" aria-hidden="true">*</span>
          }
        </label>
      }

      <select
        [id]="controlId"
        [disabled]="isDisabled()"
        [required]="required()"
        [attr.aria-invalid]="hasError() ? 'true' : null"
        [attr.aria-describedby]="describedBy()"
        [class]="selectClasses()"
        (change)="handleChange($event)"
        (blur)="handleBlur()"
      >
        @if (placeholder()) {
          <option
            value=""
            [disabled]="!allowEmpty()"
            [selected]="value() === null || value() === undefined || value() === ''"
          >
            {{ placeholder() }}
          </option>
        }

        @for (option of options(); track $index) {
          <option
            [value]="$index"
            [disabled]="option.disabled ?? false"
            [selected]="option.value === value()"
          >
            {{ option.label }}
          </option>
        }
      </select>

      @if (error()) {
        <p
          [id]="errorId"
          role="alert"
          class="text-sm text-rose-700 dark:text-rose-300"
        >
          {{ error() }}
        </p>
      } @else if (hint()) {
        <p
          [id]="hintId"
          class="text-sm text-stone-600 dark:text-stone-300"
        >
          {{ hint() }}
        </p>
      }
    </div>
  `,
})
export class UiSelectComponent<T extends string | number = string | number>
  implements ControlValueAccessor
{
  readonly label = input<string>('');
  readonly placeholder = input<string>('');
  readonly allowEmpty = input<boolean>(false);
  readonly hint = input<string>('');
  readonly error = input<string | null>(null);
  readonly required = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  readonly options = input<readonly UiSelectOption<T>[]>([]);

  protected readonly controlId = `ui-select-${++nextSelectId}`;
  protected readonly errorId = `${this.controlId}-error`;
  protected readonly hintId = `${this.controlId}-hint`;

  protected readonly value = signal<T | null>(null);
  private readonly cvaDisabled = signal<boolean>(false);

  protected readonly isDisabled = computed(() => this.disabled() || this.cvaDisabled());
  protected readonly hasError = computed(() => Boolean(this.error()));

  protected readonly describedBy = computed<string | null>(() => {
    if (this.error()) {
      return this.errorId;
    }
    if (this.hint()) {
      return this.hintId;
    }
    return null;
  });

  protected readonly selectClasses = computed(() => {
    const base =
      'block w-full min-h-11 rounded-xl border bg-white px-3.5 py-2.5 text-base text-stone-900 ' +
      'transition-colors duration-150 cursor-pointer ' +
      'disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-500 ' +
      'dark:bg-stone-900 dark:text-stone-100 ' +
      'dark:disabled:bg-stone-800/70 dark:disabled:text-stone-400';

    const stateClass = this.hasError()
      ? 'border-rose-500 focus:border-rose-600 dark:border-rose-500'
      : 'border-stone-200 hover:border-stone-300 focus:border-teal-700 dark:border-stone-700 dark:hover:border-stone-600 dark:focus:border-teal-400';

    return `${base} ${stateClass}`;
  });

  private onChange: (value: T | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: T | null | undefined): void {
    this.value.set(value ?? null);
  }

  registerOnChange(fn: (value: T | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }

  protected handleChange(event: Event): void {
    const raw = (event.target as HTMLSelectElement).value;
    if (raw === '') {
      this.value.set(null);
      this.onChange(null);
      return;
    }

    // استرجاع القيمة الأصلية من مصفوفة الخيارات للحفاظ على نوعها (number أو string) دون تحويل قسري
    const selectedOption = this.options()[Number(raw)];
    const nextValue = selectedOption ? selectedOption.value : null;
    this.value.set(nextValue);
    this.onChange(nextValue);
  }

  protected handleBlur(): void {
    this.onTouched();
  }
}