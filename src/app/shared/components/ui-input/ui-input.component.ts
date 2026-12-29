import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  output,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export type UiInputType = 'text' | 'email' | 'password' | 'number' | 'search' | 'url';

let nextInputId = 0;

@Component({
  selector: 'app-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => UiInputComponent),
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

      <input
        [id]="controlId"
        [type]="type()"
        [value]="value()"
        [placeholder]="placeholder()"
        [disabled]="isDisabled()"
        [readonly]="readonly()"
        [required]="required()"
        [attr.autocomplete]="autocomplete()"
        [attr.inputmode]="inputMode()"
        [attr.min]="min()"
        [attr.max]="max()"
        [attr.step]="step()"
        [attr.dir]="dir()"
        [attr.aria-invalid]="hasError() ? 'true' : null"
        [attr.aria-describedby]="describedBy()"
        [class]="inputClasses()"
        (input)="handleInput($event)"
        (blur)="handleBlur()"
      />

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
export class UiInputComponent implements ControlValueAccessor {
  readonly label = input<string>('');
  readonly type = input<UiInputType>('text');
  readonly placeholder = input<string>('');
  readonly hint = input<string>('');
  readonly error = input<string | null>(null);
  readonly required = input<boolean>(false);
  readonly readonly = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  readonly autocomplete = input<string | null>(null);
  readonly inputMode = input<string | null>(null);
  readonly min = input<number | string | null>(null);
  readonly max = input<number | string | null>(null);
  readonly step = input<number | string | null>(null);
  // يُضبط على 'ltr' عند إدخال كلمات إنجليزية أو IPA أو بريد إلكتروني
  readonly dir = input<'rtl' | 'ltr' | 'auto'>('rtl');

  readonly blurred = output<void>();

  protected readonly controlId = `ui-input-${++nextInputId}`;
  protected readonly errorId = `${this.controlId}-error`;
  protected readonly hintId = `${this.controlId}-hint`;

  protected readonly value = signal<string>('');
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

  protected readonly inputClasses = computed(() => {
    const base =
      'block w-full min-h-11 rounded-xl border bg-white px-3.5 py-2.5 text-base text-stone-900 ' +
      'placeholder:text-stone-400 transition-colors duration-150 ' +
      'disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-500 ' +
      'dark:bg-stone-900 dark:text-stone-100 dark:placeholder:text-stone-500 ' +
      'dark:disabled:bg-stone-800/70 dark:disabled:text-stone-400';

    const stateClass = this.hasError()
      ? 'border-rose-500 focus:border-rose-600 dark:border-rose-500'
      : 'border-stone-200 hover:border-stone-300 focus:border-teal-700 dark:border-stone-700 dark:hover:border-stone-600 dark:focus:border-teal-400';

    const directionFont = this.dir() === 'ltr' ? 'en-text text-[17px]' : '';

    return `${base} ${stateClass} ${directionFont}`;
  });

  private onChange: (value: string | number | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string | number | null | undefined): void {
    this.value.set(value === null || value === undefined ? '' : String(value));
  }

  registerOnChange(fn: (value: string | number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }

  protected handleInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.value.set(raw);

    if (this.type() === 'number') {
      this.onChange(raw === '' ? null : Number(raw));
      return;
    }

    this.onChange(raw);
  }

  protected handleBlur(): void {
    this.onTouched();
    this.blurred.emit();
  }
}