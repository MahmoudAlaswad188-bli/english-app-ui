import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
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
import { PreferredAccent } from '../../../../core/models/enums';
import { PagedResult } from '../../../../core/models/pagination.model';
import { AuthService } from '../../../../core/services/auth.service';
import { SpeechService } from '../../../../core/services/speech.service';
import { ToastService } from '../../../../core/services/toast.service';
import {
  BadgeTone,
  UiBadgeComponent,
} from '../../../../shared/components/ui-badge/ui-badge.component';
import { UiCardComponent } from '../../../../shared/components/ui-card/ui-card.component';
import { UiConfirmationDialogComponent } from '../../../../shared/components/ui-confirmation-dialog/ui-confirmation-dialog.component';
import { UiEmptyStateComponent } from '../../../../shared/components/ui-empty-state/ui-empty-state.component';
import { UiIconButtonComponent } from '../../../../shared/components/ui-icon-button/ui-icon-button.component';
import { UiInputComponent } from '../../../../shared/components/ui-input/ui-input.component';
import { UiModalComponent } from '../../../../shared/components/ui-modal/ui-modal.component';
import { UiPrimaryButtonComponent } from '../../../../shared/components/ui-primary-button/ui-primary-button.component';
import { UiSecondaryButtonComponent } from '../../../../shared/components/ui-secondary-button/ui-secondary-button.component';
import {
  UiSelectComponent,
  UiSelectOption,
} from '../../../../shared/components/ui-select/ui-select.component';
import { UiSkeletonComponent } from '../../../../shared/components/ui-skeleton/ui-skeleton.component';
import { UiTextareaComponent } from '../../../../shared/components/ui-textarea/ui-textarea.component';
import { GrammarNoteDto } from '../../../grammar/models/grammar.models';
import { GrammarService } from '../../../grammar/services/grammar.service';
import { VocabularyCardDto } from '../../../vocabulary/models/vocabulary.models';
import { VocabularyService } from '../../../vocabulary/services/vocabulary.service';
import {
  MAX_AUDIO_FILE_BYTES,
  VoiceRecordingDto,
  VoiceRecordingFilterParams,
} from '../../models/recordings.models';
import { RecordingsService } from '../../services/recordings.service';

type RecordingLinkType = 'none' | 'vocabulary' | 'grammar';

const PAGE_SIZE = 12;

const ACCENT_OPTIONS: readonly UiSelectOption<PreferredAccent>[] = [
  { value: 'en-GB', label: 'البريطانية (en-GB)' },
  { value: 'en-US', label: 'الأمريكية (en-US)' },
];

const SELF_RATING_OPTIONS: readonly UiSelectOption<number>[] = [
  { value: 1, label: '1 — يحتاج تدريباً كثيراً' },
  { value: 2, label: '2 — مقبول مع تعثّر' },
  { value: 3, label: '3 — جيد ومفهوم' },
  { value: 4, label: '4 — واضح وطبيعي' },
  { value: 5, label: '5 — نطق متقن جداً' },
];

@Component({
  selector: 'app-recordings-page',
  imports: [
    ReactiveFormsModule,
    UiCardComponent,
    UiBadgeComponent,
    UiPrimaryButtonComponent,
    UiSecondaryButtonComponent,
    UiIconButtonComponent,
    UiInputComponent,
    UiTextareaComponent,
    UiSelectComponent,
    UiEmptyStateComponent,
    UiSkeletonComponent,
    UiModalComponent,
    UiConfirmationDialogComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-6">
      <!-- ترويسة الصفحة -->
      <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="space-y-1">
          <h1 class="text-2xl font-bold text-stone-900 dark:text-stone-100">
            مختبر النطق والـ Shadowing
          </h1>
          <p class="text-sm text-stone-600 dark:text-stone-300">
            استمع للنطق الصحيح، سجّل صوتك، وقارن نبرتك مع تقييم ذاتي وملاحظات لمخارج الحروف.
            @if (hasLoadedOnce() && totalCount() > 0) {
              <span class="ms-1 font-medium text-stone-800 tabular-nums dark:text-stone-200">
                ({{ totalCount() }} تسجيل)
              </span>
            }
          </p>
        </div>

        <app-primary-button (pressed)="toggleStudio()">
          <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
          </svg>
          <span>{{ studioOpen() ? 'إخفاء أستوديو التسجيل' : 'تسجيل صوتي جديد' }}</span>
        </app-primary-button>
      </header>

      <!-- ========================================================= -->
      <!-- أستوديو التسجيل الحي (MediaRecorder) + الرفع البديل -->
      <!-- ========================================================= -->
      @if (studioOpen()) {
        <app-card padding="lg">
          <form [formGroup]="uploadForm" (ngSubmit)="submitRecording()" novalidate class="space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="space-y-0.5">
                <h2 class="text-lg font-bold text-stone-900 dark:text-stone-100">
                  أستوديو التدريب والتسجيل
                </h2>
                <p class="text-xs text-stone-600 dark:text-stone-300">
                  سجّل مباشرة من الميكروفون أو ارفع ملفاً صوتياً (الحد الأقصى 5 ميغابايت).
                </p>
              </div>
              <app-badge tone="primary">{{ accentLabel(uploadForm.controls.targetAccent.value) }}</app-badge>
            </div>

            @if (uploadError()) {
              <div
                role="alert"
                class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
              >
                {{ uploadError() }}
              </div>
            }

            <!-- اختيار نوع الربط السياقي (حر / كلمة / قاعدة — حصرياً) -->
            <div class="space-y-2.5">
              <p class="text-sm font-medium text-stone-800 dark:text-stone-200">
                ربط التسجيل بسياق تعليمي (اختياري)
              </p>
              <div class="flex flex-wrap items-center gap-2" role="group" aria-label="ربط التسجيل">
                <button
                  type="button"
                  [attr.aria-pressed]="linkType() === 'none'"
                  [class]="chipClasses(linkType() === 'none')"
                  (click)="selectLinkType('none')"
                >
                  تسجيل حر
                </button>
                <button
                  type="button"
                  [attr.aria-pressed]="linkType() === 'vocabulary'"
                  [class]="chipClasses(linkType() === 'vocabulary')"
                  (click)="selectLinkType('vocabulary')"
                >
                  مرتبط بكلمة
                </button>
                <button
                  type="button"
                  [attr.aria-pressed]="linkType() === 'grammar'"
                  [class]="chipClasses(linkType() === 'grammar')"
                  (click)="selectLinkType('grammar')"
                >
                  مرتبط بقاعدة
                </button>
              </div>

              @if (linkType() === 'vocabulary') {
                <app-select
                  formControlName="vocabularyItemId"
                  label="اختر الكلمة المرتبطة"
                  [placeholder]="isLoadingVocabOptions() ? 'جارٍ تحميل الكلمات...' : 'اختر كلمة من خزنتك'"
                  [allowEmpty]="true"
                  [options]="vocabularyOptions()"
                />
              }

              @if (linkType() === 'grammar') {
                <app-select
                  formControlName="grammarNoteId"
                  label="اختر القاعدة المرتبطة"
                  [placeholder]="isLoadingGrammarOptions() ? 'جارٍ تحميل القواعد...' : 'اختر قاعدة من بوابتك'"
                  [allowEmpty]="true"
                  [options]="grammarOptions()"
                />
              }
            </div>

            <!-- النص المتدرَّب عليه + زر سماع النطق النموذجي -->
            <div class="space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs text-stone-500 dark:text-stone-400">
                  اكتب الكلمة أو الجملة الإنجليزية ثم استمع لها قبل التسجيل
                </span>
                @if (speechService.isSupported) {
                  <app-secondary-button
                    size="sm"
                    [disabled]="!uploadForm.controls.practicedText.value.trim()"
                    (pressed)="speakDraftText()"
                  >
                    استمع للنطق النموذجي
                  </app-secondary-button>
                }
              </div>

              <app-textarea
                formControlName="practicedText"
                label="النص الإنجليزي الذي تتدرّب على نطقه"
                dir="ltr"
                placeholder="He seemed reluctant to answer the question."
                [required]="true"
                [error]="practicedTextError()"
              />
            </div>

            <!-- اللكنة المستهدفة والتقييم الذاتي الأولي -->
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-select
                formControlName="targetAccent"
                label="اللكنة المستهدفة"
                [required]="true"
                [options]="accentOptions"
              />

              <app-select
                formControlName="selfRating"
                label="التقييم الذاتي (اختياري)"
                placeholder="بدون تقييم حالياً"
                [allowEmpty]="true"
                [options]="selfRatingOptions"
              />
            </div>

            <!-- لوحة التحكم بالتسجيل الصوتي المباشر أو اختيار ملف جاهز -->
            <div class="space-y-4 rounded-2xl border border-stone-200 bg-stone-50/80 p-4 dark:border-stone-800 dark:bg-stone-950/60">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-2.5">
                  @if (isMediaRecorderSupported) {
                    @if (!isRecording()) {
                      <app-primary-button
                        size="sm"
                        [disabled]="isUploading()"
                        (pressed)="startRecording()"
                      >
                        <svg class="size-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <circle cx="12" cy="12" r="5" />
                        </svg>
                        <span>{{ draftAudioBlob() ? 'إعادة التسجيل' : 'بدء التسجيل الصوتي' }}</span>
                      </app-primary-button>
                    } @else {
                      <button
                        type="button"
                        class="inline-flex min-h-10 items-center gap-2 rounded-xl bg-rose-700 px-3.5 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-rose-800 cursor-pointer"
                        (click)="stopRecording()"
                      >
                        <span class="size-2.5 animate-pulse rounded-full bg-white" aria-hidden="true"></span>
                        <span>إيقاف التسجيل ({{ formatDuration(recordingSeconds()) }})</span>
                      </button>
                    }
                  } @else {
                    <p class="text-xs text-amber-800 dark:text-amber-300">
                      التسجيل المباشر غير مدعوم في هذا المتصفح — يمكنك رفع ملف صوتي جاهز.
                    </p>
                  }

                  <!-- بديل رفع ملف صوتي من الجهاز -->
                  <label
                    class="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 transition-colors duration-150 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
                    [class.opacity-50]="isRecording() || isUploading()"
                    [class.pointer-events-none]="isRecording() || isUploading()"
                  >
                    <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                    </svg>
                    <span>أو اختر ملفاً صوتياً</span>
                    <input
                      type="file"
                      accept="audio/*"
                      class="sr-only"
                      [disabled]="isRecording() || isUploading()"
                      (change)="onFileSelected($event)"
                    />
                  </label>
                </div>

                @if (draftAudioBlob()) {
                  <button
                    type="button"
                    class="text-xs font-medium text-rose-700 hover:underline cursor-pointer dark:text-rose-300"
                    [disabled]="isUploading()"
                    (click)="clearDraftAudio()"
                  >
                    إزالة المقطع
                  </button>
                }
              </div>

              @if (recorderError()) {
                <p role="alert" class="text-xs font-medium text-rose-700 dark:text-rose-300">
                  {{ recorderError() }}
                </p>
              }

              @if (draftAudioUrl(); as previewUrl) {
                <div class="space-y-2 rounded-xl border border-teal-200 bg-white p-3 dark:border-teal-900 dark:bg-stone-900">
                  <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-300">
                    <span class="font-semibold text-teal-800 dark:text-teal-200">
                      معاينة المقطع الجاهز للحفظ
                    </span>
                    <span class="tabular-nums">
                      {{ draftFileName() }} · {{ formatDuration(draftDurationSeconds()) }} · {{ formatFileSize(draftAudioBlob()!.size) }}
                    </span>
                  </div>
                  <audio controls [src]="previewUrl" class="h-10 w-full"></audio>
                </div>
              }
            </div>

            <app-textarea
              formControlName="notes"
              label="ملاحظاتك حول النطق ومخارج الحروف (اختياري)"
              dir="auto"
              placeholder="مثال: أحتاج تخفيف النبرة على المقطع الثاني..."
              [error]="uploadNotesError()"
            />

            <div class="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <app-secondary-button [disabled]="isUploading() || isRecording()" (pressed)="resetStudio()">
                مسح النموذج
              </app-secondary-button>

              <app-primary-button
                [loading]="isUploading()"
                [disabled]="isRecording() || !draftAudioBlob()"
                (pressed)="submitRecording()"
              >
                حفظ التسجيل في المختبر
              </app-primary-button>
            </div>
          </form>
        </app-card>
      }

      <!-- شريط البحث والفلترة -->
      <app-card padding="sm">
        <form [formGroup]="filterForm" class="space-y-3" novalidate>
          <div class="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div class="md:col-span-6">
              <app-input
                formControlName="search"
                type="search"
                label="بحث في تسجيلاتك"
                dir="auto"
                placeholder="ابحث في النص المتدرَّب عليه أو ملاحظات النطق..."
              />
            </div>

            <div class="md:col-span-4">
              <app-select
                formControlName="targetAccent"
                label="اللكنة المستهدفة"
                placeholder="كل اللكنات"
                [allowEmpty]="true"
                [options]="accentOptions"
              />
            </div>

            <div class="flex items-end md:col-span-2">
              <app-secondary-button
                size="sm"
                [fullWidth]="true"
                [disabled]="!hasActiveFilters()"
                (pressed)="resetFilters()"
              >
                مسح الكل
              </app-secondary-button>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              [attr.aria-pressed]="unlinkedOnly()"
              [class]="chipClasses(unlinkedOnly())"
              (click)="toggleUnlinkedOnly()"
            >
              التسجيلات الحرة فقط (غير المرتبطة)
            </button>
          </div>
        </form>
      </app-card>

      <!-- قائمة التسجيلات الصوتية -->
      @if (isLoading() && !hasLoadedOnce()) {
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2" aria-busy="true" aria-label="جارٍ تحميل التسجيلات">
          <app-skeleton variant="card" />
          <app-skeleton variant="card" />
        </div>
      } @else if (loadError()) {
        <app-card padding="lg">
          <div role="alert" class="flex flex-col items-center gap-4 py-4 text-center">
            <p class="text-sm text-rose-700 dark:text-rose-200">{{ loadError() }}</p>
            <app-primary-button (pressed)="triggerSearch()">
              إعادة المحاولة
            </app-primary-button>
          </div>
        </app-card>
      } @else if (recordings().length === 0) {
        @if (hasActiveFilters()) {
          <app-empty-state
            title="لا توجد تسجيلات مطابقة للفلاتر الحالية"
            description="جرّب تغيير عبارة البحث أو إزالة الفلاتر لعرض جميع تسجيلاتك."
            actionLabel="مسح جميع الفلاتر"
            (actionClicked)="resetFilters()"
          />
        } @else {
          <app-empty-state
            title="مختبر النطق جاهز لأول تسجيل"
            description="سجّل نطقك لكلمة أو جملة من رواية، واستمع لها مجدداً لملاحظة تطوّر مخارج الحروف لديك."
            actionLabel="ابدأ أول تسجيل صوتي"
            (actionClicked)="openStudio()"
          />
        }
      } @else {
        <div
          class="grid grid-cols-1 gap-4 transition-opacity duration-150 md:grid-cols-2"
          [class.opacity-60]="isLoading()"
          [class.pointer-events-none]="isLoading()"
          [attr.aria-busy]="isLoading() ? 'true' : null"
        >
          @for (rec of recordings(); track rec.id) {
            <app-card padding="md" [interactive]="true">
              <article class="flex h-full flex-col justify-between gap-4">
                <div class="space-y-3">
                  <!-- الشارات العلوية -->
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <app-badge tone="primary">{{ accentLabel(rec.targetAccent) }}</app-badge>
                      <app-badge tone="neutral">{{ formatDuration(rec.durationSeconds) }}</app-badge>
                      @if (rec.selfRating !== null) {
                        <app-badge [tone]="ratingBadgeTone(rec.selfRating)">
                          تقييم {{ rec.selfRating }}/5
                        </app-badge>
                      }
                      @if (rec.vocabularyWord) {
                        <app-badge tone="primary">
                          كلمة: <bdi class="en-text ms-1">{{ rec.vocabularyWord }}</bdi>
                        </app-badge>
                      } @else if (rec.grammarRuleTitle) {
                        <app-badge tone="grammar">
                          قاعدة: <bdi dir="auto" class="ms-1">{{ rec.grammarRuleTitle }}</bdi>
                        </app-badge>
                      } @else {
                        <app-badge tone="neutral">تسجيل حر</app-badge>
                      }
                    </div>

                    @if (speechService.isSupported) {
                      <app-icon-button
                        ariaLabel="سماع النطق النموذجي للنص"
                        (pressed)="speakRecordingText(rec)"
                      >
                        <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" />
                        </svg>
                      </app-icon-button>
                    }
                  </div>

                  <!-- النص المتدرَّب عليه -->
                  <blockquote class="en-text rounded-xl border-s-2 border-teal-600 bg-stone-50 px-3.5 py-2.5 text-sm leading-relaxed text-stone-900 dark:border-teal-400 dark:bg-stone-950/60 dark:text-stone-100">
                    {{ rec.practicedText }}
                  </blockquote>

                  <!-- مشغّل البث الصوتي المحمي عبر Blob ObjectURL -->
                  @if (audioUrls()[rec.id.toString()]; as streamUrl) {
                    <audio
                      controls
                      preload="metadata"
                      [src]="streamUrl"
                      class="h-10 w-full"
                      [attr.aria-label]="'تشغيل التسجيل الصوتي رقم ' + rec.id"
                    ></audio>
                  } @else {
                    <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 dark:border-stone-800 dark:bg-stone-950/40">
                      <span class="text-xs text-stone-600 tabular-nums dark:text-stone-300">
                        {{ formatFileSize(rec.fileSizeInBytes) }} · {{ formatDateTime(rec.createdAtUtc) }}
                      </span>
                      <app-secondary-button
                        size="sm"
                        [disabled]="loadingAudioId() === rec.id"
                        (pressed)="loadAudioStream(rec)"
                      >
                        {{ loadingAudioId() === rec.id ? 'جارٍ التحميل...' : 'تشغيل التسجيل' }}
                      </app-secondary-button>
                    </div>
                  }

                  <!-- ملاحظات النطق -->
                  @if (rec.notes) {
                    <p class="text-xs leading-relaxed text-stone-600 dark:text-stone-300" dir="auto">
                      <span class="font-semibold text-stone-800 dark:text-stone-200">ملاحظة:</span>
                      {{ rec.notes }}
                    </p>
                  }
                </div>

                <!-- تذييل البطاقة وإجراءاتها -->
                <div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3 dark:border-stone-800">
                  <app-secondary-button size="sm" (pressed)="openFeedbackModal(rec)">
                    تعديل التقييم والملاحظات
                  </app-secondary-button>

                  <app-icon-button
                    ariaLabel="حذف التسجيل الصوتي"
                    tone="danger"
                    (pressed)="deleteTarget.set(rec)"
                  >
                    <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                    </svg>
                  </app-icon-button>
                </div>
              </article>
            </app-card>
          }
        </div>

        <!-- الترقيم الصفحي -->
        @if (totalPages() > 1) {
          <nav
            aria-label="التنقل بين صفحات التسجيلات"
            class="flex flex-col items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 sm:flex-row dark:border-stone-800 dark:bg-stone-900"
          >
            <p class="text-sm text-stone-600 tabular-nums dark:text-stone-300">
              صفحة {{ pageNumber() }} من {{ totalPages() }} · إجمالي {{ totalCount() }} تسجيل
            </p>

            <div class="flex items-center gap-2">
              <app-secondary-button
                size="sm"
                [disabled]="!hasPreviousPage()"
                (pressed)="goToPage(pageNumber() - 1)"
              >
                السابق
              </app-secondary-button>

              <app-secondary-button
                size="sm"
                [disabled]="!hasNextPage()"
                (pressed)="goToPage(pageNumber() + 1)"
              >
                التالي
              </app-secondary-button>
            </div>
          </nav>
        }
      }
    </section>

    <!-- نافذة تعديل التقييم الذاتي وملاحظات النطق (PATCH /api/recordings/{id}/feedback) -->
    <app-modal
      [open]="feedbackTarget() !== null"
      title="تحديث التقييم الذاتي والملاحظات"
      [description]="feedbackTarget()?.practicedText ?? ''"
      size="sm"
      [dismissible]="!isSavingFeedback()"
      [closeOnBackdrop]="!isSavingFeedback()"
      (closed)="closeFeedbackModal()"
    >
      <form [formGroup]="feedbackForm" (ngSubmit)="submitFeedback()" novalidate class="space-y-4">
        @if (feedbackError()) {
          <div
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
          >
            {{ feedbackError() }}
          </div>
        }

        <app-select
          formControlName="selfRating"
          label="التقييم الذاتي (1 إلى 5)"
          placeholder="بدون تقييم"
          [allowEmpty]="true"
          [options]="selfRatingOptions"
        />

        <app-textarea
          formControlName="notes"
          label="ملاحظاتك حول النطق"
          dir="auto"
          placeholder="دوّن ملاحظاتك حول مخارج الحروف أو النبرة..."
          [error]="feedbackNotesError()"
        />
      </form>

      <div modalFooter class="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <app-secondary-button [disabled]="isSavingFeedback()" (pressed)="closeFeedbackModal()">
          إلغاء
        </app-secondary-button>
        <app-primary-button [loading]="isSavingFeedback()" (pressed)="submitFeedback()">
          حفظ التقييم
        </app-primary-button>
      </div>
    </app-modal>

    <!-- تأكيد حذف التسجيل الصوتي -->
    <app-confirmation-dialog
      [open]="deleteTarget() !== null"
      title="حذف التسجيل الصوتي"
      message="سيتم حذف هذا التسجيل الصوتي نهائياً من حسابك ومن الخادم ولا يمكن التراجع عن ذلك."
      confirmLabel="حذف التسجيل نهائياً"
      cancelLabel="تراجع"
      confirmVariant="danger"
      [loading]="isDeleting()"
      (confirmed)="confirmDelete()"
      (cancelled)="deleteTarget.set(null)"
    />
  `,
})
export class RecordingsPageComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly recordingsService = inject(RecordingsService);
  private readonly vocabularyService = inject(VocabularyService);
  private readonly grammarService = inject(GrammarService);
  private readonly authService = inject(AuthService);
  protected readonly speechService = inject(SpeechService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly accentOptions = ACCENT_OPTIONS;
  protected readonly selfRatingOptions = SELF_RATING_OPTIONS;

  protected readonly isMediaRecorderSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  // حالة القائمة والترقيم الصفحي
  protected readonly recordings = signal<readonly VoiceRecordingDto[]>([]);
  protected readonly pageNumber = signal<number>(1);
  protected readonly totalCount = signal<number>(0);
  protected readonly totalPages = signal<number>(0);
  protected readonly hasPreviousPage = signal<boolean>(false);
  protected readonly hasNextPage = signal<boolean>(false);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly hasLoadedOnce = signal<boolean>(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly unlinkedOnly = signal<boolean>(false);

  // حالة البث الصوتي المحمي (Blob URLs)
  protected readonly audioUrls = signal<Record<string, string>>({});
  protected readonly loadingAudioId = signal<EntityId | null>(null);

  // حالة أستوديو التسجيل والرفع
  protected readonly studioOpen = signal<boolean>(false);
  protected readonly linkType = signal<RecordingLinkType>('none');
  protected readonly vocabularyCards = signal<readonly VocabularyCardDto[]>([]);
  protected readonly grammarNotes = signal<readonly GrammarNoteDto[]>([]);
  protected readonly isLoadingVocabOptions = signal<boolean>(false);
  protected readonly isLoadingGrammarOptions = signal<boolean>(false);
  private vocabOptionsLoaded = false;
  private grammarOptionsLoaded = false;

  protected readonly isRecording = signal<boolean>(false);
  protected readonly recordingSeconds = signal<number>(0);
  protected readonly recorderError = signal<string | null>(null);
  protected readonly draftAudioBlob = signal<Blob | null>(null);
  protected readonly draftFileName = signal<string>('');
  protected readonly draftDurationSeconds = signal<number>(0);
  protected readonly draftAudioUrl = signal<string | null>(null);
  protected readonly uploadSubmitted = signal<boolean>(false);
  protected readonly isUploading = signal<boolean>(false);
  protected readonly uploadError = signal<string | null>(null);

  // نافذة تحديث التقييم والملاحظات
  protected readonly feedbackTarget = signal<VoiceRecordingDto | null>(null);
  protected readonly isSavingFeedback = signal<boolean>(false);
  protected readonly feedbackError = signal<string | null>(null);
  protected readonly feedbackSubmitted = signal<boolean>(false);

  // تأكيد الحذف
  protected readonly deleteTarget = signal<VoiceRecordingDto | null>(null);
  protected readonly isDeleting = signal<boolean>(false);

  // عناصر MediaRecorder الداخلية
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private recordedChunks: Blob[] = [];
  private recordingTimerId: ReturnType<typeof setInterval> | null = null;

  protected readonly uploadForm = this.fb.group({
    practicedText: this.fb.nonNullable.control<string>('', [
      Validators.required,
      Validators.maxLength(1200),
    ]),
    targetAccent: this.fb.nonNullable.control<PreferredAccent>(
      this.authService.user()?.preferredAccent ?? 'en-GB',
      [Validators.required],
    ),
    vocabularyItemId: this.fb.control<EntityId | null>(null),
    grammarNoteId: this.fb.control<EntityId | null>(null),
    selfRating: this.fb.control<number | null>(null),
    notes: this.fb.nonNullable.control<string>('', [Validators.maxLength(500)]),
  });
  private readonly uploadFormRevision = signal<number>(0);

  protected readonly feedbackForm = this.fb.group({
    selfRating: this.fb.control<number | null>(null),
    notes: this.fb.nonNullable.control<string>('', [Validators.maxLength(500)]),
  });
  private readonly feedbackFormRevision = signal<number>(0);

  protected readonly filterForm = this.fb.group({
    search: this.fb.nonNullable.control<string>(''),
    targetAccent: this.fb.control<PreferredAccent | null>(null),
  });
  private readonly filterRevision = signal<number>(0);

  private readonly searchTrigger$ = new Subject<VoiceRecordingFilterParams>();
  private requestSeq = 0;

  protected readonly vocabularyOptions = computed<readonly UiSelectOption<EntityId>[]>(() =>
    this.vocabularyCards().map((c) => ({
      value: c.id,
      label: c.contexts[0]?.arabicTranslation
        ? `${c.word} — ${c.contexts[0].arabicTranslation}`
        : c.word,
    })),
  );

  protected readonly grammarOptions = computed<readonly UiSelectOption<EntityId>[]>(() =>
    this.grammarNotes().map((n) => ({
      value: n.id,
      label: `${n.ruleTitle} (${n.grammarCategory})`,
    })),
  );

  protected readonly practicedTextError = computed<string | null>(() => {
    this.uploadFormRevision();
    const c = this.uploadForm.controls.practicedText;
    if (!this.uploadSubmitted() && !c.touched) return null;
    if (c.hasError('required')) return 'يرجى كتابة النص الإنجليزي المتدرَّب عليه.';
    if (c.hasError('maxlength')) return 'يجب ألا يتجاوز النص 1200 حرف.';
    return null;
  });

  protected readonly uploadNotesError = computed<string | null>(() => {
    this.uploadFormRevision();
    const c = this.uploadForm.controls.notes;
    if (!this.uploadSubmitted() && !c.touched) return null;
    if (c.hasError('maxlength')) return 'يجب ألا تتجاوز الملاحظات 500 حرف.';
    return null;
  });

  protected readonly feedbackNotesError = computed<string | null>(() => {
    this.feedbackFormRevision();
    const c = this.feedbackForm.controls.notes;
    if (!this.feedbackSubmitted() && !c.touched) return null;
    if (c.hasError('maxlength')) return 'يجب ألا تتجاوز الملاحظات 500 حرف.';
    return null;
  });

  protected readonly hasActiveFilters = computed(() => {
    this.filterRevision();
    const raw = this.filterForm.getRawValue();
    return Boolean(raw.search.trim() || raw.targetAccent !== null || this.unlinkedOnly());
  });

  constructor() {
    this.searchTrigger$
      .pipe(
        switchMap((params) => {
          const seq = ++this.requestSeq;
          this.isLoading.set(true);
          this.loadError.set(null);

          return this.recordingsService.getAll(params).pipe(
            catchError((error: unknown) => {
              if (seq === this.requestSeq) {
                this.loadError.set(parseHttpError(error).message);
              }
              return of(null);
            }),
            finalize(() => {
              if (seq === this.requestSeq) {
                this.isLoading.set(false);
              }
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (result !== null) {
          this.applyPagedResult(result);
        }
      });

    this.uploadForm.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.uploadFormRevision.update((n) => n + 1);
    });

    this.feedbackForm.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.feedbackFormRevision.update((n) => n + 1);
    });

    this.filterForm.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.filterRevision.update((n) => n + 1);
    });

    // تعبئة تلقائية للنص المتدرَّب عليه عند اختيار كلمة أو قاعدة (إذا كان حقل النص فارغاً)
    this.uploadForm.controls.vocabularyItemId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((wordId) => {
        if (wordId === null || this.uploadForm.controls.practicedText.value.trim()) return;
        const found = this.vocabularyCards().find((c) => c.id === wordId);
        const suggested = found?.contexts[0]?.contextSentence || found?.word;
        if (suggested) {
          this.uploadForm.controls.practicedText.setValue(suggested);
        }
      });

    this.uploadForm.controls.grammarNoteId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((noteId) => {
        if (noteId === null || this.uploadForm.controls.practicedText.value.trim()) return;
        const found = this.grammarNotes().find((n) => n.id === noteId);
        if (found?.contextSentence) {
          this.uploadForm.controls.practicedText.setValue(found.contextSentence);
        }
      });

    this.filterForm.controls.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.pageNumber.set(1);
        this.triggerSearch();
      });

    this.filterForm.controls.targetAccent.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.pageNumber.set(1);
        this.triggerSearch();
      });

    // تحرير الموارد الصوتية وروابط ObjectURL عند تدمير المكوّن لمنع تسرب الذاكرة
    this.destroyRef.onDestroy(() => {
      this.stopActiveRecorderTracks();
      this.revokeObjectUrl(this.draftAudioUrl());
      for (const url of Object.values(this.audioUrls())) {
        this.revokeObjectUrl(url);
      }
    });
  }

  ngOnInit(): void {
    this.triggerSearch();
  }

  protected toggleStudio(): void {
    this.studioOpen.update((open) => !open);
  }

  protected openStudio(): void {
    this.studioOpen.set(true);
  }

  protected selectLinkType(type: RecordingLinkType): void {
    this.linkType.set(type);
    if (type !== 'vocabulary') {
      this.uploadForm.controls.vocabularyItemId.setValue(null, { emitEvent: false });
    }
    if (type !== 'grammar') {
      this.uploadForm.controls.grammarNoteId.setValue(null, { emitEvent: false });
    }

    if (type === 'vocabulary' && !this.vocabOptionsLoaded && !this.isLoadingVocabOptions()) {
      this.loadVocabularyOptions();
    } else if (type === 'grammar' && !this.grammarOptionsLoaded && !this.isLoadingGrammarOptions()) {
      this.loadGrammarOptions();
    }
  }

  protected speakDraftText(): void {
    const text = this.uploadForm.controls.practicedText.value.trim();
    if (!text) return;
    const spoken = this.speechService.speak(text, this.uploadForm.controls.targetAccent.value);
    if (!spoken) {
      this.toastService.info('النطق الصوتي غير متاح في هذا المتصفح حالياً.');
    }
  }

  protected speakRecordingText(rec: VoiceRecordingDto): void {
    const accent: PreferredAccent = rec.targetAccent === 'en-US' ? 'en-US' : 'en-GB';
    const spoken = this.speechService.speak(rec.practicedText, accent);
    if (!spoken) {
      this.toastService.info('النطق الصوتي غير متاح في هذا المتصفح حالياً.');
    }
  }

  protected async startRecording(): Promise<void> {
    if (!this.isMediaRecorderSupported || this.isRecording()) return;

    this.recorderError.set(null);
    this.uploadError.set(null);
    this.clearDraftAudio();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mediaStream = stream;
      this.recordedChunks = [];

      const { mimeType, extension } = this.pickBestAudioMime();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      this.mediaRecorder = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          this.recordedChunks.push(event.data);
        }
      };

      recorder.onstop = () => {
        const elapsed = this.recordingSeconds();
        const finalType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(this.recordedChunks, { type: finalType });
        this.stopActiveRecorderTracks();
        this.isRecording.set(false);

        if (blob.size <= 0) {
          this.recorderError.set('لم يتم التقاط صوت واضح. يرجى المحاولة مجدداً.');
          return;
        }
        if (blob.size > MAX_AUDIO_FILE_BYTES) {
          this.recorderError.set('تجاوز حجم التسجيل الحد المسموح (5 ميغابايت). يرجى تسجيل مقطع أقصر.');
          return;
        }

        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        this.setDraftAudio(blob, `recording-${timestamp}.${extension}`, elapsed);
      };

      this.recordingSeconds.set(0);
      this.isRecording.set(true);
      recorder.start();

      this.recordingTimerId = setInterval(() => {
        this.recordingSeconds.update((s) => s + 1);
      }, 1000);
    } catch {
      this.stopActiveRecorderTracks();
      this.isRecording.set(false);
      this.recorderError.set(
        'تعذّر الوصول إلى الميكروفون. يرجى منح الإذن من المتصفح أو اختيار ملف صوتي جاهز.',
      );
    }
  }

  protected stopRecording(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    } else {
      this.stopActiveRecorderTracks();
      this.isRecording.set(false);
    }
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.recorderError.set(null);
    this.uploadError.set(null);

    if (file.size <= 0) {
      this.recorderError.set('الملف المختار فارغ.');
      return;
    }
    if (file.size > MAX_AUDIO_FILE_BYTES) {
      this.recorderError.set('تجاوز حجم الملف الحد الأقصى المسموح به (5 ميغابايت).');
      return;
    }

    this.setDraftAudio(file, file.name, 0);
    this.detectBlobDuration(this.draftAudioUrl());
  }

  protected clearDraftAudio(): void {
    this.revokeObjectUrl(this.draftAudioUrl());
    this.draftAudioUrl.set(null);
    this.draftAudioBlob.set(null);
    this.draftFileName.set('');
    this.draftDurationSeconds.set(0);
  }

  protected resetStudio(): void {
    if (this.isRecording()) {
      this.stopRecording();
    }
    this.clearDraftAudio();
    this.uploadSubmitted.set(false);
    this.uploadError.set(null);
    this.recorderError.set(null);
    this.linkType.set('none');
    this.uploadForm.reset(
      {
        practicedText: '',
        targetAccent: this.authService.user()?.preferredAccent ?? 'en-GB',
        vocabularyItemId: null,
        grammarNoteId: null,
        selfRating: null,
        notes: '',
      },
      { emitEvent: false },
    );
    this.uploadFormRevision.update((n) => n + 1);
  }

  protected submitRecording(): void {
    this.uploadSubmitted.set(true);
    this.uploadError.set(null);

    const blob = this.draftAudioBlob();
    if (!blob) {
      this.uploadError.set('يرجى تسجيل مقطع صوتي أو اختيار ملف قبل الحفظ.');
      return;
    }

    if (this.uploadForm.invalid || this.isUploading() || this.isRecording()) {
      this.uploadForm.markAllAsTouched();
      this.uploadFormRevision.update((n) => n + 1);
      return;
    }

    const raw = this.uploadForm.getRawValue();
    this.isUploading.set(true);

    this.recordingsService
      .upload({
        file: blob,
        fileName: this.draftFileName() || 'recording.webm',
        practicedText: raw.practicedText.trim(),
        targetAccent: raw.targetAccent,
        durationSeconds: this.draftDurationSeconds(),
        vocabularyItemId: this.linkType() === 'vocabulary' ? raw.vocabularyItemId : null,
        grammarNoteId: this.linkType() === 'grammar' ? raw.grammarNoteId : null,
        selfRating: raw.selfRating,
        notes: raw.notes.trim() || null,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isUploading.set(false)),
      )
      .subscribe({
        next: () => {
          this.toastService.success('تم حفظ التسجيل الصوتي في مختبر النطق بنجاح.');
          this.resetStudio();
          this.studioOpen.set(false);
          this.pageNumber.set(1);
          this.triggerSearch();
        },
        error: (error: unknown) => {
          this.uploadError.set(parseHttpError(error).message);
        },
      });
  }

  protected loadAudioStream(rec: VoiceRecordingDto): void {
    const key = rec.id.toString();
    if (this.audioUrls()[key] || this.loadingAudioId() === rec.id) {
      return;
    }

    this.loadingAudioId.set(rec.id);

    this.recordingsService
      .getAudioBlob(rec.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          if (this.loadingAudioId() === rec.id) {
            this.loadingAudioId.set(null);
          }
        }),
      )
      .subscribe({
        next: (blob) => {
          const objectUrl = this.createObjectUrl(blob);
          if (!objectUrl) {
            this.toastService.error('تعذّر تجهيز مشغّل الصوت في هذا المتصفح.');
            return;
          }
          this.audioUrls.update((map) => ({ ...map, [key]: objectUrl }));
        },
        error: (error: unknown) => {
          this.toastService.error(parseHttpError(error).message);
        },
      });
  }

  protected openFeedbackModal(rec: VoiceRecordingDto): void {
    this.feedbackTarget.set(rec);
    this.feedbackError.set(null);
    this.feedbackSubmitted.set(false);
    this.feedbackForm.reset(
      {
        selfRating: rec.selfRating,
        notes: rec.notes ?? '',
      },
      { emitEvent: false },
    );
    this.feedbackFormRevision.update((n) => n + 1);
  }

  protected closeFeedbackModal(): void {
    if (this.isSavingFeedback()) return;
    this.feedbackTarget.set(null);
    this.feedbackError.set(null);
  }

  protected submitFeedback(): void {
    const target = this.feedbackTarget();
    if (!target || this.isSavingFeedback()) return;

    this.feedbackSubmitted.set(true);
    this.feedbackError.set(null);

    if (this.feedbackForm.invalid) {
      this.feedbackForm.markAllAsTouched();
      this.feedbackFormRevision.update((n) => n + 1);
      return;
    }

    const raw = this.feedbackForm.getRawValue();
    this.isSavingFeedback.set(true);

    this.recordingsService
      .updateFeedback(target.id, {
        selfRating: raw.selfRating,
        notes: raw.notes.trim() || null,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSavingFeedback.set(false)),
      )
      .subscribe({
        next: (updated) => {
          this.recordings.update((list) =>
            list.map((item) => (item.id === updated.id ? updated : item)),
          );
          this.feedbackTarget.set(null);
          this.toastService.success('تم تحديث التقييم الذاتي والملاحظات بنجاح.');
        },
        error: (error: unknown) => {
          this.feedbackError.set(parseHttpError(error).message);
        },
      });
  }

  protected confirmDelete(): void {
    const target = this.deleteTarget();
    if (!target || this.isDeleting()) return;

    this.isDeleting.set(true);

    this.recordingsService
      .delete(target.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isDeleting.set(false)),
      )
      .subscribe({
        next: () => {
          this.deleteTarget.set(null);
          this.revokeAndRemoveAudioUrl(target.id);
          this.toastService.success('تم حذف التسجيل الصوتي نهائياً.');
          if (this.recordings().length === 1 && this.pageNumber() > 1) {
            this.pageNumber.update((p) => p - 1);
          }
          this.triggerSearch();
        },
        error: (error: unknown) => {
          this.toastService.error(parseHttpError(error).message);
        },
      });
  }

  protected triggerSearch(): void {
    const raw = this.filterForm.getRawValue();
    this.searchTrigger$.next({
      search: raw.search.trim(),
      targetAccent: raw.targetAccent,
      unlinkedOnly: this.unlinkedOnly() ? true : null,
      pageNumber: this.pageNumber(),
      pageSize: PAGE_SIZE,
    });
  }

  protected goToPage(nextPage: number): void {
    if (nextPage < 1 || (this.totalPages() > 0 && nextPage > this.totalPages())) {
      return;
    }
    this.pageNumber.set(nextPage);
    this.triggerSearch();
  }

  protected toggleUnlinkedOnly(): void {
    this.unlinkedOnly.update((v) => !v);
    this.pageNumber.set(1);
    this.triggerSearch();
  }

  protected resetFilters(): void {
    this.filterForm.reset({ search: '', targetAccent: null }, { emitEvent: false });
    this.unlinkedOnly.set(false);
    this.filterRevision.update((n) => n + 1);
    this.pageNumber.set(1);
    this.triggerSearch();
  }

  protected chipClasses(active: boolean): string {
    const base =
      'inline-flex min-h-10 items-center rounded-xl border px-3 text-xs font-medium ' +
      'transition-colors duration-150 cursor-pointer';

    return active
      ? `${base} border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-400 dark:bg-teal-950 dark:text-teal-200`
      : `${base} border-stone-200 bg-white text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800`;
  }

  protected accentLabel(accent: string): string {
    if (accent === 'en-GB') return 'بريطانية (en-GB)';
    if (accent === 'en-US') return 'أمريكية (en-US)';
    return accent;
  }

  protected ratingBadgeTone(rating: number): BadgeTone {
    if (rating >= 4) return 'success';
    if (rating === 3) return 'highlight';
    return 'danger';
  }

  protected formatDuration(totalSeconds: number): string {
    const safe = Math.max(0, Math.floor(totalSeconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  protected formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  protected formatDateTime(iso: string): string {
    try {
      return new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  private applyPagedResult(result: PagedResult<VoiceRecordingDto>): void {
    this.hasLoadedOnce.set(true);
    this.recordings.set(result.items);
    this.pageNumber.set(result.pageNumber);
    this.totalCount.set(result.totalCount);
    this.totalPages.set(result.totalPages);
    this.hasPreviousPage.set(result.hasPreviousPage);
    this.hasNextPage.set(result.hasNextPage);
  }

  private loadVocabularyOptions(): void {
    this.isLoadingVocabOptions.set(true);
    this.vocabularyService
      .search({ pageNumber: 1, pageSize: 100 })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoadingVocabOptions.set(false)),
      )
      .subscribe({
        next: (res) => {
          this.vocabularyCards.set(res.items);
          this.vocabOptionsLoaded = true;
        },
        error: () => {
          this.toastService.error('تعذّر تحميل قائمة المفردات للربط.');
        },
      });
  }

  private loadGrammarOptions(): void {
    this.isLoadingGrammarOptions.set(true);
    this.grammarService
      .search({ pageNumber: 1, pageSize: 100 })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoadingGrammarOptions.set(false)),
      )
      .subscribe({
        next: (res) => {
          this.grammarNotes.set(res.items);
          this.grammarOptionsLoaded = true;
        },
        error: () => {
          this.toastService.error('تعذّر تحميل قائمة القواعد للربط.');
        },
      });
  }

  private setDraftAudio(blob: Blob, fileName: string, durationSeconds: number): void {
    this.revokeObjectUrl(this.draftAudioUrl());
    this.draftAudioBlob.set(blob);
    this.draftFileName.set(fileName);
    this.draftDurationSeconds.set(durationSeconds);
    this.draftAudioUrl.set(this.createObjectUrl(blob));
  }

  private detectBlobDuration(url: string | null): void {
    if (!url || typeof Audio === 'undefined') return;
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        this.draftDurationSeconds.set(Math.round(probe.duration));
      }
    };
    probe.src = url;
  }

  private pickBestAudioMime(): { mimeType: string; extension: string } {
    const candidates: readonly { mimeType: string; extension: string }[] = [
      { mimeType: 'audio/webm;codecs=opus', extension: 'webm' },
      { mimeType: 'audio/webm', extension: 'webm' },
      { mimeType: 'audio/ogg;codecs=opus', extension: 'ogg' },
      { mimeType: 'audio/mp4', extension: 'm4a' },
    ];

    if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
      for (const candidate of candidates) {
        if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
          return candidate;
        }
      }
    }

    return { mimeType: '', extension: 'webm' };
  }

  private stopActiveRecorderTracks(): void {
    if (this.recordingTimerId !== null) {
      clearInterval(this.recordingTimerId);
      this.recordingTimerId = null;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
    this.mediaRecorder = null;
  }

  private createObjectUrl(blob: Blob): string | null {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return null;
    }
    return URL.createObjectURL(blob);
  }

  private revokeObjectUrl(url: string | null | undefined): void {
    if (url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }

  private revokeAndRemoveAudioUrl(id: EntityId): void {
    const key = id.toString();
    const existing = this.audioUrls()[key];
    if (!existing) return;

    this.revokeObjectUrl(existing);
    this.audioUrls.update((map) => {
      const next = { ...map };
      delete next[key];
      return next;
    });
  }
}