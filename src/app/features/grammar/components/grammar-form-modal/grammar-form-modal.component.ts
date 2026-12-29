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
import { EntityId } from '../../../../core/models/auth.models';
import { CEFR_LEVEL_OPTIONS, CefrLevel } from '../../../../core/models/enums';
import { ToastService } from '../../../../core/services/toast.service';
import { UiBadgeComponent } from '../../../../shared/components/ui-badge/ui-badge.component';
import { UiConfirmationDialogComponent } from '../../../../shared/components/ui-confirmation-dialog/ui-confirmation-dialog.component';
import { UiInputComponent } from '../../../../shared/components/ui-input/ui-input.component';
import { UiModalComponent } from '../../../../shared/components/ui-modal/ui-modal.component';
import { UiPrimaryButtonComponent } from '../../../../shared/components/ui-primary-button/ui-primary-button.component';
import { UiSecondaryButtonComponent } from '../../../../shared/components/ui-secondary-button/ui-secondary-button.component';
import {
  UiSelectComponent,
  UiSelectOption,
} from '../../../../shared/components/ui-select/ui-select.component';
import { UiTextareaComponent } from '../../../../shared/components/ui-textarea/ui-textarea.component';
import { SourceDto } from '../../../sources/models/sources.models';
import {
  CreateGrammarNoteRequestDto,
  GRAMMAR_CATEGORY_SUGGESTIONS,
  GrammarNoteDto,
  UpdateGrammarNoteRequestDto,
} from '../../models/grammar.models';
import { GrammarHighlightPipe } from '../../pipes/grammar-highlight.pipe';
import { GrammarService } from '../../services/grammar.service';

type ConflictConfirmationAction = 'load-server' | 'overwrite' | null;

function optionalIntegerValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return Number.isInteger(Number(value)) ? null : { notInteger: true };
}

@Component({
  selector: 'app-grammar-form-modal',
  imports: [
    ReactiveFormsModule,
    GrammarHighlightPipe,
    UiModalComponent,
    UiInputComponent,
    UiTextareaComponent,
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
      [title]="isEditMode() ? 'تعديل القاعدة السياقية' : 'إضافة قاعدة سياقية جديدة'"
      [description]="
        isEditMode()
          ? 'حدّث التركيب المظلل أو الشرح التحليلي أو جملة المحاكاة الخاصة بك.'
          : 'سجّل تركيباً نحوياً لفت انتباهك في رواية أو بودكاست واشرح لماذا اختاره الكاتب.'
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
                تم تحديث هذه القاعدة في نافذة أخرى
              </p>
              <app-badge tone="highlight">مسودتك محفوظة</app-badge>
            </div>

            <p class="leading-relaxed text-amber-900/90 dark:text-amber-200">
              لم يتم مسح تعديلاتك الحالية. اختر بين تحميل أحدث نسخة من الخادم أو اعتماد تعديلاتك الحالية بعد مراجعة التغييرات الأحدث.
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
                <app-secondary-button size="sm" (pressed)="fetchLatestServerCopy()">
                  إعادة محاولة جلب أحدث نسخة
                </app-secondary-button>
              </div>
            } @else if (latestServerNote(); as serverCopy) {
              <div class="space-y-1.5 rounded-xl border border-amber-200 bg-white/90 p-3 text-xs text-stone-700 dark:border-amber-900/70 dark:bg-stone-900 dark:text-stone-200">
                <p class="font-semibold text-stone-900 dark:text-stone-100">
                  ملخص أحدث نسخة على الخادم:
                </p>
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    العنوان:
                    <strong class="font-semibold text-stone-900 dark:text-stone-100" dir="auto">
                      {{ serverCopy.ruleTitle }}
                    </strong>
                  </span>
                  <span>
                    الباب:
                    <strong class="en-text font-semibold text-stone-900 dark:text-stone-100">
                      {{ serverCopy.grammarCategory }}
                    </strong>
                  </span>
                  <span>
                    التركيب:
                    <strong class="en-text font-semibold text-indigo-700 dark:text-indigo-300">
                      {{ serverCopy.highlightedStructure }}
                    </strong>
                  </span>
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

        <!-- أخطاء الخادم العامة -->
        @if (serverError()) {
          <div
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-relaxed text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
          >
            {{ serverError() }}
          </div>
        }

        <!-- الحقول الأساسية -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <app-select
            formControlName="learningSourceId"
            label="المصدر التعليمي"
            placeholder="اختر المصدر"
            [required]="true"
            [options]="sourceOptions()"
            [error]="sourceError()"
          />

          <app-select
            formControlName="cefrLevel"
            label="المستوى اللغوي (CEFR)"
            [required]="true"
            [options]="cefrLevelOptions"
          />
        </div>

        <app-input
          formControlName="ruleTitle"
          label="عنوان القاعدة أو الفكرة النحوية"
          dir="auto"
          placeholder="مثال: Past Perfect for an earlier past state"
          [required]="true"
          [error]="ruleTitleError()"
        />

        <!-- الباب النحوي مع اقتراحات سريعة قابلة للنقر -->
        <div class="space-y-2">
          <app-input
            formControlName="grammarCategory"
            label="الباب النحوي العام"
            dir="auto"
            placeholder="مثال: Past Tenses أو Conditionals"
            [required]="true"
            [error]="categoryError()"
          />

          <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="أبواب نحوية مقترحة">
            @for (cat of categorySuggestions; track cat) {
              <button
                type="button"
                class="en-text rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
                [class.border-indigo-600]="form.controls.grammarCategory.value === cat"
                [class.bg-indigo-50]="form.controls.grammarCategory.value === cat"
                [class.text-indigo-800]="form.controls.grammarCategory.value === cat"
                [class.dark:border-indigo-400]="form.controls.grammarCategory.value === cat"
                [class.dark:bg-indigo-950]="form.controls.grammarCategory.value === cat"
                [class.dark:text-indigo-200]="form.controls.grammarCategory.value === cat"
                [class.border-stone-200]="form.controls.grammarCategory.value !== cat"
                [class.bg-stone-50]="form.controls.grammarCategory.value !== cat"
                [class.text-stone-600]="form.controls.grammarCategory.value !== cat"
                [class.hover:bg-stone-100]="form.controls.grammarCategory.value !== cat"
                [class.dark:border-stone-800]="form.controls.grammarCategory.value !== cat"
                [class.dark:bg-stone-900]="form.controls.grammarCategory.value !== cat"
                [class.dark:text-stone-300]="form.controls.grammarCategory.value !== cat"
                [class.dark:hover:bg-stone-800]="form.controls.grammarCategory.value !== cat"
                (click)="selectCategory(cat)"
              >
                {{ cat }}
              </button>
            }
          </div>
        </div>

        <!-- الجملة الأصلية + التركيب المظلل + المعاينة الحيّة الآمنة -->
        <div class="space-y-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 dark:border-stone-800 dark:bg-stone-950/50">
          <app-textarea
            formControlName="contextSentence"
            label="الجملة الأصلية كما وردت في المصدر"
            dir="ltr"
            placeholder="His wife had been a good cook."
            [required]="true"
            [error]="contextSentenceError()"
          />

          <app-input
            formControlName="highlightedStructure"
            label="التركيب المستهدف تظليله داخل الجملة"
            dir="ltr"
            placeholder="مثال: had been"
            [required]="true"
            [error]="highlightedStructureError()"
          />

          <!-- معاينة حيّة بـ GrammarHighlightPipe الآمن دون innerHTML -->
          @if (previewSentence()) {
            <div class="space-y-1.5 rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-3 dark:border-indigo-900/70 dark:bg-indigo-950/40">
              <p class="text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                معاينة التظليل السياقي المباشرة:
              </p>
              <p class="en-text text-sm leading-relaxed text-stone-900 dark:text-stone-100">
                @for (segment of previewSentence() | grammarHighlight: previewHighlight(); track $index) {
                  @if (segment.highlighted) {
                    <mark class="rounded bg-indigo-200/85 px-1 py-0.5 font-semibold text-indigo-950 dark:bg-indigo-800/80 dark:text-indigo-100">{{ segment.text }}</mark>
                  } @else {
                    {{ segment.text }}
                  }
                }
              </p>
              @if (!highlightMatchesSentence()) {
                <p class="text-xs text-amber-800 dark:text-amber-300">
                  ملاحظة: التركيب المظلل لا يطابق نصاً داخل الجملة أعلاه حالياً — تأكد من تهجئته.
                </p>
              }
            </div>
          }
        </div>

        <app-textarea
          formControlName="whyUsedExplanation"
          label="لماذا استخدم الكاتب هذا التركيب؟ (الشرح التحليلي)"
          dir="auto"
          placeholder="اشرح لماذا اختار الكاتب هذا التركيب بالذات في هذا السياق..."
          [required]="true"
          [error]="whyUsedError()"
        />

        <label class="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-stone-800 dark:text-stone-200">
          <input
            type="checkbox"
            formControlName="isFavorite"
            class="size-4 rounded border-stone-300 accent-teal-700"
          />
          <span>إضافة إلى القواعد المفضلة</span>
        </label>

        <!-- التدرج في إظهار التفاصيل (Progressive Disclosure) -->
        <details
          [open]="optionalOpen()"
          (toggle)="onDetailsToggle($event)"
          class="rounded-2xl border border-stone-200 bg-stone-50/70 px-4 py-3.5 dark:border-stone-800 dark:bg-stone-950/60"
        >
          <summary class="cursor-pointer select-none text-sm font-semibold text-stone-800 dark:text-stone-200">
            مقارنة البدائل، جملة المحاكاة، ورقم الصفحة/التوقيت (اختياري)
          </summary>

          <div class="mt-4 space-y-4">
            <app-textarea
              formControlName="alternativeComparison"
              label="مقارنة بالبدائل (اختياري)"
              dir="auto"
              placeholder="مثال: الفرق بين استخدام had been واستخدام was في هذا الموضع..."
            />

            <app-textarea
              formControlName="userImitationSentence"
              label="جملة محاكاة من تأليفك على نفس النمط (اختياري)"
              dir="ltr"
              placeholder="He had been a teacher before moving abroad."
            />

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-input
                formControlName="pageNumber"
                label="رقم الصفحة (اختياري)"
                type="number"
                dir="ltr"
                inputMode="numeric"
                [min]="1"
                [step]="1"
                [error]="pageNumberError()"
              />

              <app-input
                formControlName="audioTimestampSeconds"
                label="التوقيت بالثواني في البودكاست (اختياري)"
                type="number"
                dir="ltr"
                inputMode="numeric"
                [min]="0"
                [step]="1"
                [error]="audioTimestampError()"
              />
            </div>
          </div>
        </details>
      </form>

      <div modalFooter class="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <app-secondary-button [disabled]="isSubmitting()" (pressed)="handleClose()">
          إلغاء
        </app-secondary-button>

        <app-primary-button
          [loading]="isSubmitting()"
          [disabled]="hasConflict()"
          (pressed)="onSubmit()"
        >
          {{ isEditMode() ? 'حفظ التعديلات' : 'إضافة القاعدة' }}
        </app-primary-button>
      </div>
    </app-modal>

    <!-- تأكيد صريح قبل تنفيذ أحد خياري حل تعارض 409 -->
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
export class GrammarFormModalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly grammarService = inject(GrammarService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly open = input<boolean>(false);
  readonly note = input<GrammarNoteDto | null>(null);
  readonly sources = input<readonly SourceDto[]>([]);
  readonly preselectedSourceId = input<EntityId | null>(null);

  readonly closed = output<void>();
  readonly saved = output<GrammarNoteDto>();
  readonly serverVersionLoaded = output<GrammarNoteDto>();

  protected readonly cefrLevelOptions = CEFR_LEVEL_OPTIONS;
  protected readonly categorySuggestions = GRAMMAR_CATEGORY_SUGGESTIONS;

  protected readonly form = this.fb.group({
    learningSourceId: this.fb.control<EntityId | null>(null, [Validators.required]),
    ruleTitle: this.fb.nonNullable.control<string>('', [
      Validators.required,
      Validators.maxLength(200),
    ]),
    grammarCategory: this.fb.nonNullable.control<string>('', [
      Validators.required,
      Validators.maxLength(100),
    ]),
    cefrLevel: this.fb.nonNullable.control<CefrLevel>(CefrLevel.B2, [Validators.required]),
    contextSentence: this.fb.nonNullable.control<string>('', [
      Validators.required,
      Validators.maxLength(1200),
    ]),
    highlightedStructure: this.fb.nonNullable.control<string>('', [
      Validators.required,
      Validators.maxLength(200),
    ]),
    whyUsedExplanation: this.fb.nonNullable.control<string>('', [
      Validators.required,
      Validators.maxLength(2000),
    ]),
    alternativeComparison: this.fb.nonNullable.control<string>('', [Validators.maxLength(1500)]),
    userImitationSentence: this.fb.nonNullable.control<string>('', [Validators.maxLength(1000)]),
    pageNumber: this.fb.control<number | null>(null, [
      Validators.min(1),
      optionalIntegerValidator,
    ]),
    audioTimestampSeconds: this.fb.control<number | null>(null, [
      Validators.min(0),
      optionalIntegerValidator,
    ]),
    isFavorite: this.fb.nonNullable.control<boolean>(false),
  });

  private readonly formRevision = signal(0);
  private lastInitializedKey: string | null = null;
  private activeRowVersion: string | null = null;

  protected readonly submitted = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly optionalOpen = signal(false);

  // حالة تعارض التزامن 409 Conflict منفصلة عن مسودة النموذج
  protected readonly hasConflict = signal(false);
  protected readonly isFetchingLatest = signal(false);
  protected readonly conflictFetchError = signal<string | null>(null);
  protected readonly latestServerNote = signal<GrammarNoteDto | null>(null);
  protected readonly pendingConflictAction = signal<ConflictConfirmationAction>(null);

  protected readonly isEditMode = computed(() => this.note() !== null);

  protected readonly sourceOptions = computed<readonly UiSelectOption<EntityId>[]>(() =>
    this.sources().map((s) => ({
      value: s.id,
      label: s.isDefaultVault ? `${s.title} (الخزنة العامة)` : s.title,
    })),
  );

  protected readonly previewSentence = computed(() => {
    this.formRevision();
    return this.form.controls.contextSentence.value.trim();
  });

  protected readonly previewHighlight = computed(() => {
    this.formRevision();
    return this.form.controls.highlightedStructure.value.trim();
  });

  protected readonly highlightMatchesSentence = computed(() => {
    const sentence = this.previewSentence();
    const target = this.previewHighlight();
    if (!sentence || !target) return true;
    return sentence.toLowerCase().includes(target.toLowerCase());
  });

  protected readonly sourceError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.learningSourceId;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى اختيار المصدر التعليمي.';
    return null;
  });

  protected readonly ruleTitleError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.ruleTitle;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى إدخال عنوان القاعدة.';
    if (c.hasError('maxlength')) return 'يجب ألا يتجاوز العنوان 200 حرف.';
    return null;
  });

  protected readonly categoryError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.grammarCategory;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى تحديد الباب النحوي.';
    if (c.hasError('maxlength')) return 'يجب ألا يتجاوز الباب النحوي 100 حرف.';
    return null;
  });

  protected readonly contextSentenceError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.contextSentence;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى إدخال الجملة الأصلية.';
    if (c.hasError('maxlength')) return 'يجب ألا تتجاوز الجملة 1200 حرف.';
    return null;
  });

  protected readonly highlightedStructureError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.highlightedStructure;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى إدخال التركيب المستهدف تظليله.';
    if (c.hasError('maxlength')) return 'يجب ألا يتجاوز التركيب المظلل 200 حرف.';
    return null;
  });

  protected readonly whyUsedError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.whyUsedExplanation;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى كتابة الشرح التحليلي لسبب استخدام التركيب.';
    if (c.hasError('maxlength')) return 'يجب ألا يتجاوز الشرح 2000 حرف.';
    return null;
  });

  protected readonly pageNumberError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.pageNumber;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('notInteger')) return 'أدخل رقم صفحة صحيحاً.';
    if (c.hasError('min')) return 'يجب أن يكون رقم الصفحة 1 على الأقل.';
    return null;
  });

  protected readonly audioTimestampError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.audioTimestampSeconds;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('notInteger')) return 'أدخل التوقيت عدداً صحيحاً بالثواني.';
    if (c.hasError('min')) return 'لا يمكن أن يكون التوقيت سالباً.';
    return null;
  });

  protected readonly confirmationTitle = computed(() =>
    this.pendingConflictAction() === 'overwrite'
      ? 'تأكيد اعتماد تعديلاتك'
      : 'تأكيد تحميل نسخة السيرفر',
  );

  protected readonly confirmationMessage = computed(() =>
    this.pendingConflictAction() === 'overwrite'
      ? 'إعادة إرسال تعديلاتك الحالية باستخدام أحدث إصدار من الخادم قد تكتب فوق تغييرات أحدث حُفظت في نافذة أخرى. هل تريد المتابعة؟'
      : 'سيتم استبدال الحقول الحالية بأحدث بيانات الخادم والتخلّص من مسودتك غير المحفوظة. هل تريد المتابعة؟',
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
      const currentNote = this.note();
      const sourcesList = this.sources();
      const preselected = this.preselectedSourceId();

      untracked(() => {
        if (!isOpen) {
          this.lastInitializedKey = null;
          return;
        }

        const initKey = currentNote ? `edit:${currentNote.id}` : 'create';
        if (this.lastInitializedKey !== initKey) {
          this.lastInitializedKey = initKey;
          this.initializeForm(currentNote, sourcesList, preselected);
        } else if (
          !currentNote &&
          this.form.controls.learningSourceId.value === null &&
          sourcesList.length > 0
        ) {
          this.form.controls.learningSourceId.setValue(
            this.resolveDefaultSourceId(sourcesList, preselected),
            { emitEvent: false },
          );
          this.formRevision.update((n) => n + 1);
        }
      });
    });
  }

  protected selectCategory(category: string): void {
    this.form.controls.grammarCategory.setValue(category);
    this.form.controls.grammarCategory.markAsDirty();
    this.form.controls.grammarCategory.markAsTouched();
  }

  protected onDetailsToggle(event: Event): void {
    this.optionalOpen.set((event.target as HTMLDetailsElement).open);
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

    const editingNote = this.note();
    if (!editingNote) {
      this.submitCreate();
      return;
    }

    const rowVersion = this.activeRowVersion ?? editingNote.rowVersion;
    this.submitUpdate(editingNote.id, rowVersion);
  }

  protected fetchLatestServerCopy(): void {
    const editingNote = this.note();
    if (!editingNote || this.isFetchingLatest()) {
      return;
    }

    this.isFetchingLatest.set(true);
    this.conflictFetchError.set(null);

    this.grammarService
      .getById(editingNote.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isFetchingLatest.set(false)),
      )
      .subscribe({
        next: (freshNote) => {
          this.latestServerNote.set(freshNote);
        },
        error: (error: unknown) => {
          this.conflictFetchError.set(parseHttpError(error).message);
        },
      });
  }

  protected requestConflictAction(action: 'load-server' | 'overwrite'): void {
    if (!this.latestServerNote() || this.isSubmitting()) {
      return;
    }
    this.pendingConflictAction.set(action);
  }

  protected confirmConflictAction(): void {
    const action = this.pendingConflictAction();
    const serverCopy = this.latestServerNote();
    const editingNote = this.note();

    if (!action || !serverCopy || !editingNote) {
      this.pendingConflictAction.set(null);
      return;
    }

    if (action === 'load-server') {
      this.pendingConflictAction.set(null);
      this.applyNoteToForm(serverCopy);
      this.clearConflictState();
      this.serverError.set(null);
      this.toastService.info('تم تحميل أحدث نسخة للقاعدة من الخادم.');
      this.serverVersionLoaded.emit(serverCopy);
      return;
    }

    // إعادة إرسال المسودة المحلية بـ rowVersion الأحدث بعد التأكيد الصريح فقط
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
    this.submitUpdate(editingNote.id, serverCopy.rowVersion);
  }

  private submitCreate(): void {
    const raw = this.form.getRawValue();
    if (raw.learningSourceId === null) return;

    const payload: CreateGrammarNoteRequestDto = {
      learningSourceId: raw.learningSourceId,
      ruleTitle: raw.ruleTitle.trim(),
      grammarCategory: raw.grammarCategory.trim(),
      contextSentence: raw.contextSentence.trim(),
      highlightedStructure: raw.highlightedStructure.trim(),
      whyUsedExplanation: raw.whyUsedExplanation.trim(),
      cefrLevel: raw.cefrLevel,
      alternativeComparison: this.normalizeOptional(raw.alternativeComparison),
      userImitationSentence: this.normalizeOptional(raw.userImitationSentence),
      pageNumber: raw.pageNumber,
      audioTimestampSeconds: raw.audioTimestampSeconds,
      isFavorite: raw.isFavorite,
    };

    this.isSubmitting.set(true);
    this.grammarService
      .create(payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        next: (created) => {
          this.toastService.success('تمت إضافة القاعدة السياقية بنجاح.');
          this.saved.emit(created);
        },
        error: (error: unknown) => {
          this.serverError.set(parseHttpError(error).message);
        },
      });
  }

  private submitUpdate(id: EntityId, rowVersion: string): void {
    const raw = this.form.getRawValue();
    if (raw.learningSourceId === null) return;

    const payload: UpdateGrammarNoteRequestDto = {
      learningSourceId: raw.learningSourceId,
      ruleTitle: raw.ruleTitle.trim(),
      grammarCategory: raw.grammarCategory.trim(),
      contextSentence: raw.contextSentence.trim(),
      highlightedStructure: raw.highlightedStructure.trim(),
      whyUsedExplanation: raw.whyUsedExplanation.trim(),
      cefrLevel: raw.cefrLevel,
      isFavorite: raw.isFavorite,
      rowVersion,
      alternativeComparison: this.normalizeOptional(raw.alternativeComparison),
      userImitationSentence: this.normalizeOptional(raw.userImitationSentence),
      pageNumber: raw.pageNumber,
      audioTimestampSeconds: raw.audioTimestampSeconds,
    };

    this.isSubmitting.set(true);
    this.grammarService
      .update(id, payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        next: (updated) => {
          this.clearConflictState();
          this.toastService.success('تم حفظ تعديلات القاعدة بنجاح.');
          this.saved.emit(updated);
        },
        error: (error: unknown) => {
          const parsed = parseHttpError(error);

          if (parsed.isConcurrencyConflict) {
            this.hasConflict.set(true);
            this.latestServerNote.set(null);
            this.conflictFetchError.set(null);
            this.toastService.warning('تم تحديث هذه البيانات في نافذة أخرى.');
            this.fetchLatestServerCopy();
            return;
          }

          this.serverError.set(parsed.message);
        },
      });
  }

  private initializeForm(
    note: GrammarNoteDto | null,
    sourcesList: readonly SourceDto[],
    preselected: EntityId | null,
  ): void {
    this.submitted.set(false);
    this.serverError.set(null);
    this.clearConflictState();

    if (note) {
      this.applyNoteToForm(note);
      this.optionalOpen.set(
        Boolean(
          note.alternativeComparison ||
            note.userImitationSentence ||
            note.pageNumber !== null ||
            note.audioTimestampSeconds !== null,
        ),
      );
      return;
    }

    this.activeRowVersion = null;
    this.optionalOpen.set(false);
    this.form.reset(
      {
        learningSourceId: this.resolveDefaultSourceId(sourcesList, preselected),
        ruleTitle: '',
        grammarCategory: '',
        cefrLevel: CefrLevel.B2,
        contextSentence: '',
        highlightedStructure: '',
        whyUsedExplanation: '',
        alternativeComparison: '',
        userImitationSentence: '',
        pageNumber: null,
        audioTimestampSeconds: null,
        isFavorite: false,
      },
      { emitEvent: false },
    );
    this.formRevision.update((n) => n + 1);
  }

  private applyNoteToForm(note: GrammarNoteDto): void {
    this.activeRowVersion = note.rowVersion;
    this.form.reset(
      {
        learningSourceId: note.learningSourceId,
        ruleTitle: note.ruleTitle,
        grammarCategory: note.grammarCategory,
        cefrLevel: note.cefrLevel,
        contextSentence: note.contextSentence,
        highlightedStructure: note.highlightedStructure,
        whyUsedExplanation: note.whyUsedExplanation,
        alternativeComparison: note.alternativeComparison ?? '',
        userImitationSentence: note.userImitationSentence ?? '',
        pageNumber: note.pageNumber,
        audioTimestampSeconds: note.audioTimestampSeconds,
        isFavorite: note.isFavorite,
      },
      { emitEvent: false },
    );
    this.formRevision.update((n) => n + 1);
  }

  private clearConflictState(): void {
    this.hasConflict.set(false);
    this.isFetchingLatest.set(false);
    this.conflictFetchError.set(null);
    this.latestServerNote.set(null);
    this.pendingConflictAction.set(null);
  }

  private expandOptionalIfInvalid(): void {
    if (
      this.form.controls.alternativeComparison.invalid ||
      this.form.controls.userImitationSentence.invalid ||
      this.form.controls.pageNumber.invalid ||
      this.form.controls.audioTimestampSeconds.invalid
    ) {
      this.optionalOpen.set(true);
    }
  }

  private resolveDefaultSourceId(
    sourcesList: readonly SourceDto[],
    preselected: EntityId | null,
  ): EntityId | null {
    if (preselected !== null && sourcesList.some((s) => s.id === preselected)) {
      return preselected;
    }
    const defaultVault = sourcesList.find((s) => s.isDefaultVault);
    return defaultVault?.id ?? sourcesList[0]?.id ?? null;
  }

  private normalizeOptional(value: string): string | null {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
}