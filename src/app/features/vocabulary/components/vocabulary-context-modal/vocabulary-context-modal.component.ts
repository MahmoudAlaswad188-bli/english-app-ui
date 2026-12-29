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
import {
  LanguageRegister,
  PART_OF_SPEECH_OPTIONS,
  PartOfSpeech,
  REGISTER_OPTIONS,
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
  CreateVocabularyContextRequestDto,
  UpdateVocabularyContextRequestDto,
  VocabularyCardDto,
  VocabularyContextDto,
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
  selector: 'app-vocabulary-context-modal',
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
      [title]="isEditMode() ? 'تعديل السياق والمعنى' : 'إضافة معنى وسياق جديد'"
      [description]="modalDescription()"
      size="lg"
      [dismissible]="!isSubmitting()"
      [closeOnBackdrop]="!isSubmitting() && !hasConflict()"
      (closed)="handleClose()"
    >
      <form [formGroup]="form" (ngSubmit)="onSubmit()" novalidate class="space-y-5">
        <!-- تنبيه تعارض 409 Conflict للسياق مع الحفاظ على المسودة المحلية -->
        @if (hasConflict()) {
          <div
            role="alert"
            class="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-800 dark:bg-amber-950/60"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="font-semibold text-amber-900 dark:text-amber-100">
                تم تحديث هذا السياق في نافذة أخرى
              </p>
              <app-badge tone="highlight">مسودتك محفوظة</app-badge>
            </div>

            @if (isFetchingLatest()) {
              <p class="text-xs font-medium text-amber-800 dark:text-amber-200">
                جارٍ جلب أحدث نسخة للسياق من الخادم...
              </p>
            } @else if (conflictFetchError()) {
              <div class="space-y-2.5 rounded-xl border border-rose-200 bg-white/90 p-3 dark:border-rose-900 dark:bg-stone-900">
                <p class="text-xs text-rose-700 dark:text-rose-200">
                  {{ conflictFetchError() }}
                </p>
                <app-secondary-button size="sm" (pressed)="fetchLatestServerContext()">
                  إعادة محاولة جلب أحدث نسخة
                </app-secondary-button>
              </div>
            } @else if (deletedOnServer()) {
              <p class="text-xs leading-relaxed text-rose-700 dark:text-rose-200">
                يبدو أن هذا السياق قد حُذف في نافذة أخرى. يمكنك نسخ مسودتك الحالية أو إغلاق النافذة وإضافته كسياق جديد.
              </p>
            } @else if (latestServerContext(); as serverCtx) {
              <div class="space-y-1.5 rounded-xl border border-amber-200 bg-white/90 p-3 text-xs text-stone-700 dark:border-amber-900/70 dark:bg-stone-900 dark:text-stone-200">
                <p class="font-semibold text-stone-900 dark:text-stone-100">
                  ملخص أحدث نسخة على الخادم:
                </p>
                <p>
                  المعنى:
                  <strong class="font-semibold text-stone-900 dark:text-stone-100">
                    {{ serverCtx.arabicTranslation }}
                  </strong>
                </p>
                <p class="en-text text-stone-700 dark:text-stone-200">
                  {{ serverCtx.contextSentence }}
                </p>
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

        @if (serverError()) {
          <div
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-relaxed text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
          >
            {{ serverError() }}
          </div>
        }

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
          placeholder="مثال: يحجز (فعل) أو كتاب (اسم)"
          [required]="true"
          [error]="arabicTranslationError()"
        />

        <app-textarea
          formControlName="contextSentence"
          label="الجملة الأصلية كما وردت في المصدر"
          dir="ltr"
          placeholder="We need to book a table before Friday."
          [required]="true"
          [error]="contextSentenceError()"
        />

        <!-- التدرج في إظهار الحقول الاختيارية -->
        <details
          [open]="optionalOpen()"
          (toggle)="onDetailsToggle($event)"
          class="rounded-2xl border border-stone-200 bg-stone-50/70 px-4 py-3.5 dark:border-stone-800 dark:bg-stone-950/60"
        >
          <summary class="cursor-pointer select-none text-sm font-semibold text-stone-800 dark:text-stone-200">
            تفاصيل إضافية للسياق (اختياري)
          </summary>

          <div class="mt-4 space-y-4">
            <app-input
              formControlName="englishDefinition"
              label="التعريف بالإنجليزية"
              dir="ltr"
              placeholder="To arrange to have a seat, room, etc. at a particular time"
            />

            <app-textarea
              formControlName="contextTranslation"
              label="ترجمة الجملة الأصلية للعربية"
              placeholder="نحتاج إلى حجز طاولة قبل يوم الجمعة."
            />

            <app-textarea
              formControlName="personalExampleSentence"
              label="جملة محاكاة من تأليفك"
              dir="ltr"
              placeholder="I booked my flight two weeks ago."
            />

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-input
                formControlName="pageNumber"
                label="رقم الصفحة"
                type="number"
                dir="ltr"
                inputMode="numeric"
                [min]="1"
                [step]="1"
                [error]="pageNumberError()"
              />

              <app-input
                formControlName="audioTimestampSeconds"
                label="التوقيت بالثواني في البودكاست"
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
          {{ isEditMode() ? 'حفظ تعديلات السياق' : 'إضافة السياق' }}
        </app-primary-button>
      </div>
    </app-modal>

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
export class VocabularyContextModalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly vocabularyService = inject(VocabularyService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly open = input<boolean>(false);
  readonly vocabularyCard = input<VocabularyCardDto | null>(null);
  readonly context = input<VocabularyContextDto | null>(null);
  readonly sources = input<readonly SourceDto[]>([]);

  readonly closed = output<void>();
  readonly saved = output<{ vocabularyId: EntityId; context: VocabularyContextDto }>();
  readonly serverCardLoaded = output<VocabularyCardDto>();

  protected readonly partOfSpeechOptions = PART_OF_SPEECH_OPTIONS;
  protected readonly registerOptions = REGISTER_OPTIONS;

  protected readonly form = this.fb.group({
    learningSourceId: this.fb.control<EntityId | null>(null, [Validators.required]),
    partOfSpeech: this.fb.nonNullable.control<PartOfSpeech>(PartOfSpeech.Noun, [
      Validators.required,
    ]),
    register: this.fb.nonNullable.control<LanguageRegister>(LanguageRegister.Neutral, [
      Validators.required,
    ]),
    arabicTranslation: this.fb.nonNullable.control<string>('', [
      Validators.required,
      Validators.maxLength(500),
    ]),
    contextSentence: this.fb.nonNullable.control<string>('', [
      Validators.required,
      Validators.maxLength(1000),
    ]),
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
  private lastInitializedKey: string | null = null;
  private activeRowVersion: string | null = null;

  protected readonly submitted = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly optionalOpen = signal(false);

  // حالة تعارض 409 Conflict للسياق
  protected readonly hasConflict = signal(false);
  protected readonly isFetchingLatest = signal(false);
  protected readonly conflictFetchError = signal<string | null>(null);
  protected readonly deletedOnServer = signal(false);
  protected readonly latestServerCard = signal<VocabularyCardDto | null>(null);
  protected readonly latestServerContext = signal<VocabularyContextDto | null>(null);
  protected readonly pendingConflictAction = signal<ConflictConfirmationAction>(null);

  protected readonly isEditMode = computed(() => this.context() !== null);

  protected readonly modalDescription = computed(() => {
    const word = this.vocabularyCard()?.word;
    if (!word) return '';
    return this.isEditMode()
      ? `تحديث سياق ومعنى تحت بطاقة «${word}».`
      : `إضافة معنى وسياق جديد تحت بطاقة «${word}».`;
  });

  protected readonly sourceOptions = computed<readonly UiSelectOption<EntityId>[]>(() =>
    this.sources().map((s) => ({
      value: s.id,
      label: s.isDefaultVault ? `${s.title} (الخزنة العامة)` : s.title,
    })),
  );

  protected readonly sourceError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.learningSourceId;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى اختيار المصدر التعليمي.';
    return null;
  });

  protected readonly arabicTranslationError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.arabicTranslation;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى إدخال المعنى بالعربية.';
    return null;
  });

  protected readonly contextSentenceError = computed<string | null>(() => {
    this.formRevision();
    const c = this.form.controls.contextSentence;
    if (!this.submitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى إدخال الجملة الأصلية.';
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
      ? 'إعادة إرسال تعديلاتك الحالية باستخدام أحدث إصدار من الخادم قد تكتب فوق تغييرات أحدث. هل تريد المتابعة؟'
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
      const card = this.vocabularyCard();
      const ctx = this.context();
      const sourcesList = this.sources();

      untracked(() => {
        if (!isOpen || !card) {
          this.lastInitializedKey = null;
          return;
        }

        const initKey = ctx ? `edit:${card.id}:${ctx.id}` : `create:${card.id}`;
        if (this.lastInitializedKey !== initKey) {
          this.lastInitializedKey = initKey;
          this.initializeForm(ctx, sourcesList);
        }
      });
    });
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
    const card = this.vocabularyCard();
    if (!card || this.hasConflict()) {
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

    const editingCtx = this.context();
    if (!editingCtx) {
      this.submitCreate(card.id);
      return;
    }

    const rowVersion = this.activeRowVersion ?? editingCtx.rowVersion;
    this.submitUpdate(card.id, editingCtx.id, rowVersion);
  }

  protected fetchLatestServerContext(): void {
    const card = this.vocabularyCard();
    const editingCtx = this.context();
    if (!card || !editingCtx || this.isFetchingLatest()) {
      return;
    }

    this.isFetchingLatest.set(true);
    this.conflictFetchError.set(null);
    this.deletedOnServer.set(false);

    this.vocabularyService
      .getById(card.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isFetchingLatest.set(false)),
      )
      .subscribe({
        next: (freshCard) => {
          this.latestServerCard.set(freshCard);
          const found = freshCard.contexts.find((c) => c.id === editingCtx.id) ?? null;
          if (!found) {
            this.deletedOnServer.set(true);
            this.latestServerContext.set(null);
            this.serverCardLoaded.emit(freshCard);
            return;
          }
          this.latestServerContext.set(found);
        },
        error: (error: unknown) => {
          this.conflictFetchError.set(parseHttpError(error).message);
        },
      });
  }

  protected requestConflictAction(action: 'load-server' | 'overwrite'): void {
    if (!this.latestServerContext() || this.isSubmitting()) {
      return;
    }
    this.pendingConflictAction.set(action);
  }

  protected confirmConflictAction(): void {
    const action = this.pendingConflictAction();
    const serverCtx = this.latestServerContext();
    const serverCard = this.latestServerCard();
    const card = this.vocabularyCard();
    const editingCtx = this.context();

    if (!action || !serverCtx || !card || !editingCtx) {
      this.pendingConflictAction.set(null);
      return;
    }

    if (action === 'load-server') {
      this.pendingConflictAction.set(null);
      this.applyContextToForm(serverCtx);
      this.clearConflictState();
      this.serverError.set(null);
      this.toastService.info('تم تحميل أحدث نسخة للسياق من الخادم.');
      if (serverCard) {
        this.serverCardLoaded.emit(serverCard);
      }
      return;
    }

    this.pendingConflictAction.set(null);
    this.submitted.set(true);
    this.serverError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.expandOptionalIfInvalid();
      this.formRevision.update((n) => n + 1);
      return;
    }

    this.activeRowVersion = serverCtx.rowVersion;
    this.submitUpdate(card.id, editingCtx.id, serverCtx.rowVersion);
  }

  private submitCreate(vocabularyId: EntityId): void {
    const raw = this.form.getRawValue();
    if (raw.learningSourceId === null) return;

    const payload: CreateVocabularyContextRequestDto = {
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
    };

    this.isSubmitting.set(true);
    this.vocabularyService
      .addContext(vocabularyId, payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        next: (created) => {
          this.toastService.success('تمت إضافة المعنى والسياق الجديد بنجاح.');
          this.saved.emit({ vocabularyId, context: created });
        },
        error: (error: unknown) => {
          this.serverError.set(parseHttpError(error).message);
        },
      });
  }

  private submitUpdate(vocabularyId: EntityId, contextId: EntityId, rowVersion: string): void {
    const raw = this.form.getRawValue();
    if (raw.learningSourceId === null) return;

    const payload: UpdateVocabularyContextRequestDto = {
      learningSourceId: raw.learningSourceId,
      partOfSpeech: raw.partOfSpeech,
      register: raw.register,
      arabicTranslation: raw.arabicTranslation.trim(),
      contextSentence: raw.contextSentence.trim(),
      rowVersion,
      englishDefinition: this.normalizeOptional(raw.englishDefinition),
      contextTranslation: this.normalizeOptional(raw.contextTranslation),
      personalExampleSentence: this.normalizeOptional(raw.personalExampleSentence),
      pageNumber: raw.pageNumber,
      audioTimestampSeconds: raw.audioTimestampSeconds,
    };

    this.isSubmitting.set(true);
    this.vocabularyService
      .updateContext(vocabularyId, contextId, payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        next: (updated) => {
          this.clearConflictState();
          this.toastService.success('تم حفظ تعديلات السياق بنجاح.');
          this.saved.emit({ vocabularyId, context: updated });
        },
        error: (error: unknown) => {
          const parsed = parseHttpError(error);

          if (parsed.isConcurrencyConflict) {
            this.hasConflict.set(true);
            this.latestServerContext.set(null);
            this.conflictFetchError.set(null);
            this.deletedOnServer.set(false);
            this.toastService.warning('تم تحديث هذا السياق في نافذة أخرى.');
            this.fetchLatestServerContext();
            return;
          }

          this.serverError.set(parsed.message);
        },
      });
  }

  private initializeForm(
    ctx: VocabularyContextDto | null,
    sourcesList: readonly SourceDto[],
  ): void {
    this.submitted.set(false);
    this.serverError.set(null);
    this.clearConflictState();

    if (ctx) {
      this.applyContextToForm(ctx);
      this.optionalOpen.set(
        Boolean(
          ctx.englishDefinition ||
            ctx.contextTranslation ||
            ctx.personalExampleSentence ||
            ctx.pageNumber !== null ||
            ctx.audioTimestampSeconds !== null,
        ),
      );
      return;
    }

    const defaultVault = sourcesList.find((s) => s.isDefaultVault);
    this.activeRowVersion = null;
    this.optionalOpen.set(false);
    this.form.reset(
      {
        learningSourceId: defaultVault?.id ?? sourcesList[0]?.id ?? null,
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

  private applyContextToForm(ctx: VocabularyContextDto): void {
    this.activeRowVersion = ctx.rowVersion;
    this.form.reset(
      {
        learningSourceId: ctx.learningSourceId,
        partOfSpeech: ctx.partOfSpeech,
        register: ctx.register,
        arabicTranslation: ctx.arabicTranslation,
        contextSentence: ctx.contextSentence,
        englishDefinition: ctx.englishDefinition ?? '',
        contextTranslation: ctx.contextTranslation ?? '',
        personalExampleSentence: ctx.personalExampleSentence ?? '',
        pageNumber: ctx.pageNumber,
        audioTimestampSeconds: ctx.audioTimestampSeconds,
      },
      { emitEvent: false },
    );
    this.formRevision.update((n) => n + 1);
  }

  private clearConflictState(): void {
    this.hasConflict.set(false);
    this.isFetchingLatest.set(false);
    this.conflictFetchError.set(null);
    this.deletedOnServer.set(false);
    this.latestServerCard.set(null);
    this.latestServerContext.set(null);
    this.pendingConflictAction.set(null);
  }

  private expandOptionalIfInvalid(): void {
    if (
      this.form.controls.pageNumber.invalid ||
      this.form.controls.audioTimestampSeconds.invalid ||
      this.form.controls.englishDefinition.invalid ||
      this.form.controls.contextTranslation.invalid ||
      this.form.controls.personalExampleSentence.invalid
    ) {
      this.optionalOpen.set(true);
    }
  }

  private normalizeOptional(value: string): string | null {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
}