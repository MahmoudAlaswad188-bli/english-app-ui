import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { finalize } from 'rxjs';
import { parseHttpError } from '../../../../core/models/api-error.model';
import {
  CEFR_LEVEL_OPTIONS,
  CefrLevel,
  SOURCE_STATUS_LABELS,
  SOURCE_STATUS_OPTIONS,
  SOURCE_TYPE_OPTIONS,
  SourceStatus,
  SourceType,
} from '../../../../core/models/enums';
import { ToastService } from '../../../../core/services/toast.service';
import { UiBadgeComponent } from '../../../../shared/components/ui-badge/ui-badge.component';
import { UiConfirmationDialogComponent } from '../../../../shared/components/ui-confirmation-dialog/ui-confirmation-dialog.component';
import { UiInputComponent } from '../../../../shared/components/ui-input/ui-input.component';
import { UiModalComponent } from '../../../../shared/components/ui-modal/ui-modal.component';
import { UiPrimaryButtonComponent } from '../../../../shared/components/ui-primary-button/ui-primary-button.component';
import { UiSecondaryButtonComponent } from '../../../../shared/components/ui-secondary-button/ui-secondary-button.component';
import { UiSelectComponent } from '../../../../shared/components/ui-select/ui-select.component';
import {
  CreateSourceRequestDto,
  SourceDto,
  UpdateSourceRequestDto,
} from '../../models/sources.models';
import { SourcesService } from '../../services/sources.service';

type ConflictConfirmationAction = 'load-server' | 'overwrite' | null;

const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

const COVER_COLOR_PRESETS: readonly { hex: string; label: string }[] = [
  { hex: '#0F766E', label: 'أخضر بحري هادئ' },
  { hex: '#4338CA', label: 'نيلي' },
  { hex: '#B45309', label: 'عنبري دافئ' },
  { hex: '#047857', label: 'زمردي' },
  { hex: '#BE123C', label: 'وردي داكن' },
  { hex: '#57534E', label: 'حجري محايد' },
];

function optionalIntegerValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return Number.isInteger(Number(value)) ? null : { notInteger: true };
}

function optionalUrlValidator(control: AbstractControl): ValidationErrors | null {
  const raw = typeof control.value === 'string' ? control.value.trim() : '';
  if (!raw) {
    return null;
  }
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? null : { invalidUrl: true };
  } catch {
    return { invalidUrl: true };
  }
}

function optionalHexColorValidator(control: AbstractControl): ValidationErrors | null {
  const raw = typeof control.value === 'string' ? control.value.trim() : '';
  if (!raw) {
    return null;
  }
  return HEX_COLOR_PATTERN.test(raw) ? null : { invalidHex: true };
}

function progressBoundsValidator(group: AbstractControl): ValidationErrors | null {
  const totalPages = group.get('totalPages')?.value as number | null;
  const currentPage = group.get('currentPage')?.value as number | null;
  const totalDuration = group.get('totalDurationSeconds')?.value as number | null;
  const currentPosition = group.get('currentPositionSeconds')?.value as number | null;

  const errors: ValidationErrors = {};

  if (totalPages !== null && currentPage !== null && currentPage > totalPages) {
    errors['currentPageExceedsTotal'] = true;
  }
  if (totalDuration !== null && currentPosition !== null && currentPosition > totalDuration) {
    errors['currentPositionExceedsTotal'] = true;
  }

  return Object.keys(errors).length > 0 ? errors : null;
}

@Component({
  selector: 'app-source-form-modal',
  imports: [
    ReactiveFormsModule,
    UiModalComponent,
    UiInputComponent,
    UiSelectComponent,
    UiPrimaryButtonComponent,
    UiSecondaryButtonComponent,
    UiConfirmationDialogComponent,
    UiBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal
      [open]="open()"
      [title]="isEditMode() ? 'تعديل المصدر التعليمي' : 'إضافة مصدر تعليمي جديد'"
      [description]="
        isEditMode()
          ? 'حدّث بيانات المصدر أو حالة تقدّمك فيه.'
          : 'أضف كتاباً أو رواية أو بودكاست لربط مفرداتك وقواعدك بسياقها الحقيقي.'
      "
      size="lg"
      [dismissible]="!isSubmitting()"
      [closeOnBackdrop]="!isSubmitting() && !hasConflict()"
      (closed)="handleClose()"
    >
      <form [formGroup]="form" (ngSubmit)="onSubmit()" novalidate class="space-y-5">
        <!-- تنبيه تعارض التزامن (409 Conflict) مع الحفاظ الكامل على المسودة المحلية -->
        @if (hasConflict()) {
          <div
            role="alert"
            class="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-800 dark:bg-amber-950/60"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="font-semibold text-amber-900 dark:text-amber-100">
                تم تحديث هذه البيانات في نافذة أخرى
              </p>
              <app-badge tone="highlight">مسودتك محفوظة</app-badge>
            </div>

            <p class="leading-relaxed text-amber-900/90 dark:text-amber-200">
              لم يتم مسح تعديلاتك الحالية. اختر ما إذا كنت تريد تحميل أحدث نسخة من الخادم أو اعتماد تعديلاتك الحالية بعد مراجعة النسخة الأحدث.
            </p>

            @if (isFetchingLatest()) {
              <p class="text-xs font-medium text-amber-800 dark:text-amber-200">
                جارٍ جلب أحدث نسخة من الخادم في الخلفية...
              </p>
            } @else if (conflictFetchError()) {
              <div class="space-y-2.5 rounded-xl border border-rose-200 bg-white/90 p-3 dark:border-rose-900 dark:bg-stone-900">
                <p class="text-xs text-rose-700 dark:text-rose-200">
                  {{ conflictFetchError() }}
                </p>
                <app-secondary-button
                  size="sm"
                  (pressed)="fetchLatestServerCopy()"
                >
                  إعادة محاولة جلب أحدث نسخة
                </app-secondary-button>
              </div>
            } @else if (latestServerSource(); as serverCopy) {
              <div class="space-y-2 rounded-xl border border-amber-200 bg-white/90 p-3 text-xs text-stone-700 dark:border-amber-900/70 dark:bg-stone-900 dark:text-stone-200">
                <p class="font-semibold text-stone-900 dark:text-stone-100">
                  ملخص أحدث نسخة على الخادم:
                </p>
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    العنوان:
                    <strong class="font-semibold text-stone-900 dark:text-stone-100" dir="auto">
                      {{ serverCopy.title }}
                    </strong>
                  </span>
                  <span>
                    الحالة:
                    <strong class="font-semibold text-stone-900 dark:text-stone-100">
                      {{ statusLabel(serverCopy.status) }}
                    </strong>
                  </span>
                  @if (serverCopy.currentPage !== null || serverCopy.totalPages !== null) {
                    <span class="tabular-nums">
                      الصفحة: {{ serverCopy.currentPage ?? 0 }} / {{ serverCopy.totalPages ?? '—' }}
                    </span>
                  }
                </div>
              </div>

              <div class="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap">
                <app-secondary-button
                  size="sm"
                  [disabled]="isSubmitting()"
                  (pressed)="requestConflictAction('load-server')"
                >
                  تحميل نسخة السيرفر
                </app-secondary-button>

                <app-primary-button
                  size="sm"
                  [loading]="isSubmitting()"
                  (pressed)="requestConflictAction('overwrite')"
                >
                  اعتماد تعديلاتي
                </app-primary-button>
              </div>
            }
          </div>
        }

        <!-- أخطاء الخادم العامة (غير 409) -->
        @if (serverError()) {
          <div
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-relaxed text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
          >
            {{ serverError() }}
          </div>
        }

        <!-- الحقول الأساسية أولاً (البساطة الوظيفية) -->
        <app-input
          formControlName="title"
          label="عنوان المصدر"
          dir="auto"
          placeholder="مثال: The Big Sleep أو BBC 6 Minute English"
          [required]="true"
          [error]="titleError()"
        />

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <app-select
            formControlName="type"
            label="نوع المصدر"
            [required]="true"
            [options]="sourceTypeOptions"
          />

          <app-select
            formControlName="targetLevel"
            label="المستوى المستهدف (CEFR)"
            [required]="true"
            [options]="cefrLevelOptions"
          />

          <app-select
            formControlName="status"
            label="حالة الدراسة"
            [required]="true"
            [options]="sourceStatusOptions"
          />
        </div>

        <!-- التدرج في إظهار التفاصيل: الحقول الاختيارية وتتبع التقدّم -->
        <details
          [open]="optionalSectionOpen()"
          (toggle)="onDetailsToggle($event)"
          class="rounded-2xl border border-stone-200 bg-stone-50/70 px-4 py-3.5 dark:border-stone-800 dark:bg-stone-950/60"
        >
          <summary class="cursor-pointer select-none text-sm font-semibold text-stone-800 dark:text-stone-200">
            تفاصيل إضافية وتتبع التقدّم (اختياري)
          </summary>

          <div class="mt-4 space-y-4">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-input
                formControlName="authorOrCreator"
                label="المؤلف أو مقدّم المحتوى"
                dir="auto"
                placeholder="مثال: Raymond Chandler"
              />

              <app-input
                formControlName="publisher"
                label="الناشر أو المنصة"
                dir="auto"
                placeholder="مثال: Oxford Bookworms"
              />
            </div>

            <app-input
              formControlName="sourceUrl"
              label="رابط المصدر"
              type="url"
              dir="ltr"
              placeholder="https://example.com"
              [error]="sourceUrlError()"
            />

            <!-- اختيار لون غلاف هادئ لتمييز البطاقة بصرياً -->
            <div class="space-y-2">
              <span class="block text-sm font-medium text-stone-900 dark:text-stone-100">
                لون الشريط الجانبي للبطاقة (اختياري)
              </span>
              <div class="flex flex-wrap items-center gap-2">
                @for (preset of coverColorPresets; track preset.hex) {
                  <button
                    type="button"
                    [attr.aria-label]="preset.label"
                    [attr.title]="preset.label"
                    [attr.aria-pressed]="form.controls.coverColorHex.value === preset.hex"
                    class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border transition-colors duration-150 cursor-pointer"
                    [class.border-teal-700]="form.controls.coverColorHex.value === preset.hex"
                    [class.bg-teal-50]="form.controls.coverColorHex.value === preset.hex"
                    [class.dark:border-teal-400]="form.controls.coverColorHex.value === preset.hex"
                    [class.dark:bg-teal-950]="form.controls.coverColorHex.value === preset.hex"
                    [class.border-stone-200]="form.controls.coverColorHex.value !== preset.hex"
                    [class.dark:border-stone-700]="form.controls.coverColorHex.value !== preset.hex"
                    (click)="selectCoverColor(preset.hex)"
                  >
                    <span
                      class="size-6 rounded-full border border-black/10"
                      [style.backgroundColor]="preset.hex"
                      aria-hidden="true"
                    ></span>
                  </button>
                }

                @if (form.controls.coverColorHex.value) {
                  <button
                    type="button"
                    class="min-h-11 rounded-xl px-3 text-xs font-medium text-stone-600 hover:bg-stone-200/70 hover:text-stone-900 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-stone-100"
                    (click)="selectCoverColor('')"
                  >
                    إزالة اللون
                  </button>
                }
              </div>
              @if (coverColorError()) {
                <p role="alert" class="text-sm text-rose-700 dark:text-rose-300">
                  {{ coverColorError() }}
                </p>
              }
            </div>

            <!-- حقول تتبع الصفحات للمصادر المقروءة أو الدورات -->
            @if (isReadingSource() || hasPageValues()) {
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <app-input
                  formControlName="totalPages"
                  label="إجمالي الصفحات"
                  type="number"
                  dir="ltr"
                  inputMode="numeric"
                  [min]="1"
                  [step]="1"
                  [error]="totalPagesError()"
                />

                <app-input
                  formControlName="currentPage"
                  label="الصفحة الحالية"
                  type="number"
                  dir="ltr"
                  inputMode="numeric"
                  [min]="0"
                  [step]="1"
                  [error]="currentPageError()"
                />
              </div>
            }

            <!-- حقول تتبع المدة بالثواني للمصادر الصوتية والدورات -->
            @if (isAudioSource() || hasDurationValues()) {
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <app-input
                  formControlName="totalDurationSeconds"
                  label="إجمالي المدة (بالثواني)"
                  type="number"
                  dir="ltr"
                  inputMode="numeric"
                  [min]="1"
                  [step]="1"
                  hint="مثال: 600 لـ 10 دقائق."
                  [error]="totalDurationError()"
                />

                <app-input
                  formControlName="currentPositionSeconds"
                  label="موضع الاستماع الحالي (بالثواني)"
                  type="number"
                  dir="ltr"
                  inputMode="numeric"
                  [min]="0"
                  [step]="1"
                  [error]="currentPositionError()"
                />
              </div>
            }
          </div>
        </details>
      </form>

      <div modalFooter class="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <app-secondary-button
          [disabled]="isSubmitting()"
          (pressed)="handleClose()"
        >
          إلغاء
        </app-secondary-button>

        <app-primary-button
          [loading]="isSubmitting()"
          [disabled]="hasConflict()"
          (pressed)="onSubmit()"
        >
          {{ isEditMode() ? 'حفظ التعديلات' : 'إضافة المصدر' }}
        </app-primary-button>
      </div>
    </app-modal>

    <!-- نافذة التأكيد الصريح قبل تنفيذ أحد خياري حل تعارض 409 -->
    <app-confirmation-dialog
      [open]="pendingConflictAction() !== null"
      [title]="confirmationTitle()"
      [message]="confirmationMessage()"
      [confirmLabel]="confirmationButtonLabel()"
      cancelLabel="تراجع"
      [confirmVariant]="pendingConflictAction() === 'overwrite' ? 'danger' : 'primary'"
      [loading]="isSubmitting()"
      (confirmed)="confirmConflictAction()"
      (cancelled)="pendingConflictAction.set(null)"
    />
  `,
})
export class SourceFormModalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly sourcesService = inject(SourcesService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly open = input<boolean>(false);
  readonly source = input<SourceDto | null>(null);

  readonly closed = output<void>();
  readonly saved = output<SourceDto>();
  // يُطلق عند اختيار المستخدم تحميل أحدث نسخة من السيرفر لتحديث القائمة الرئيسية أيضاً
  readonly serverVersionLoaded = output<SourceDto>();

  protected readonly sourceTypeOptions = SOURCE_TYPE_OPTIONS;
  protected readonly cefrLevelOptions = CEFR_LEVEL_OPTIONS;
  protected readonly sourceStatusOptions = SOURCE_STATUS_OPTIONS;
  protected readonly coverColorPresets = COVER_COLOR_PRESETS;

  protected readonly form = this.fb.group(
    {
      title: this.fb.nonNullable.control<string>('', [
        Validators.required,
        Validators.maxLength(200),
      ]),
      type: this.fb.nonNullable.control<SourceType>(SourceType.Book, [Validators.required]),
      targetLevel: this.fb.nonNullable.control<CefrLevel>(CefrLevel.B1, [Validators.required]),
      status: this.fb.nonNullable.control<SourceStatus>(SourceStatus.InProgress, [
        Validators.required,
      ]),
      authorOrCreator: this.fb.nonNullable.control<string>('', [Validators.maxLength(150)]),
      publisher: this.fb.nonNullable.control<string>('', [Validators.maxLength(150)]),
      sourceUrl: this.fb.nonNullable.control<string>('', [
        Validators.maxLength(500),
        optionalUrlValidator,
      ]),
      coverColorHex: this.fb.nonNullable.control<string>('', [optionalHexColorValidator]),
      totalPages: this.fb.control<number | null>(null, [
        Validators.min(1),
        optionalIntegerValidator,
      ]),
      currentPage: this.fb.control<number | null>(null, [
        Validators.min(0),
        optionalIntegerValidator,
      ]),
      totalDurationSeconds: this.fb.control<number | null>(null, [
        Validators.min(1),
        optionalIntegerValidator,
      ]),
      currentPositionSeconds: this.fb.control<number | null>(null, [
        Validators.min(0),
        optionalIntegerValidator,
      ]),
    },
    { validators: progressBoundsValidator },
  );

  private readonly formRevision = signal(0);
  private lastInitializedKey: string | null = null;
  private activeRowVersion: string | null = null;

  protected readonly submitted = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly optionalSectionOpen = signal(false);

  // حالة تعارض التزامن التفاؤلي (409 Conflict) منفصلة عن مسودة النموذج
  protected readonly hasConflict = signal(false);
  protected readonly isFetchingLatest = signal(false);
  protected readonly conflictFetchError = signal<string | null>(null);
  protected readonly latestServerSource = signal<SourceDto | null>(null);
  protected readonly pendingConflictAction = signal<ConflictConfirmationAction>(null);

  protected readonly isEditMode = computed(() => this.source() !== null);

  protected readonly isReadingSource = computed(() => {
    this.formRevision();
    const type = this.form.controls.type.value;
    return (
      type === SourceType.Book ||
      type === SourceType.Novel ||
      type === SourceType.TechnicalDoc ||
      type === SourceType.Article ||
      type === SourceType.Course
    );
  });

  protected readonly isAudioSource = computed(() => {
    this.formRevision();
    const type = this.form.controls.type.value;
    return type === SourceType.Podcast || type === SourceType.Course;
  });

  protected readonly hasPageValues = computed(() => {
    this.formRevision();
    return (
      this.form.controls.totalPages.value !== null ||
      this.form.controls.currentPage.value !== null
    );
  });

  protected readonly hasDurationValues = computed(() => {
    this.formRevision();
    return (
      this.form.controls.totalDurationSeconds.value !== null ||
      this.form.controls.currentPositionSeconds.value !== null
    );
  });

  protected readonly titleError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.title;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى إدخال عنوان المصدر.';
    if (c.hasError('maxlength')) return 'يجب ألا يتجاوز العنوان 200 حرف.';
    return null;
  });

  protected readonly sourceUrlError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.sourceUrl;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('invalidUrl')) return 'يرجى إدخال رابط صحيح يبدأ بـ http:// أو https://.';
    return null;
  });

  protected readonly coverColorError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.coverColorHex;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('invalidHex')) return 'صيغة اللون غير صالحة.';
    return null;
  });

  protected readonly totalPagesError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.totalPages;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('notInteger')) return 'أدخل عدداً صحيحاً.';
    if (c.hasError('min')) return 'يجب أن يكون إجمالي الصفحات 1 على الأقل.';
    return null;
  });

  protected readonly currentPageError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.currentPage;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('notInteger')) return 'أدخل عدداً صحيحاً.';
    if (c.hasError('min')) return 'لا يمكن أن تكون الصفحة الحالية سالبة.';
    if (this.form.hasError('currentPageExceedsTotal')) {
      return 'لا يمكن أن تتجاوز الصفحة الحالية إجمالي الصفحات.';
    }
    return null;
  });

  protected readonly totalDurationError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.totalDurationSeconds;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('notInteger')) return 'أدخل عدداً صحيحاً بالثواني.';
    if (c.hasError('min')) return 'يجب أن تكون المدة الإجمالية ثانية واحدة على الأقل.';
    return null;
  });

  protected readonly currentPositionError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.currentPositionSeconds;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('notInteger')) return 'أدخل عدداً صحيحاً بالثواني.';
    if (c.hasError('min')) return 'لا يمكن أن يكون موضع الاستماع سالباً.';
    if (this.form.hasError('currentPositionExceedsTotal')) {
      return 'لا يمكن أن يتجاوز موضع الاستماع إجمالي المدة.';
    }
    return null;
  });

  protected readonly confirmationTitle = computed(() =>
    this.pendingConflictAction() === 'overwrite'
      ? 'تأكيد اعتماد تعديلاتك'
      : 'تأكيد تحميل نسخة السيرفر',
  );

  protected readonly confirmationMessage = computed(() =>
    this.pendingConflictAction() === 'overwrite'
      ? 'إعادة إرسال تعديلاتك الحالية باستخدام أحدث إصدار من الخادم قد تكتب فوق تغييرات أحدث تم حفظها في نافذة أخرى. هل تريد المتابعة واعتماد تعديلاتك؟'
      : 'سيتم استبدال جميع الحقول الحالية في النموذج بأحدث بيانات الخادم والتخلّص من مسودتك غير المحفوظة. هل تريد المتابعة؟',
  );

  protected readonly confirmationButtonLabel = computed(() =>
    this.pendingConflictAction() === 'overwrite' ? 'نعم، اعتمد تعديلاتي' : 'نعم، حمّل نسخة السيرفر',
  );

  constructor() {
    this.form.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.formRevision.update((n) => n + 1);
    });

    effect(() => {
      const isOpen = this.open();
      const currentSource = this.source();

      untracked(() => {
        if (!isOpen) {
          this.lastInitializedKey = null;
          return;
        }

        const initKey = currentSource ? `edit:${currentSource.id}` : 'create';
        if (this.lastInitializedKey !== initKey) {
          this.lastInitializedKey = initKey;
          this.initializeForm(currentSource);
        }
      });
    });
  }

  protected statusLabel(status: SourceStatus): string {
    return SOURCE_STATUS_LABELS[status] ?? 'غير محدد';
  }

  protected selectCoverColor(hex: string): void {
    this.form.controls.coverColorHex.setValue(hex);
    this.form.controls.coverColorHex.markAsDirty();
    this.form.controls.coverColorHex.markAsTouched();
  }

  protected onDetailsToggle(event: Event): void {
    this.optionalSectionOpen.set((event.target as HTMLDetailsElement).open);
  }

  protected handleClose(): void {
    if (this.isSubmitting()) return;
    this.pendingConflictAction.set(null);
    this.closed.emit();
  }

  protected onSubmit(): void {
    if (this.hasConflict()) {
      return;
    }

    this.submitted.set(true);
    this.serverError.set(null);

    if (this.form.invalid || this.isSubmitting()) {
      this.form.markAllAsTouched();
      this.expandOptionalIfInvalid();
      this.formRevision.update((n) => n + 1);
      return;
    }

    const basePayload = this.buildCreatePayload();
    const editingSource = this.source();

    if (!editingSource) {
      this.submitCreate(basePayload);
      return;
    }

    const rowVersion = this.activeRowVersion ?? editingSource.rowVersion;
    this.submitUpdate(editingSource.id, { ...basePayload, rowVersion });
  }

  protected fetchLatestServerCopy(): void {
    const editingSource = this.source();
    if (!editingSource || this.isFetchingLatest()) {
      return;
    }

    this.isFetchingLatest.set(true);
    this.conflictFetchError.set(null);

    this.sourcesService
      .getSourceById(editingSource.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isFetchingLatest.set(false)),
      )
      .subscribe({
        next: (freshSource) => {
          // نحفظ نسخة السيرفر منفصلة تماماً دون المساس بمسودة النموذج الحالية
          this.latestServerSource.set(freshSource);
        },
        error: (error: unknown) => {
          this.conflictFetchError.set(parseHttpError(error).message);
        },
      });
  }

  protected requestConflictAction(action: 'load-server' | 'overwrite'): void {
    if (!this.latestServerSource() || this.isSubmitting()) {
      return;
    }
    this.pendingConflictAction.set(action);
  }

  protected confirmConflictAction(): void {
    const action = this.pendingConflictAction();
    const serverCopy = this.latestServerSource();
    const editingSource = this.source();

    if (!action || !serverCopy || !editingSource) {
      this.pendingConflictAction.set(null);
      return;
    }

    if (action === 'load-server') {
      // بعد تأكيد المستخدم فقط: استبدال النموذج بأحدث نسخة من السيرفر ومسح المسودة
      this.pendingConflictAction.set(null);
      this.applySourceToForm(serverCopy);
      this.clearConflictState();
      this.serverError.set(null);
      this.toastService.info('تم تحميل أحدث نسخة من الخادم.');
      this.serverVersionLoaded.emit(serverCopy);
      return;
    }

    // بعد تأكيد المستخدم فقط: تحديث rowVersion وإعادة إرسال المسودة المحلية كما هي
    this.pendingConflictAction.set(null);
    this.submitted.set(true);
    this.serverError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.expandOptionalIfInvalid();
      this.formRevision.update((n) => n + 1);
      return;
    }

    this.activeRowVersion = serverCopy.rowVersion;
    const payload: UpdateSourceRequestDto = {
      ...this.buildCreatePayload(),
      rowVersion: serverCopy.rowVersion,
    };
    this.submitUpdate(editingSource.id, payload);
  }

  private submitCreate(payload: CreateSourceRequestDto): void {
    this.isSubmitting.set(true);

    this.sourcesService
      .createSource(payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        next: (created) => {
          this.toastService.success('تمت إضافة المصدر التعليمي بنجاح.');
          this.saved.emit(created);
        },
        error: (error: unknown) => {
          this.serverError.set(parseHttpError(error).message);
        },
      });
  }

  private submitUpdate(id: SourceDto['id'], payload: UpdateSourceRequestDto): void {
    this.isSubmitting.set(true);

    this.sourcesService
      .updateSource(id, payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        next: (updated) => {
          this.clearConflictState();
          this.toastService.success('تم حفظ تعديلات المصدر بنجاح.');
          this.saved.emit(updated);
        },
        error: (error: unknown) => {
          const parsed = parseHttpError(error);

          if (parsed.isConcurrencyConflict) {
            // الحفاظ الكامل على المسودة المحلية وعدم إعادة الإرسال تلقائياً
            this.hasConflict.set(true);
            this.latestServerSource.set(null);
            this.conflictFetchError.set(null);
            this.toastService.warning('تم تحديث هذه البيانات في نافذة أخرى.');
            this.fetchLatestServerCopy();
            return;
          }

          this.serverError.set(parsed.message);
        },
      });
  }

  private initializeForm(source: SourceDto | null): void {
    this.submitted.set(false);
    this.serverError.set(null);
    this.clearConflictState();

    if (source) {
      this.applySourceToForm(source);
      this.optionalSectionOpen.set(
        Boolean(
          source.authorOrCreator ||
            source.publisher ||
            source.sourceUrl ||
            source.coverColorHex ||
            source.totalPages !== null ||
            source.currentPage !== null ||
            source.totalDurationSeconds !== null ||
            source.currentPositionSeconds !== null,
        ),
      );
      return;
    }

    this.activeRowVersion = null;
    this.optionalSectionOpen.set(false);
    this.form.reset(
      {
        title: '',
        type: SourceType.Book,
        targetLevel: CefrLevel.B1,
        status: SourceStatus.InProgress,
        authorOrCreator: '',
        publisher: '',
        sourceUrl: '',
        coverColorHex: '',
        totalPages: null,
        currentPage: null,
        totalDurationSeconds: null,
        currentPositionSeconds: null,
      },
      { emitEvent: false },
    );
    this.formRevision.update((n) => n + 1);
  }

  private applySourceToForm(source: SourceDto): void {
    this.activeRowVersion = source.rowVersion;
    this.form.reset(
      {
        title: source.title,
        type: source.type,
        targetLevel: source.targetLevel,
        status: source.status,
        authorOrCreator: source.authorOrCreator ?? '',
        publisher: source.publisher ?? '',
        sourceUrl: source.sourceUrl ?? '',
        coverColorHex: source.coverColorHex ?? '',
        totalPages: source.totalPages,
        currentPage: source.currentPage,
        totalDurationSeconds: source.totalDurationSeconds,
        currentPositionSeconds: source.currentPositionSeconds,
      },
      { emitEvent: false },
    );
    this.formRevision.update((n) => n + 1);
  }

  private clearConflictState(): void {
    this.hasConflict.set(false);
    this.isFetchingLatest.set(false);
    this.conflictFetchError.set(null);
    this.latestServerSource.set(null);
    this.pendingConflictAction.set(null);
  }

  private expandOptionalIfInvalid(): void {
    const optionalKeys = [
      'authorOrCreator',
      'publisher',
      'sourceUrl',
      'coverColorHex',
      'totalPages',
      'currentPage',
      'totalDurationSeconds',
      'currentPositionSeconds',
    ] as const;

    const hasOptionalInvalid =
      optionalKeys.some((key) => this.form.controls[key].invalid) ||
      this.form.hasError('currentPageExceedsTotal') ||
      this.form.hasError('currentPositionExceedsTotal');

    if (hasOptionalInvalid) {
      this.optionalSectionOpen.set(true);
    }
  }

  private buildCreatePayload(): CreateSourceRequestDto {
    const raw = this.form.getRawValue();
    return {
      title: raw.title.trim(),
      type: raw.type,
      targetLevel: raw.targetLevel,
      status: raw.status,
      authorOrCreator: this.normalizeOptionalText(raw.authorOrCreator),
      publisher: this.normalizeOptionalText(raw.publisher),
      sourceUrl: this.normalizeOptionalText(raw.sourceUrl),
      coverColorHex: this.normalizeOptionalText(raw.coverColorHex),
      totalPages: raw.totalPages,
      currentPage: raw.currentPage,
      totalDurationSeconds: raw.totalDurationSeconds,
      currentPositionSeconds: raw.currentPositionSeconds,
    };
  }

  private normalizeOptionalText(value: string): string | null {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
}