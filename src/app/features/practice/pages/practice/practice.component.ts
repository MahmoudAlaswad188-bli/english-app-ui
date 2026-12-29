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
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, catchError, finalize, of, switchMap } from 'rxjs';
import { parseHttpError } from '../../../../core/models/api-error.model';
import { EntityId } from '../../../../core/models/auth.models';
import {
  CEFR_LEVEL_LABELS,
  CefrLevel,
  ENTRY_TYPE_LABELS,
  LanguageRegister,
  PART_OF_SPEECH_LABELS,
  PartOfSpeech,
  REGISTER_LABELS,
  ReviewQuality,
  VOCABULARY_REVIEW_UI_OPTIONS,
  VocabularyEntryType,
  VocabularyReviewUiOption,
} from '../../../../core/models/enums';
import { AuthService } from '../../../../core/services/auth.service';
import { SpeechService } from '../../../../core/services/speech.service';
import { ToastService } from '../../../../core/services/toast.service';
import {
  BadgeTone,
  UiBadgeComponent,
} from '../../../../shared/components/ui-badge/ui-badge.component';
import { UiCardComponent } from '../../../../shared/components/ui-card/ui-card.component';
import { UiEmptyStateComponent } from '../../../../shared/components/ui-empty-state/ui-empty-state.component';
import { UiIconButtonComponent } from '../../../../shared/components/ui-icon-button/ui-icon-button.component';
import { UiModalComponent } from '../../../../shared/components/ui-modal/ui-modal.component';
import { UiPrimaryButtonComponent } from '../../../../shared/components/ui-primary-button/ui-primary-button.component';
import { UiProgressBarComponent } from '../../../../shared/components/ui-progress-bar/ui-progress-bar.component';
import { UiSecondaryButtonComponent } from '../../../../shared/components/ui-secondary-button/ui-secondary-button.component';
import {
  UiSelectComponent,
  UiSelectOption,
} from '../../../../shared/components/ui-select/ui-select.component';
import { UiSkeletonComponent } from '../../../../shared/components/ui-skeleton/ui-skeleton.component';
import { GrammarNoteDto } from '../../../grammar/models/grammar.models';
import { GrammarHighlightPipe } from '../../../grammar/pipes/grammar-highlight.pipe';
import { SourceDto } from '../../../sources/models/sources.models';
import { SourcesService } from '../../../sources/services/sources.service';
import { VocabularyCardDto } from '../../../vocabulary/models/vocabulary.models';
import {
  DailyProgressSnapshotDto,
  ReviewQueueDto,
  ReviewQueueFilterParams,
  VocabularyReviewHistoryItemDto,
} from '../../models/practice.models';
import { PracticeService } from '../../services/practice.service';

type ReviewSessionItem =
  | { readonly kind: 'vocabulary'; readonly card: VocabularyCardDto }
  | { readonly kind: 'grammar'; readonly note: GrammarNoteDto };

const QUALITY_HISTORY_LABELS: Record<ReviewQuality, string> = {
  [ReviewQuality.CompleteBlackout]: 'نسيتها تماماً (0)',
  [ReviewQuality.IncorrectButFamiliar]: 'غير صحيحة مع ألفة (1)',
  [ReviewQuality.IncorrectEasyRecall]: 'غير صحيحة (2)',
  [ReviewQuality.CorrectWithDifficulty]: 'صعب (3)',
  [ReviewQuality.CorrectWithHesitation]: 'جيد (4)',
  [ReviewQuality.PerfectRecall]: 'سهل (5)',
};

@Component({
  selector: 'app-practice-page',
  imports: [
    ReactiveFormsModule,
    GrammarHighlightPipe,
    UiCardComponent,
    UiBadgeComponent,
    UiProgressBarComponent,
    UiPrimaryButtonComponent,
    UiSecondaryButtonComponent,
    UiIconButtonComponent,
    UiSelectComponent,
    UiEmptyStateComponent,
    UiSkeletonComponent,
    UiModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto max-w-3xl space-y-6">
      <!-- الترويسة وشريط الاستمرارية والهدف اليومي -->
      <header class="space-y-4">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="space-y-1">
            <h1 class="text-2xl font-bold text-stone-900 dark:text-stone-100">
              المراجعة اليومية
            </h1>
            <p class="text-sm text-stone-600 dark:text-stone-300">
              جلسة تركيز هادئة تعتمد على التكرار المتباعد لترسيخ مفرداتك وقواعدك في الذاكرة طويلة المدى.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <!-- شارة سلسلة الاستمرارية باللون العنبري المخصص لها -->
            <app-badge tone="highlight">
              <svg class="size-4 text-amber-600 dark:text-amber-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15.362 5.214A8.252 8.252 0 0112 21 8.25 8.25 0 016.038 7.048 8.287 8.287 0 009 9.6a8.983 8.983 0 013.361-6.867 8.21 8.21 0 003 2.48z" />
              </svg>
              <span>سلسلة {{ currentStreakDays() }} يوم</span>
            </app-badge>

            @if (progressSnapshot()?.isGoalMet) {
              <app-badge tone="success">أكملت هدفك اليومي</app-badge>
            }
          </div>
        </div>

        <!-- شريط التقدم نحو الهدف اليومي (يُحدّث لحظياً بعد كل مراجعة) -->
        @if (progressSnapshot(); as progress) {
          <app-card padding="sm">
            <div class="space-y-2">
              <app-progress-bar
                label="تقدّمك نحو الهدف اليومي"
                [value]="progress.todayReviewedWordsCount + progress.todayReviewedGrammarCount"
                [max]="progress.dailyTargetSnapshot"
                [valueText]="dailyGoalValueText()"
                [tone]="progress.isGoalMet ? 'success' : 'primary'"
              />
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-300">
                <span class="tabular-nums">
                  مفردات اليوم: {{ progress.todayReviewedWordsCount }} · قواعد اليوم: {{ progress.todayReviewedGrammarCount }}
                </span>
                <bdi class="en-text text-stone-500 dark:text-stone-400">
                  {{ progress.localActivityDate }}
                </bdi>
              </div>
            </div>
          </app-card>
        }
      </header>

      <!-- شريط تخصيص جلسة المراجعة -->
      <app-card padding="sm">
        <form [formGroup]="filterForm" class="space-y-3" novalidate>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div class="sm:col-span-6">
              <app-select
                formControlName="learningSourceId"
                label="نطاق المراجعة حسب المصدر"
                placeholder="جميع المصادر"
                [allowEmpty]="true"
                [options]="sourceFilterOptions()"
              />
            </div>

            <div class="flex flex-wrap items-end gap-2 sm:col-span-6">
              <button
                type="button"
                [attr.aria-pressed]="includeVocabulary()"
                [class]="scopeChipClasses(includeVocabulary(), 'primary')"
                (click)="toggleIncludeVocabulary()"
              >
                المفردات
                @if (hasLoadedOnce()) {
                  <span class="ms-1.5 tabular-nums opacity-80">({{ remainingDueVocabCount() }})</span>
                }
              </button>

              <button
                type="button"
                [attr.aria-pressed]="includeGrammar()"
                [class]="scopeChipClasses(includeGrammar(), 'grammar')"
                (click)="toggleIncludeGrammar()"
              >
                القواعد
                @if (hasLoadedOnce()) {
                  <span class="ms-1.5 tabular-nums opacity-80">({{ remainingDueGrammarCount() }})</span>
                }
              </button>
            </div>
          </div>
        </form>
      </app-card>

      <!-- حالة التحميل الهيكلي الأولى فقط -->
      @if (isLoadingQueue() && !hasLoadedOnce()) {
        <div aria-busy="true" aria-label="جارٍ تحضير بطاقات المراجعة">
          <app-skeleton variant="card" />
        </div>
      } @else if (queueError()) {
        <app-card padding="lg">
          <div role="alert" class="flex flex-col items-center gap-4 py-4 text-center">
            <p class="text-sm text-rose-700 dark:text-rose-200">{{ queueError() }}</p>
            <app-primary-button (pressed)="triggerQueueLoad()">
              إعادة المحاولة
            </app-primary-button>
          </div>
        </app-card>
      } @else if (sessionItems().length === 0) {
        <!-- حالة عدم وجود بطاقات مستحقة للمراجعة -->
        <app-empty-state
          title="لا توجد بطاقات مستحقة للمراجعة الآن"
          description="أنجزت جميع مراجعاتك المستحقة ضمن النطاق المحدد. يمكنك إضافة كلمات أو قواعد جديدة أو مراجعة إحصائياتك."
          actionLabel="العودة إلى الرئيسية"
          (actionClicked)="navigateTo('/dashboard')"
        >
          <svg emptyIcon class="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>

          <div class="mt-4 flex flex-wrap items-center justify-center gap-3 text-sm">
            <button
              type="button"
              class="font-medium text-teal-700 underline-offset-4 hover:underline cursor-pointer dark:text-teal-300"
              (click)="navigateTo('/vocabulary')"
            >
              تصفح خزنة المفردات
            </button>
            <span class="text-stone-300 dark:text-stone-700" aria-hidden="true">|</span>
            <button
              type="button"
              class="font-medium text-indigo-700 underline-offset-4 hover:underline cursor-pointer dark:text-indigo-300"
              (click)="navigateTo('/grammar')"
            >
              تصفح بوابة القواعد
            </button>
          </div>
        </app-empty-state>
      } @else if (isSessionCompleted()) {
        <!-- شاشة إتمام دفعة المراجعة بنجاح -->
        <app-card padding="lg">
          <div class="flex flex-col items-center gap-5 py-4 text-center">
            <div
              class="flex size-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200"
              aria-hidden="true"
            >
              <svg class="size-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>

            <div class="space-y-1.5">
              <h2 class="text-xl font-bold text-stone-900 dark:text-stone-100">
                أحسنت! أتممت هذه الجلسة بنجاح
              </h2>
              <p class="max-w-md text-sm leading-relaxed text-stone-600 dark:text-stone-300">
                راجعت
                <strong class="font-semibold text-stone-900 tabular-nums dark:text-stone-100">
                  {{ sessionReviewedCount() }}
                </strong>
                بطاقة في هذه الجلسة.
                @if (hasMoreDueBatches()) {
                  لا تزال لديك بطاقات مستحقة إضافية جاهزة للدفعة التالية.
                } @else {
                  أنجزت جميع بطاقاتك المستحقة لهذا النطاق!
                }
              </p>
            </div>

            <div class="flex flex-wrap items-center justify-center gap-2">
              <app-badge tone="highlight">سلسلة {{ currentStreakDays() }} يوم</app-badge>
              @if (sessionMasteredCount() > 0) {
                <app-badge tone="success">
                  وصلت {{ sessionMasteredCount() }} بطاقة لعتبة الإتقان
                </app-badge>
              }
            </div>

            <div class="flex flex-wrap items-center justify-center gap-3 pt-1">
              @if (hasMoreDueBatches()) {
                <app-primary-button (pressed)="triggerQueueLoad()">
                  بدء الدفعة التالية
                </app-primary-button>
              }
              <app-secondary-button (pressed)="navigateTo('/dashboard')">
                العودة إلى الرئيسية
              </app-secondary-button>
            </div>
          </div>
        </app-card>
      } @else if (currentItem(); as item) {
        <!-- ========================================================= -->
        <!-- بطاقة التركيز الهادئة الحالية -->
        <!-- ========================================================= -->
        <div
          class="space-y-4 transition-opacity duration-150"
          [class.opacity-60]="isLoadingQueue()"
          [class.pointer-events-none]="isLoadingQueue()"
        >
          <!-- شريط تقدم الجلسة -->
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-300">
              <span class="font-medium tabular-nums">
                بطاقة {{ currentIndex() + 1 }} من {{ sessionItems().length }}
              </span>
              <span>
                @if (item.kind === 'vocabulary') {
                  مفردات سياقية
                } @else {
                  قواعد سياقية
                }
              </span>
            </div>

            <app-progress-bar
              ariaLabel="تقدم جلسة المراجعة الحالية"
              [value]="currentIndex()"
              [max]="sessionItems().length"
              tone="primary"
            />
          </div>

          @if (submitError()) {
            <div
              role="alert"
              class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
            >
              {{ submitError() }}
            </div>
          }

          <!-- حالة بطاقة المفردات -->
          @if (item.kind === 'vocabulary') {
            <app-card padding="lg">
              <article class="space-y-6">
                <!-- واجهة السؤال (قبل وبعد الكشف) -->
                <div class="space-y-4 text-center">
                  <div class="flex flex-wrap items-center justify-center gap-1.5">
                    <app-badge tone="primary">مفردات</app-badge>
                    <app-badge tone="neutral">{{ cefrLabel(item.card.cefrLevel) }}</app-badge>
                    <app-badge tone="neutral">{{ entryTypeLabel(item.card.entryType) }}</app-badge>
                    <app-badge [tone]="masteryBadgeTone(item.card.isNeverReviewed, item.card.isMastered)">
                      {{ masteryLabel(item.card.isNeverReviewed, item.card.isMastered, item.card.masteryScore) }}
                    </app-badge>
                  </div>

                  <div class="space-y-1.5 py-2">
                    <div class="flex items-center justify-center gap-2">
                      <h2 class="en-text text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl dark:text-stone-100">
                        {{ item.card.word }}
                      </h2>

                      @if (speechService.isSupported) {
                        <app-icon-button
                          ariaLabel="الاستماع لنطق الكلمة"
                          (pressed)="speakText(item.card.word)"
                        >
                          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" />
                          </svg>
                        </app-icon-button>
                      }
                    </div>

                    @if (item.card.phoneticIpa) {
                      <p class="en-text text-base text-stone-500 dark:text-stone-400">
                        {{ item.card.phoneticIpa }}
                      </p>
                    }
                  </div>

                  <!-- تلميح اختياري قبل كشف الإجابة -->
                  @if (!isRevealed()) {
                    @if (item.card.contexts.length > 0) {
                      @if (hintVisible()) {
                        <blockquote class="en-text mx-auto max-w-xl rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-start text-sm leading-relaxed text-stone-700 dark:border-stone-800 dark:bg-stone-950/70 dark:text-stone-200">
                          {{ item.card.contexts[0].contextSentence }}
                        </blockquote>
                      } @else {
                        <div>
                          <button
                            type="button"
                            class="min-h-10 rounded-xl px-3 text-xs font-medium text-teal-700 transition-colors duration-150 hover:bg-teal-50 cursor-pointer dark:text-teal-300 dark:hover:bg-teal-950"
                            (click)="hintVisible.set(true)"
                          >
                            تلميح: إظهار جملة السياق الأصلية
                          </button>
                        </div>
                      }
                    }

                    <div class="pt-3">
                    <app-primary-button (pressed)="revealAnswer()">
                         كشف الإجابة   

                      </app-primary-button>
                    </div>
                  }
                </div>

                <!-- الإجابة المكشوفة وأزرار التقييم الأربعة (0 / 3 / 4 / 5) -->
                @if (isRevealed()) {
                  <div class="space-y-5 border-t border-stone-200 pt-5 dark:border-stone-800">
                    <!-- جميع المعاني والسياقات -->
                    <div class="space-y-3">
                      @for (ctx of item.card.contexts; track ctx.id) {
                        <div class="space-y-2 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 dark:border-stone-800 dark:bg-stone-950/60">
                          <div class="flex flex-wrap items-center justify-between gap-2">
                            <p class="text-base font-bold text-stone-900 dark:text-stone-100">
                              {{ ctx.arabicTranslation }}
                            </p>
                            <div class="flex flex-wrap items-center gap-1.5">
                              <app-badge tone="neutral">{{ partOfSpeechShort(ctx.partOfSpeech) }}</app-badge>
                              <app-badge tone="neutral">{{ registerLabel(ctx.register) }}</app-badge>
                              <app-badge tone="primary">
                                <bdi dir="auto">{{ ctx.sourceTitle }}</bdi>
                              </app-badge>
                            </div>
                          </div>

                          <div class="flex items-start justify-between gap-2">
                            <p class="en-text text-sm leading-relaxed text-stone-800 dark:text-stone-100">
                              {{ ctx.contextSentence }}
                            </p>
                            @if (speechService.isSupported) {
                              <app-icon-button
                                ariaLabel="الاستماع للجملة الأصلية"
                                (pressed)="speakText(ctx.contextSentence)"
                              >
                                <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                                  <path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" />
                                </svg>
                              </app-icon-button>
                            }
                          </div>

                          @if (ctx.contextTranslation) {
                            <p class="text-sm text-stone-600 dark:text-stone-300">
                              {{ ctx.contextTranslation }}
                            </p>
                          }

                          @if (ctx.englishDefinition) {
                            <p class="text-xs text-stone-600 dark:text-stone-300">
                              <span class="font-semibold text-stone-800 dark:text-stone-200">التعريف:</span>
                              <bdi class="en-text ms-1">{{ ctx.englishDefinition }}</bdi>
                            </p>
                          }

                          @if (ctx.personalExampleSentence) {
                            <p class="text-xs text-stone-600 dark:text-stone-300">
                              <span class="font-semibold text-stone-800 dark:text-stone-200">جملتك الخاصة:</span>
                              <bdi class="en-text ms-1">{{ ctx.personalExampleSentence }}</bdi>
                            </p>
                          }
                        </div>
                      }
                    </div>

                    <!-- الملاحظات اللغوية إن وُجدت -->
                    @if (item.card.usageNote || item.card.personalNotes || item.card.collocations) {
                      <div class="space-y-2 rounded-2xl border border-stone-200 p-4 text-sm dark:border-stone-800">
                        @if (item.card.collocations) {
                          <p>
                            <span class="text-xs font-semibold text-stone-500 dark:text-stone-400">المتلازمات:</span>
                            <bdi class="en-text ms-1.5 text-stone-800 dark:text-stone-200">{{ item.card.collocations }}</bdi>
                          </p>
                        }
                        @if (item.card.usageNote) {
                          <p dir="auto" class="text-stone-700 dark:text-stone-200">
                            <span class="text-xs font-semibold text-teal-800 dark:text-teal-300">ملاحظة الاستخدام:</span>
                            {{ item.card.usageNote }}
                          </p>
                        }
                        @if (item.card.personalNotes) {
                          <p dir="auto" class="text-stone-700 dark:text-stone-200">
                            <span class="text-xs font-semibold text-stone-600 dark:text-stone-300">ملاحظاتك:</span>
                            {{ item.card.personalNotes }}
                          </p>
                        }
                      </div>
                    }

                    <div class="flex justify-end">
                      <button
                        type="button"
                        class="min-h-10 rounded-xl px-3 text-xs font-semibold text-teal-700 transition-colors duration-150 hover:bg-teal-50 cursor-pointer dark:text-teal-300 dark:hover:bg-teal-950"
                        (click)="openHistoryModal(item.card)"
                      >
                        عرض سجل مراجعات هذه الكلمة
                      </button>
                    </div>

                    <!-- خيارات التقييم الأربعة المعتمدة فقط (0 / 3 / 4 / 5) -->
                    <div class="space-y-2.5 border-t border-stone-200 pt-4 dark:border-stone-800">
                      <p class="text-center text-sm font-semibold text-stone-800 dark:text-stone-200">
                        كيف كان تذكّرك لهذه الكلمة؟
                      </p>

                      <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        @for (option of vocabReviewOptions; track option.quality) {
                          <button
                            type="button"
                            [disabled]="isSubmittingReview()"
                            [class]="ratingButtonClasses(option.tone)"
                            (click)="submitVocabularyRating(item.card, option.quality)"
                          >
                            <span class="text-sm font-semibold">{{ option.label }}</span>
                          </button>
                        }
                      </div>
                    </div>
                  </div>
                }
              </article>
            </app-card>
          }

          <!-- حالة بطاقة القواعد السياقية -->
          @if (item.kind === 'grammar') {
            <app-card padding="lg">
              <article class="space-y-6">
                <!-- واجهة السؤال: الجملة الأصلية مع التظليل الآمن للتركيب المستهدف -->
                <div class="space-y-4">
                  <div class="flex flex-wrap items-center justify-center gap-1.5">
                    <app-badge tone="grammar">
                      <bdi dir="auto">{{ item.note.grammarCategory }}</bdi>
                    </app-badge>
                    <app-badge tone="primary">{{ cefrLabel(item.note.cefrLevel) }}</app-badge>
                    <app-badge tone="neutral">
                      <bdi dir="auto">{{ item.note.sourceTitle }}</bdi>
                    </app-badge>
                    <app-badge [tone]="masteryBadgeTone(item.note.isNeverReviewed, item.note.isMastered)">
                      {{ masteryLabel(item.note.isNeverReviewed, item.note.isMastered, item.note.masteryScore) }}
                    </app-badge>
                  </div>

                  <div class="space-y-2 rounded-2xl border border-indigo-200/80 bg-indigo-50/50 p-5 dark:border-indigo-900/70 dark:bg-indigo-950/35">
                    <div class="flex items-center justify-between gap-2">
                      <p class="text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                        لماذا استخدم الكاتب التركيب المظلّل هنا؟
                      </p>
                      @if (speechService.isSupported) {
                        <app-icon-button
                          ariaLabel="الاستماع للجملة الأصلية"
                          (pressed)="speakText(item.note.contextSentence)"
                        >
                          <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" />
                          </svg>
                        </app-icon-button>
                      }
                    </div>

                    <p class="en-text text-lg leading-relaxed text-stone-900 dark:text-stone-100">
                      @for (segment of item.note.contextSentence | grammarHighlight: item.note.highlightedStructure; track $index) {
                        @if (segment.highlighted) {
                          <mark class="rounded bg-indigo-200/90 px-1.5 py-0.5 font-semibold text-indigo-950 dark:bg-indigo-800/85 dark:text-indigo-100">{{ segment.text }}</mark>
                        } @else {
                          {{ segment.text }}
                        }
                      }
                    </p>
                  </div>

                  @if (!isRevealed()) {
                    <div class="pt-2 text-center">
                      <<app-primary-button (pressed)="revealAnswer()">
                       كشف الشرح والقاعدة
                       </app-primary-button>
                    </div>
                  }
                </div>

                <!-- الإجابة المكشوفة وتقييم القاعدة (نجاح / يحتاج مراجعة) -->
                @if (isRevealed()) {
                  <div class="space-y-4 border-t border-stone-200 pt-5 dark:border-stone-800">
                    <div class="space-y-1">
                      <h2 class="text-lg font-bold text-stone-900 dark:text-stone-100" dir="auto">
                        {{ item.note.ruleTitle }}
                      </h2>
                      <p class="whitespace-pre-line text-sm leading-relaxed text-stone-700 dark:text-stone-200" dir="auto">
                        {{ item.note.whyUsedExplanation }}
                      </p>
                    </div>

                    @if (item.note.alternativeComparison) {
                      <div class="space-y-1 rounded-xl border border-stone-200 bg-stone-50/80 p-3.5 text-sm dark:border-stone-800 dark:bg-stone-950/60">
                        <p class="text-xs font-semibold text-stone-600 dark:text-stone-300">
                          مقارنة بالبدائل
                        </p>
                        <p class="whitespace-pre-line leading-relaxed text-stone-700 dark:text-stone-200" dir="auto">
                          {{ item.note.alternativeComparison }}
                        </p>
                      </div>
                    }

                    @if (item.note.userImitationSentence) {
                      <div class="space-y-1.5 rounded-xl border border-teal-200/80 bg-teal-50/60 p-3.5 dark:border-teal-900/70 dark:bg-teal-950/40">
                        <p class="text-xs font-semibold text-teal-900 dark:text-teal-100">
                          جملة المحاكاة الخاصة بك
                        </p>
                        <p class="en-text text-sm leading-relaxed text-stone-900 dark:text-stone-100">
                          {{ item.note.userImitationSentence }}
                        </p>
                      </div>
                    }

                    <div class="space-y-2.5 border-t border-stone-200 pt-4 dark:border-stone-800">
                      <p class="text-center text-sm font-semibold text-stone-800 dark:text-stone-200">
                        هل تمكّنت من تفسير استخدام القاعدة بنجاح؟
                      </p>

                      <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <button
                          type="button"
                          [disabled]="isSubmittingReview()"
                          [class]="ratingButtonClasses('danger')"
                          (click)="submitGrammarRating(item.note, false)"
                        >
                          <span class="text-sm font-semibold">أحتاج مراجعة إضافية</span>
                        </button>

                        <button
                          type="button"
                          [disabled]="isSubmittingReview()"
                          [class]="ratingButtonClasses('success')"
                          (click)="submitGrammarRating(item.note, true)"
                        >
                          <span class="text-sm font-semibold">أتقنتها وتذكّرت السبب</span>
                        </button>
                      </div>
                    </div>
                  </div>
                }
              </article>
            </app-card>
          }
        </div>
      }
    </section>

    <!-- نافذة السجل التاريخي لمراجعات الكلمة (GET /api/practice/vocabulary/{id}/history) -->
    <app-modal
      [open]="historyWord() !== null"
      [title]="'سجل مراجعات: ' + (historyWord()?.word ?? '')"
      description="تطوّر الفاصل الزمني ودرجة الإتقان ومعامل السهولة عبر خوارزمية SM-2."
      size="md"
      (closed)="closeHistoryModal()"
    >
      @if (isLoadingHistory()) {
        <div class="space-y-3" aria-busy="true">
          <app-skeleton variant="card" />
        </div>
      } @else if (historyError()) {
        <div role="alert" class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
          {{ historyError() }}
        </div>
      } @else if (historyItems().length === 0) {
        <p class="py-6 text-center text-sm text-stone-600 dark:text-stone-300">
          لم تُسجَّل أي مراجعات سابقة لهذه الكلمة بعد — هذه مراجعتها الأولى.
        </p>
      } @else {
        <ul class="space-y-2.5">
          @for (entry of historyItems(); track entry.id) {
            <li class="space-y-1.5 rounded-xl border border-stone-200 bg-stone-50/80 p-3.5 text-xs dark:border-stone-800 dark:bg-stone-950/60">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <app-badge [tone]="qualityHistoryTone(entry.quality)">
                  {{ qualityHistoryLabel(entry.quality) }}
                </app-badge>
                <bdi class="en-text text-stone-500 dark:text-stone-400">
                  {{ formatDateTime(entry.reviewedAtUtc) }}
                </bdi>
              </div>
              <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-stone-700 tabular-nums dark:text-stone-200">
                <span>الفاصل: {{ entry.previousIntervalDays }} ← {{ entry.newIntervalDays }} يوم</span>
                <span>الإتقان: {{ entry.previousMasteryScore }} ← {{ entry.newMasteryScore }}/5</span>
                <span>السهولة: {{ entry.previousEaseFactor }} ← {{ entry.newEaseFactor }}</span>
              </div>
            </li>
          }
        </ul>
      }

      <div modalFooter class="flex justify-end">
        <app-secondary-button (pressed)="closeHistoryModal()">
          إغلاق
        </app-secondary-button>
      </div>
    </app-modal>
  `,
})
export class PracticePageComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly practiceService = inject(PracticeService);
  private readonly sourcesService = inject(SourcesService);
  private readonly authService = inject(AuthService);
  protected readonly speechService = inject(SpeechService);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly vocabReviewOptions = VOCABULARY_REVIEW_UI_OPTIONS;

  protected readonly sources = signal<readonly SourceDto[]>([]);
  protected readonly includeVocabulary = signal<boolean>(true);
  protected readonly includeGrammar = signal<boolean>(true);

  protected readonly filterForm = this.fb.group({
    learningSourceId: this.fb.control<EntityId | null>(null),
  });

  // حالة قائمة المراجعة والجلسة الحالية
  protected readonly isLoadingQueue = signal<boolean>(true);
  protected readonly hasLoadedOnce = signal<boolean>(false);
  protected readonly queueError = signal<string | null>(null);
  protected readonly totalDueVocabularyCount = signal<number>(0);
  protected readonly totalDueGrammarCount = signal<number>(0);
  protected readonly sessionItems = signal<readonly ReviewSessionItem[]>([]);
  protected readonly currentIndex = signal<number>(0);
  protected readonly isRevealed = signal<boolean>(false);
  protected readonly hintVisible = signal<boolean>(false);
  protected readonly isSubmittingReview = signal<boolean>(false);
  protected readonly submitError = signal<string | null>(null);

  // إحصائيات الجلسة والالتزام اليومي
  protected readonly sessionReviewedCount = signal<number>(0);
  protected readonly sessionMasteredCount = signal<number>(0);
  protected readonly reviewedVocabInBatch = signal<number>(0);
  protected readonly reviewedGrammarInBatch = signal<number>(0);
  protected readonly progressSnapshot = signal<DailyProgressSnapshotDto | null>(null);

  // نافذة سجل مراجعات الكلمة
  protected readonly historyWord = signal<VocabularyCardDto | null>(null);
  protected readonly historyItems = signal<readonly VocabularyReviewHistoryItemDto[]>([]);
  protected readonly isLoadingHistory = signal<boolean>(false);
  protected readonly historyError = signal<string | null>(null);

  private readonly queueTrigger$ = new Subject<ReviewQueueFilterParams>();
  private queueSeq = 0;

  protected readonly sourceFilterOptions = computed<readonly UiSelectOption<EntityId>[]>(() =>
    this.sources().map((s) => ({
      value: s.id,
      label: s.isDefaultVault ? `${s.title} (الخزنة العامة)` : s.title,
    })),
  );

  protected readonly currentItem = computed<ReviewSessionItem | null>(() => {
    const items = this.sessionItems();
    const idx = this.currentIndex();
    return idx >= 0 && idx < items.length ? items[idx] : null;
  });

  protected readonly isSessionCompleted = computed(
    () => this.sessionItems().length > 0 && this.currentIndex() >= this.sessionItems().length,
  );

  protected readonly remainingDueVocabCount = computed(() =>
    Math.max(0, this.totalDueVocabularyCount() - this.reviewedVocabInBatch()),
  );

  protected readonly remainingDueGrammarCount = computed(() =>
    Math.max(0, this.totalDueGrammarCount() - this.reviewedGrammarInBatch()),
  );

  protected readonly hasMoreDueBatches = computed(
    () => this.remainingDueVocabCount() + this.remainingDueGrammarCount() > 0,
  );

  protected readonly currentStreakDays = computed(
    () =>
      this.progressSnapshot()?.currentStreakDays ??
      this.authService.user()?.currentStreakDays ??
      0,
  );

  protected readonly dailyGoalValueText = computed(() => {
    const snap = this.progressSnapshot();
    if (!snap) return '';
    const total = snap.todayReviewedWordsCount + snap.todayReviewedGrammarCount;
    return `${total} / ${snap.dailyTargetSnapshot}`;
  });

  constructor() {
    this.queueTrigger$
      .pipe(
        switchMap((filters) => {
          const seq = ++this.queueSeq;
          this.isLoadingQueue.set(true);
          this.queueError.set(null);
          this.submitError.set(null);

          return this.practiceService.getReviewQueue(filters).pipe(
            catchError((error: unknown) => {
              if (seq === this.queueSeq) {
                this.queueError.set(parseHttpError(error).message);
              }
              return of(null);
            }),
            finalize(() => {
              if (seq === this.queueSeq) {
                this.isLoadingQueue.set(false);
              }
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((queue) => {
        if (queue !== null) {
          this.applyQueue(queue);
        }
      });

    this.filterForm.controls.learningSourceId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.triggerQueueLoad());
  }

  ngOnInit(): void {
    this.loadSources();
    this.triggerQueueLoad();
  }

  protected triggerQueueLoad(): void {
    this.queueTrigger$.next({
      learningSourceId: this.filterForm.controls.learningSourceId.value,
      includeVocabulary: this.includeVocabulary(),
      includeGrammar: this.includeGrammar(),
      vocabularyLimit: 20,
      grammarLimit: 10,
    });
  }

  protected toggleIncludeVocabulary(): void {
    if (this.includeVocabulary() && !this.includeGrammar()) {
      this.toastService.info('يجب إبقاء نوع واحد على الأقل مفعّلاً للمراجعة.');
      return;
    }
    this.includeVocabulary.update((v) => !v);
    this.triggerQueueLoad();
  }

  protected toggleIncludeGrammar(): void {
    if (this.includeGrammar() && !this.includeVocabulary()) {
      this.toastService.info('يجب إبقاء نوع واحد على الأقل مفعّلاً للمراجعة.');
      return;
    }
    this.includeGrammar.update((v) => !v);
    this.triggerQueueLoad();
  }

  protected revealAnswer(): void {
    this.isRevealed.set(true);
  }

  protected submitVocabularyRating(card: VocabularyCardDto, quality: ReviewQuality): void {
    if (this.isSubmittingReview()) return;

    this.isSubmittingReview.set(true);
    this.submitError.set(null);

    this.practiceService
      .submitVocabularyReview(card.id, {
        quality,
        rowVersion: card.rowVersion,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmittingReview.set(false)),
      )
      .subscribe({
        next: (outcome) => {
          this.progressSnapshot.set(outcome.progress);
          this.sessionReviewedCount.update((c) => c + 1);
          this.reviewedVocabInBatch.update((c) => c + 1);
          if (outcome.isMastered && !card.isMastered) {
            this.sessionMasteredCount.update((c) => c + 1);
          }

          this.toastService.success(
            `حُفظ التقييم · المراجعة القادمة بعد ${outcome.intervalDays} يوم (الإتقان ${outcome.masteryScore}/5).`,
          );
          this.advanceToNextCard();
        },
        error: (error: unknown) => {
          const parsed = parseHttpError(error);
          if (parsed.isConcurrencyConflict) {
            // لا نعيد إرسال المراجعة تلقائياً لمنع احتسابها مرتين، ونحدّث القائمة
            this.toastService.warning(
              'تمت مراجعة هذه البطاقة أو تحديثها في نافذة أخرى. جارٍ تحديث قائمة المراجعة.',
            );
            this.triggerQueueLoad();
            return;
          }
          this.submitError.set(parsed.message);
        },
      });
  }

  protected submitGrammarRating(note: GrammarNoteDto, isCorrect: boolean): void {
    if (this.isSubmittingReview()) return;

    this.isSubmittingReview.set(true);
    this.submitError.set(null);

    this.practiceService
      .submitGrammarReview(note.id, {
        isCorrect,
        rowVersion: note.rowVersion,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmittingReview.set(false)),
      )
      .subscribe({
        next: (outcome) => {
          this.progressSnapshot.set(outcome.progress);
          this.sessionReviewedCount.update((c) => c + 1);
          this.reviewedGrammarInBatch.update((c) => c + 1);
          if (outcome.isMastered && !note.isMastered) {
            this.sessionMasteredCount.update((c) => c + 1);
          }

          this.toastService.success(
            `حُفظت مراجعة القاعدة · درجة الإتقان الآن ${outcome.masteryScore}/5.`,
          );
          this.advanceToNextCard();
        },
        error: (error: unknown) => {
          const parsed = parseHttpError(error);
          if (parsed.isConcurrencyConflict) {
            this.toastService.warning(
              'تمت مراجعة هذه القاعدة أو تحديثها في نافذة أخرى. جارٍ تحديث قائمة المراجعة.',
            );
            this.triggerQueueLoad();
            return;
          }
          this.submitError.set(parsed.message);
        },
      });
  }

  protected openHistoryModal(card: VocabularyCardDto): void {
    this.historyWord.set(card);
    this.historyItems.set([]);
    this.historyError.set(null);
    this.isLoadingHistory.set(true);

    this.practiceService
      .getVocabularyHistory(card.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoadingHistory.set(false)),
      )
      .subscribe({
        next: (items) => this.historyItems.set(items),
        error: (error: unknown) => {
          this.historyError.set(parseHttpError(error).message);
        },
      });
  }

  protected closeHistoryModal(): void {
    this.historyWord.set(null);
    this.historyItems.set([]);
    this.historyError.set(null);
  }

  protected speakText(text: string): void {
    const spoken = this.speechService.speak(text);
    if (!spoken) {
      this.toastService.info('النطق الصوتي غير متاح في هذا المتصفح حالياً.');
    }
  }

  protected navigateTo(path: string): void {
    void this.router.navigateByUrl(path);
  }

  protected scopeChipClasses(active: boolean, tone: 'primary' | 'grammar'): string {
    const base =
      'inline-flex min-h-11 items-center rounded-xl border px-3.5 text-sm font-medium ' +
      'transition-colors duration-150 cursor-pointer';

    if (!active) {
      return `${base} border-stone-200 bg-white text-stone-600 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300 dark:hover:bg-stone-800`;
    }

    return tone === 'grammar'
      ? `${base} border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950 dark:text-indigo-200`
      : `${base} border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-400 dark:bg-teal-950 dark:text-teal-200`;
  }

  protected ratingButtonClasses(tone: VocabularyReviewUiOption['tone']): string {
    const base =
      'flex min-h-12 items-center justify-center rounded-xl border px-3.5 py-2.5 text-center ' +
      'transition-colors duration-150 disabled:opacity-50 cursor-pointer';

    switch (tone) {
      case 'danger':
        return `${base} border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-200 dark:hover:bg-rose-950`;
      case 'highlight':
        return `${base} border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200 dark:hover:bg-amber-950`;
      case 'primary':
        return `${base} border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/70 dark:text-teal-200 dark:hover:bg-teal-950`;
      case 'success':
        return `${base} border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200 dark:hover:bg-emerald-950`;
    }
  }

  protected cefrLabel(level: CefrLevel): string {
    return CEFR_LEVEL_LABELS[level] ?? '';
  }

  protected entryTypeLabel(type: VocabularyEntryType): string {
    return ENTRY_TYPE_LABELS[type] ?? '';
  }

  protected partOfSpeechShort(pos: PartOfSpeech): string {
    const full = PART_OF_SPEECH_LABELS[pos] ?? '';
    return full.split('(')[0].trim() || full;
  }

  protected registerLabel(register: LanguageRegister): string {
    return REGISTER_LABELS[register] ?? '';
  }

  protected masteryLabel(isNeverReviewed: boolean, isMastered: boolean, score: number): string {
    if (isNeverReviewed) return 'جديدة · لم تُراجع';
    if (isMastered) return `متقَنة (${score}/5)`;
    return `الإتقان ${score}/5`;
  }

  protected masteryBadgeTone(isNeverReviewed: boolean, isMastered: boolean): BadgeTone {
    if (isNeverReviewed) return 'highlight';
    if (isMastered) return 'success';
    return 'neutral';
  }

  protected qualityHistoryLabel(quality: ReviewQuality): string {
    return QUALITY_HISTORY_LABELS[quality] ?? String(quality);
  }

  protected qualityHistoryTone(quality: ReviewQuality): BadgeTone {
    if (quality === ReviewQuality.PerfectRecall) return 'success';
    if (quality === ReviewQuality.CorrectWithHesitation) return 'primary';
    if (quality === ReviewQuality.CorrectWithDifficulty) return 'highlight';
    return 'danger';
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

  private applyQueue(queue: ReviewQueueDto): void {
    this.hasLoadedOnce.set(true);
    this.totalDueVocabularyCount.set(queue.totalDueVocabularyCount);
    this.totalDueGrammarCount.set(queue.totalDueGrammarCount);
    this.reviewedVocabInBatch.set(0);
    this.reviewedGrammarInBatch.set(0);
    this.sessionReviewedCount.set(0);
    this.sessionMasteredCount.set(0);
    this.currentIndex.set(0);
    this.isRevealed.set(false);
    this.hintVisible.set(false);

    const combined: ReviewSessionItem[] = [
      ...queue.dueVocabulary.map((card) => ({ kind: 'vocabulary' as const, card })),
      ...queue.dueGrammar.map((note) => ({ kind: 'grammar' as const, note })),
    ];
    this.sessionItems.set(combined);
  }

  private advanceToNextCard(): void {
    this.speechService.stop();
    this.isRevealed.set(false);
    this.hintVisible.set(false);
    this.submitError.set(null);
    this.currentIndex.update((i) => i + 1);
  }

  private loadSources(): void {
    this.sourcesService
      .getSources()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.sources.set(list),
        error: () => {
          // نترك الفلتر على «جميع المصادر» عند تعذّر جلب المصادر
        },
      });
  }
}