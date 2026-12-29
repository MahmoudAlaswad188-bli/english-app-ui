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

let nextTextareaId = 0;

@Component({
  selector: 'app-textarea',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => UiTextareaComponent),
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

      <textarea
        [id]="controlId"
        [rows]="rows()"
        [value]="value()"
        [placeholder]="placeholder()"
        [disabled]="isDisabled()"
        [readonly]="readonly()"
        [required]="required()"
        [attr.dir]="dir()"
        [attr.aria-invalid]="hasError() ? 'true' : null"
        [attr.aria-describedby]="describedBy()"
        [class]="textareaClasses()"
        (input)="handleInput($event)"
        (blur)="handleBlur()"
      ></textarea>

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
export class UiTextareaComponent implements ControlValueAccessor {
  readonly label = input<string>('');
  readonly placeholder = input<string>('');
  readonly hint = input<string>('');
  readonly error = input<string | null>(null);
  readonly rows = input<number>(3);
  readonly required = input<boolean>(false);
  readonly readonly = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  readonly dir = input<'rtl' | 'ltr' | 'auto'>('rtl');

  readonly blurred = output<void>();

  protected readonly controlId = `ui-textarea-${++nextTextareaId}`;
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

  protected readonly textareaClasses = computed(() => {
    const base =
      'block w-full rounded-xl border bg-white px-3.5 py-2.5 text-base leading-relaxed text-stone-900 ' +
      'placeholder:text-stone-400 transition-colors duration-150 resize-y ' +
      'disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-500 ' +
      'dark:bg-stone-900 dark:text-stone-100 dark:placeholder:text-stone-500 ' +
      'dark:disabled:bg-stone-800/70 dark:disabled:text-stone-400';

    const stateClass = this.hasError()
      ? 'border-rose-500 focus:border-rose-600 dark:border-rose-500'
      : 'border-stone-200 hover:border-stone-300 focus:border-teal-700 dark:border-stone-700 dark:hover:border-stone-600 dark:focus:border-teal-400';

    const directionFont = this.dir() === 'ltr' ? 'en-text text-[17px]' : '';

    return `${base} ${stateClass} ${directionFont}`;
  });

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string | null | undefined): void {
    this.value.set(value ?? '');
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }

  protected handleInput(event: Event): void {
    const nextValue = (event.target as HTMLTextAreaElement).value;
    this.value.set(nextValue);
    this.onChange(nextValue);
  }

  protected handleBlur(): void {
    this.onTouched();
    this.blurred.emit();
  }
}