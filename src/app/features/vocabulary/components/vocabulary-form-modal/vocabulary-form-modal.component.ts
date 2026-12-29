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
import {
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  finalize,
  of,
  switchMap,
} from 'rxjs';
import { parseHttpError } from '../../../../core/models/api-error.model';
import { EntityId } from '../../../../core/models/auth.models';
import {
  CEFR_LEVEL_LABELS,
  CEFR_LEVEL_OPTIONS,
  CefrLevel,
  ENTRY_TYPE_LABELS,
  ENTRY_TYPE_OPTIONS,
  LanguageRegister,
  PART_OF_SPEECH_OPTIONS,
  PartOfSpeech,
  REGISTER_OPTIONS,
  VocabularyEntryType,
} from '../../../../core/models/enums';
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
  CreateVocabularyRequestDto,
  DuplicateCheckResultDto,
  UpdateVocabularyRequestDto,
  VocabularyCardDto,
} from '../../models/vocabulary.models';
import { VocabularyService } from '../../services/vocabulary.service';

type ConflictConfirmationAction = 'load-server' | 'overwrite' | null;

function optionalIntegerValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return Number.isInteger(Number(value)) ? null : { notInteger: true };
}

@Component({
  selector: 'app-vocabulary-form-modal',
  imports: [
    ReactiveFormsModule,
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
      [title]="isEditMode() ? 'تعديل بطاقة الكلمة' : 'إضافة كلمة جديدة إلى الخزنة'"
      [description]="
        isEditMode()
          ? 'حدّث بيانات البطاقة الأم والملاحظات اللغوية دون التأثير على سياقاتها.'
          : 'أضف الكلمة مع أول سياق ومعنى وردت فيه، ويمكنك لاحقاً إضافة معانٍ وسياقات أخرى تحت البطاقة نفسها.'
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
                تم تحديث هذه البطاقة في نافذة أخرى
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
            } @else if (latestServerCard(); as serverCopy) {
              <div class="space-y-2 rounded-xl border border-amber-200 bg-white/90 p-3 text-xs text-stone-700 dark:border-amber-900/70 dark:bg-stone-900 dark:text-stone-200">
                <p class="font-semibold text-stone-900 dark:text-stone-100">
                  ملخص أحدث نسخة على الخادم:
                </p>
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    الكلمة:
                    <bdi class="en-text ms-1 font-semibold text-stone-900 dark:text-stone-100">
                      {{ serverCopy.word }}
                    </bdi>
                  </span>
                  <span>
                    النوع:
                    <strong class="font-semibold text-stone-900 dark:text-stone-100">
                      {{ entryTypeLabel(serverCopy.entryType) }}
                    </strong>
                  </span>
                  <span>
                    المستوى:
                    <strong class="en-text font-semibold text-stone-900 dark:text-stone-100">
                      {{ cefrLabel(serverCopy.cefrLevel) }}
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

        <!-- الحقول الأساسية للكلمة -->
        <div class="space-y-3">
          <app-input
            formControlName="word"
            label="الكلمة أو التعبير بالإنجليزية"
            dir="ltr"
            placeholder="مثال: Reluctant أو Give up"
            [required]="true"
            [error]="wordError()"
          />

          <!-- مؤشر فحص التكرار الذكي -->
          @if (!isEditMode() && isCheckingDuplicate()) {
            <p class="text-xs text-stone-500 dark:text-stone-400">
              جارٍ التحقق من وجود الكلمة في خزنتك...
            </p>
          }

          <!-- بطاقة كشف التكرار الذكي (Duplicate Detection) -->
          @if (!isEditMode() && duplicateResult()?.exists && duplicateResult()?.existingWord; as existing) {
            <div
              role="status"
              class="space-y-3 rounded-2xl border border-teal-200 bg-teal-50/80 p-4 text-sm dark:border-teal-900 dark:bg-teal-950/60"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="font-semibold text-teal-900 dark:text-teal-100">
                  {{ duplicateResult()?.message || 'هذه الكلمة موجودة لديك بالفعل في الخزنة' }}
                </p>
                <app-badge tone="primary">
                  {{ existing.contexts.length }} سياق محفوظ
                </app-badge>
              </div>

              @if (existing.contexts.length > 0) {
                <p class="text-xs leading-relaxed text-teal-900/90 dark:text-teal-200">
                  أبرز المعاني المحفوظة حالياً:
                  <strong class="font-semibold">
                    {{ summarizeMeanings(existing) }}
                  </strong>
                </p>
              }

              <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <app-secondary-button
                  size="sm"
                  (pressed)="onViewExisting(existing)"
                >
                  عرض البطاقة الموجودة
                </app-secondary-button>

                <app-primary-button
                  size="sm"
                  (pressed)="onAddContextToExisting(existing)"
                >
                  إضافة معنى وسياق جديد تحتها
                </app-primary-button>
              </div>
            </div>
          }

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <app-select
              formControlName="entryType"
              label="نوع المدخل"
              [required]="true"
              [options]="entryTypeOptions"
            />

            <app-select
              formControlName="cefrLevel"
              label="المستوى اللغوي (CEFR)"
              [required]="true"
              [options]="cefrLevelOptions"
            />
          </div>

          <label class="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-stone-800 dark:text-stone-200">
            <input
              type="checkbox"
              formControlName="isFavorite"
              class="size-4 rounded border-stone-300 accent-teal-700"
            />
            <span>إضافة إلى المفضلة للوصول السريع</span>
          </label>
        </div>

        <!-- قسم السياق الأول الإلزامي (في وضع الإضافة فقط) -->
        @if (!isEditMode()) {
          <div class="space-y-4 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 dark:border-stone-800 dark:bg-stone-950/50">
            <div class="space-y-0.5">
              <h3 class="text-sm font-semibold text-stone-900 dark:text-stone-100">
                السياق والمعنى الأول (إلزامي)
              </h3>
              <p class="text-xs text-stone-600 dark:text-stone-300">
                لا تُحفظ الكلمة معزولة — اربطها بالمصدر والجملة الأصلية التي صادفتها فيها.
              </p>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <app-select
                formControlName="learningSourceId"
                label="المصدر التعليمي"
                placeholder="اختر المصدر"
                [required]="true"
                [options]="sourceOptions()"
                [error]="sourceError()"
              />

              <app-select
                formControlName="partOfSpeech"
                label="القسم النحوي"
                [required]="true"
                [options]="partOfSpeechOptions"
              />

              <app-select
                formControlName="register"
                label="طابع الاستخدام"
                [required]="true"
                [options]="registerOptions"
              />
            </div>

            <app-input
              formControlName="arabicTranslation"
              label="المعنى الدقيق بالعربية في هذا السياق"
              placeholder="مثال: متردد / غير راغب"
              [required]="true"
              [error]="arabicTranslationError()"
            />

            <app-textarea
              formControlName="contextSentence"
              label="الجملة الأصلية كما وردت في المصدر"
              dir="ltr"
              placeholder="He seemed reluctant to answer the question."
              [required]="true"
              [error]="contextSentenceError()"
            />

            <!-- التدرج في إظهار التفاصيل الإضافية للسياق الأول -->
            <details
              [open]="optionalContextOpen()"
              (toggle)="onContextDetailsToggle($event)"
              class="rounded-xl border border-stone-200 bg-white/80 px-3.5 py-2.5 dark:border-stone-800 dark:bg-stone-900/80"
            >
              <summary class="cursor-pointer select-none text-xs font-semibold text-stone-700 dark:text-stone-200">
                تفاصيل إضافية للسياق (التعريف، ترجمة الجملة، مثال شخصي، الصفحة أو التوقيت)
              </summary>

              <div class="mt-3.5 space-y-3.5">
                <app-input
                  formControlName="englishDefinition"
                  label="التعريف بالإنجليزية (اختياري)"
                  dir="ltr"
                  placeholder="Unwilling and hesitant"
                />

                <app-textarea
                  formControlName="contextTranslation"
                  label="ترجمة الجملة الأصلية للعربية (اختياري)"
                  placeholder="بدا متردداً في الإجابة عن السؤال."
                />

                <app-textarea
                  formControlName="personalExampleSentence"
                  label="جملة محاكاة من تأليفك (اختياري)"
                  dir="ltr"
                  placeholder="I was reluctant to accept the offer at first."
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
          </div>
        }

        <!-- التفاصيل اللغوية الإثرائية للبطاقة (Progressive Disclosure) -->
        <details
          [open]="optionalCardOpen()"
          (toggle)="onCardDetailsToggle($event)"
          class="rounded-2xl border border-stone-200 bg-stone-50/70 px-4 py-3.5 dark:border-stone-800 dark:bg-stone-950/60"
        >
          <summary class="cursor-pointer select-none text-sm font-semibold text-stone-800 dark:text-stone-200">
            ملاحظات لغوية وإثرائية (IPA، المتلازمات، المرادفات، ملاحظاتك الشخصية)
          </summary>

          <div class="mt-4 space-y-4">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-input
                formControlName="phoneticIpa"
                label="الرمز الصوتي (IPA)"
                dir="ltr"
                placeholder="/rɪˈlʌk.tənt/"
              />

              <app-input
                formControlName="wordFamily"
                label="عائلة الكلمة ومشتقاتها"
                dir="ltr"
                placeholder="reluctance, reluctantly"
              />
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-input
                formControlName="collocations"
                label="المتلازمات اللفظية (Collocations)"
                dir="ltr"
                placeholder="reluctant to admit, deeply reluctant"
              />

              <app-input
                formControlName="synonyms"
                label="المرادفات (Synonyms)"
                dir="ltr"
                placeholder="hesitant, unwilling"
              />
            </div>

            <app-textarea
              formControlName="usageNote"
              label="ملاحظة الاستخدام اللغوي (Usage Note)"
              dir="auto"
              placeholder="مثال: غالباً ما يتبعها (to + فعل في المصدر)."
            />

            <app-textarea
              formControlName="personalNotes"
              label="ملاحظاتك الشخصية الحرة"
              dir="auto"
              placeholder="أي رابط ذهني أو ملاحظة تساعدك على تذكّر الكلمة."
            />
          </div>
        </details>
      </form>

      <div modalFooter class="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <app-secondary-button [disabled]="isSubmitting()" (pressed)="handleClose()">
          إلغاء
        </app-secondary-button>

        <app-primary-button
          [loading]="isSubmitting()"
          [disabled]="hasConflict() || (!isEditMode() && Boolean(duplicateResult()?.exists))"
          (pressed)="onSubmit()"
        >
          {{ isEditMode() ? 'حفظ التعديلات' : 'إضافة الكلمة' }}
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
export class VocabularyFormModalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly vocabularyService = inject(VocabularyService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly open = input<boolean>(false);
  readonly card = input<VocabularyCardDto | null>(null);
  readonly sources = input<readonly SourceDto[]>([]);
  readonly preselectedSourceId = input<EntityId | null>(null);

  readonly closed = output<void>();
  readonly saved = output<VocabularyCardDto>();
  readonly serverVersionLoaded = output<VocabularyCardDto>();
  readonly viewExistingWord = output<VocabularyCardDto>();
  readonly addContextToExistingWord = output<VocabularyCardDto>();

  protected readonly Boolean = Boolean;
  protected readonly entryTypeOptions = ENTRY_TYPE_OPTIONS;
  protected readonly cefrLevelOptions = CEFR_LEVEL_OPTIONS;
  protected readonly partOfSpeechOptions = PART_OF_SPEECH_OPTIONS;
  protected readonly registerOptions = REGISTER_OPTIONS;

  protected readonly form = this.fb.group({
    // حقول البطاقة الأم
    word: this.fb.nonNullable.control<string>('', [
      Validators.required,
      Validators.maxLength(150),
    ]),
    entryType: this.fb.nonNullable.control<VocabularyEntryType>(VocabularyEntryType.Word, [
      Validators.required,
    ]),
    cefrLevel: this.fb.nonNullable.control<CefrLevel>(CefrLevel.B1, [Validators.required]),
    isFavorite: this.fb.nonNullable.control<boolean>(false),
    phoneticIpa: this.fb.nonNullable.control<string>('', [Validators.maxLength(100)]),
    collocations: this.fb.nonNullable.control<string>('', [Validators.maxLength(500)]),
    synonyms: this.fb.nonNullable.control<string>('', [Validators.maxLength(500)]),
    wordFamily: this.fb.nonNullable.control<string>('', [Validators.maxLength(500)]),
    usageNote: this.fb.nonNullable.control<string>('', [Validators.maxLength(1000)]),
    personalNotes: this.fb.nonNullable.control<string>('', [Validators.maxLength(1000)]),

    // حقول السياق الأول (تُتحقق وتُرسل في وضع الإضافة فقط)
    learningSourceId: this.fb.control<EntityId | null>(null),
    partOfSpeech: this.fb.nonNullable.control<PartOfSpeech>(PartOfSpeech.Noun),
    register: this.fb.nonNullable.control<LanguageRegister>(LanguageRegister.Neutral),
    arabicTranslation: this.fb.nonNullable.control<string>('', [Validators.maxLength(500)]),
    contextSentence: this.fb.nonNullable.control<string>('', [Validators.maxLength(1000)]),
    englishDefinition: this.fb.nonNullable.control<string>('', [Validators.maxLength(1000)]),
    contextTranslation: this.fb.nonNullable.control<string>('', [Validators.maxLength(1000)]),
    personalExampleSentence: this.fb.nonNullable.control<string>('', [Validators.maxLength(1000)]),
    pageNumber: this.fb.control<number | null>(null, [
      Validators.min(1),
      optionalIntegerValidator,
    ]),
    audioTimestampSeconds: this.fb.control<number | null>(null, [
      Validators.min(0),
      optionalIntegerValidator,
    ]),
  });

  private readonly formRevision = signal(0);
  private readonly wordCheck$ = new Subject<string>();
  private lastInitializedKey: string | null = null;
  private activeRowVersion: string | null = null;

  protected readonly submitted = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly optionalCardOpen = signal(false);
  protected readonly optionalContextOpen = signal(false);

  // حالة فحص التكرار الذكي
  protected readonly isCheckingDuplicate = signal(false);
  protected readonly duplicateResult = signal<DuplicateCheckResultDto | null>(null);

  // حالة تعارض 409 Conflict في وضع التعديل
  protected readonly hasConflict = signal(false);
  protected readonly isFetchingLatest = signal(false);
  protected readonly conflictFetchError = signal<string | null>(null);
  protected readonly latestServerCard = signal<VocabularyCardDto | null>(null);
  protected readonly pendingConflictAction = signal<ConflictConfirmationAction>(null);

  protected readonly isEditMode = computed(() => this.card() !== null);

  protected readonly sourceOptions = computed<readonly UiSelectOption<EntityId>[]>(() =>
    this.sources().map((s) => ({
      value: s.id,
      label: s.isDefaultVault ? `${s.title} (الخزنة العامة)` : s.title,
    })),
  );

  protected readonly wordError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.word;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى إدخال الكلمة أو التعبير.';
    if (c.hasError('maxlength')) return 'يجب ألا تتجاوز الكلمة 150 حرفاً.';
    return null;
  });

  protected readonly sourceError = computed<string | null>(() => {
    this.formRevision();
    if (this.isEditMode()) return null;
    const c = this.form.controls.learningSourceId;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى اختيار المصدر التعليمي.';
    return null;
  });

  protected readonly arabicTranslationError = computed<string | null>(() => {
    this.formRevision();
    if (this.isEditMode()) return null;
    const c = this.form.controls.arabicTranslation;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى إدخال المعنى بالعربية في هذا السياق.';
    return null;
  });

  protected readonly contextSentenceError = computed<string | null>(() => {
    this.formRevision();
    if (this.isEditMode()) return null;
    const c = this.form.controls.contextSentence;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى إدخال الجملة الأصلية من المصدر.';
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

    // فحص التكرار الذكي أثناء الكتابة باستخدام switchMap لإلغاء الطلبات الأقدم
    this.wordCheck$
      .pipe(
        debounceTime(350),
        distinctUntilChanged(),
        switchMap((rawWord) => {
          const trimmed = rawWord.trim();
          if (!this.open() || this.isEditMode() || trimmed.length < 2) {
            this.isCheckingDuplicate.set(false);
            this.duplicateResult.set(null);
            return of(null);
          }

          this.isCheckingDuplicate.set(true);
          return this.vocabularyService.checkDuplicate(trimmed).pipe(
            catchError(() => of(null)),
            finalize(() => this.isCheckingDuplicate.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (result && result.exists) {
          this.duplicateResult.set(result);
        } else {
          this.duplicateResult.set(null);
        }
      });

    this.form.controls.word.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        if (this.open() && !this.isEditMode()) {
          this.wordCheck$.next(value);
        }
      });

    effect(() => {
      const isOpen = this.open();
      const currentCard = this.card();
      const sourcesList = this.sources();
      const preselected = this.preselectedSourceId();

      untracked(() => {
        if (!isOpen) {
          this.lastInitializedKey = null;
          this.wordCheck$.next('');
          return;
        }

        const initKey = currentCard ? `edit:${currentCard.id}` : 'create';
        if (this.lastInitializedKey !== initKey) {
          this.lastInitializedKey = initKey;
          this.initializeForm(currentCard, sourcesList, preselected);
        } else if (
          !currentCard &&
          this.form.controls.learningSourceId.value === null &&
          sourcesList.length > 0
        ) {
          const defaultSourceId = this.resolveDefaultSourceId(sourcesList, preselected);
          this.form.controls.learningSourceId.setValue(defaultSourceId, { emitEvent: false });
          this.formRevision.update((n) => n + 1);
        }
      });
    });
  }

  protected entryTypeLabel(type: VocabularyEntryType): string {
    return ENTRY_TYPE_LABELS[type] ?? '';
  }

  protected cefrLabel(level: CefrLevel): string {
    return CEFR_LEVEL_LABELS[level] ?? '';
  }

  protected summarizeMeanings(card: VocabularyCardDto): string {
    return card.contexts
      .map((ctx) => ctx.arabicTranslation)
      .slice(0, 3)
      .join('، ');
  }

  protected onCardDetailsToggle(event: Event): void {
    this.optionalCardOpen.set((event.target as HTMLDetailsElement).open);
  }

  protected onContextDetailsToggle(event: Event): void {
    this.optionalContextOpen.set((event.target as HTMLDetailsElement).open);
  }

  protected onViewExisting(existing: VocabularyCardDto): void {
    this.viewExistingWord.emit(existing);
  }

  protected onAddContextToExisting(existing: VocabularyCardDto): void {
    this.addContextToExistingWord.emit(existing);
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
      this.expandOptionalSectionsIfInvalid();
      this.formRevision.update((n) => n + 1);
      return;
    }

    const editingCard = this.card();
    if (!editingCard) {
      if (this.duplicateResult()?.exists) {
        return;
      }
      this.submitCreate();
      return;
    }

    const rowVersion = this.activeRowVersion ?? editingCard.rowVersion;
    this.submitUpdate(editingCard.id, this.buildUpdatePayload(rowVersion));
  }

  protected fetchLatestServerCopy(): void {
    const editingCard = this.card();
    if (!editingCard || this.isFetchingLatest()) {
      return;
    }

    this.isFetchingLatest.set(true);
    this.conflictFetchError.set(null);

    this.vocabularyService
      .getById(editingCard.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isFetchingLatest.set(false)),
      )
      .subscribe({
        next: (freshCard) => {
          // حفظ نسخة الخادم منفصلة دون المساس بمسودة النموذج الحالية
          this.latestServerCard.set(freshCard);
        },
        error: (error: unknown) => {
          this.conflictFetchError.set(parseHttpError(error).message);
        },
      });
  }

  protected requestConflictAction(action: 'load-server' | 'overwrite'): void {
    if (!this.latestServerCard() || this.isSubmitting()) {
      return;
    }
    this.pendingConflictAction.set(action);
  }

  protected confirmConflictAction(): void {
    const action = this.pendingConflictAction();
    const serverCopy = this.latestServerCard();
    const editingCard = this.card();

    if (!action || !serverCopy || !editingCard) {
      this.pendingConflictAction.set(null);
      return;
    }

    if (action === 'load-server') {
      this.pendingConflictAction.set(null);
      this.applyCardToForm(serverCopy);
      this.clearConflictState();
      this.serverError.set(null);
      this.toastService.info('تم تحميل أحدث نسخة من الخادم.');
      this.serverVersionLoaded.emit(serverCopy);
      return;
    }

    // إعادة إرسال المسودة المحلية بـ rowVersion الأحدث بعد التأكيد الصريح فقط
    this.pendingConflictAction.set(null);
    this.submitted.set(true);
    this.serverError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.expandOptionalSectionsIfInvalid();
      this.formRevision.update((n) => n + 1);
      return;
    }

    this.activeRowVersion = serverCopy.rowVersion;
    this.submitUpdate(editingCard.id, this.buildUpdatePayload(serverCopy.rowVersion));
  }

  private submitCreate(): void {
    const raw = this.form.getRawValue();
    if (raw.learningSourceId === null) {
      return;
    }

    const payload: CreateVocabularyRequestDto = {
      word: raw.word.trim(),
      entryType: raw.entryType,
      cefrLevel: raw.cefrLevel,
      isFavorite: raw.isFavorite,
      phoneticIpa: this.normalizeOptional(raw.phoneticIpa),
      collocations: this.normalizeOptional(raw.collocations),
      synonyms: this.normalizeOptional(raw.synonyms),
      wordFamily: this.normalizeOptional(raw.wordFamily),
      usageNote: this.normalizeOptional(raw.usageNote),
      personalNotes: this.normalizeOptional(raw.personalNotes),
      initialContext: {
        learningSourceId: raw.learningSourceId,
        partOfSpeech: raw.partOfSpeech,
        register: raw.register,
        arabicTranslation: raw.arabicTranslation.trim(),
        contextSentence: raw.contextSentence.trim(),
        englishDefinition: this.normalizeOptional(raw.englishDefinition),
        contextTranslation: this.normalizeOptional(raw.contextTranslation),
        personalExampleSentence: this.normalizeOptional(raw.personalExampleSentence),
        pageNumber: raw.pageNumber,
        audioTimestampSeconds: raw.audioTimestampSeconds,
      },
    };

    this.isSubmitting.set(true);

    this.vocabularyService
      .create(payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        next: (created) => {
          this.toastService.success('تمت إضافة الكلمة وسياقها الأول إلى الخزنة.');
          this.saved.emit(created);
        },
        error: (error: unknown) => {
          this.serverError.set(parseHttpError(error).message);
        },
      });
  }

  private submitUpdate(id: EntityId, payload: UpdateVocabularyRequestDto): void {
    this.isSubmitting.set(true);

    this.vocabularyService
      .update(id, payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        next: (updated) => {
          this.clearConflictState();
          this.toastService.success('تم حفظ تعديلات بطاقة الكلمة بنجاح.');
          this.saved.emit(updated);
        },
        error: (error: unknown) => {
          const parsed = parseHttpError(error);

          if (parsed.isConcurrencyConflict) {
            this.hasConflict.set(true);
            this.latestServerCard.set(null);
            this.conflictFetchError.set(null);
            this.toastService.warning('تم تحديث هذه البيانات في نافذة أخرى.');
            this.fetchLatestServerCopy();
            return;
          }

          this.serverError.set(parsed.message);
        },
      });
  }

  private buildUpdatePayload(rowVersion: string): UpdateVocabularyRequestDto {
    const raw = this.form.getRawValue();
    return {
      word: raw.word.trim(),
      entryType: raw.entryType,
      cefrLevel: raw.cefrLevel,
      isFavorite: raw.isFavorite,
      rowVersion,
      phoneticIpa: this.normalizeOptional(raw.phoneticIpa),
      collocations: this.normalizeOptional(raw.collocations),
      synonyms: this.normalizeOptional(raw.synonyms),
      wordFamily: this.normalizeOptional(raw.wordFamily),
      usageNote: this.normalizeOptional(raw.usageNote),
      personalNotes: this.normalizeOptional(raw.personalNotes),
    };
  }

  private initializeForm(
    card: VocabularyCardDto | null,
    sourcesList: readonly SourceDto[],
    preselected: EntityId | null,
  ): void {
    this.submitted.set(false);
    this.serverError.set(null);
    this.duplicateResult.set(null);
    this.isCheckingDuplicate.set(false);
    this.clearConflictState();

    // تفعيل تحققات السياق الأول في وضع الإضافة فقط وتعطيلها في وضع التعديل
    if (card) {
      this.form.controls.learningSourceId.clearValidators();
      this.form.controls.arabicTranslation.setValidators([Validators.maxLength(500)]);
      this.form.controls.contextSentence.setValidators([Validators.maxLength(1000)]);
    } else {
      this.form.controls.learningSourceId.setValidators([Validators.required]);
      this.form.controls.arabicTranslation.setValidators([
        Validators.required,
        Validators.maxLength(500),
      ]);
      this.form.controls.contextSentence.setValidators([
        Validators.required,
        Validators.maxLength(1000),
      ]);
    }
    this.form.controls.learningSourceId.updateValueAndValidity({ emitEvent: false });
    this.form.controls.arabicTranslation.updateValueAndValidity({ emitEvent: false });
    this.form.controls.contextSentence.updateValueAndValidity({ emitEvent: false });

    if (card) {
      this.applyCardToForm(card);
      this.optionalContextOpen.set(false);
      this.optionalCardOpen.set(
        Boolean(
          card.phoneticIpa ||
            card.collocations ||
            card.synonyms ||
            card.wordFamily ||
            card.usageNote ||
            card.personalNotes,
        ),
      );
      return;
    }

    this.activeRowVersion = null;
    this.optionalCardOpen.set(false);
    this.optionalContextOpen.set(false);
    this.form.reset(
      {
        word: '',
        entryType: VocabularyEntryType.Word,
        cefrLevel: CefrLevel.B1,
        isFavorite: false,
        phoneticIpa: '',
        collocations: '',
        synonyms: '',
        wordFamily: '',
        usageNote: '',
        personalNotes: '',
        learningSourceId: this.resolveDefaultSourceId(sourcesList, preselected),
        partOfSpeech: PartOfSpeech.Noun,
        register: LanguageRegister.Neutral,
        arabicTranslation: '',
        contextSentence: '',
        englishDefinition: '',
        contextTranslation: '',
        personalExampleSentence: '',
        pageNumber: null,
        audioTimestampSeconds: null,
      },
      { emitEvent: false },
    );
    this.formRevision.update((n) => n + 1);
  }

  private applyCardToForm(card: VocabularyCardDto): void {
    this.activeRowVersion = card.rowVersion;
    this.form.patchValue(
      {
        word: card.word,
        entryType: card.entryType,
        cefrLevel: card.cefrLevel,
        isFavorite: card.isFavorite,
        phoneticIpa: card.phoneticIpa ?? '',
        collocations: card.collocations ?? '',
        synonyms: card.synonyms ?? '',
        wordFamily: card.wordFamily ?? '',
        usageNote: card.usageNote ?? '',
        personalNotes: card.personalNotes ?? '',
      },
      { emitEvent: false },
    );
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.formRevision.update((n) => n + 1);
  }

  private clearConflictState(): void {
    this.hasConflict.set(false);
    this.isFetchingLatest.set(false);
    this.conflictFetchError.set(null);
    this.latestServerCard.set(null);
    this.pendingConflictAction.set(null);
  }

  private expandOptionalSectionsIfInvalid(): void {
    if (
      this.form.controls.pageNumber.invalid ||
      this.form.controls.audioTimestampSeconds.invalid ||
      this.form.controls.englishDefinition.invalid ||
      this.form.controls.contextTranslation.invalid ||
      this.form.controls.personalExampleSentence.invalid
    ) {
      this.optionalContextOpen.set(true);
    }

    if (
      this.form.controls.phoneticIpa.invalid ||
      this.form.controls.collocations.invalid ||
      this.form.controls.synonyms.invalid ||
      this.form.controls.wordFamily.invalid ||
      this.form.controls.usageNote.invalid ||
      this.form.controls.personalNotes.invalid
    ) {
      this.optionalCardOpen.set(true);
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