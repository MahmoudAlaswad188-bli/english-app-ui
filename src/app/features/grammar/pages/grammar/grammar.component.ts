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
} from '../../../../core/models/enums';
import { PagedResult } from '../../../../core/models/pagination.model';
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
import { SourceDto } from '../../../sources/models/sources.models';
import { SourcesService } from '../../../sources/services/sources.service';
import { GrammarFormModalComponent } from '../../components/grammar-form-modal/grammar-form-modal.component';
import {
  GRAMMAR_CATEGORY_SUGGESTIONS,
  GrammarFilterParams,
  GrammarNoteDto,
} from '../../models/grammar.models';
import { GrammarHighlightPipe } from '../../pipes/grammar-highlight.pipe';
import { GrammarService } from '../../services/grammar.service';

const PAGE_SIZE = 12;

const MASTERY_SCORE_OPTIONS: readonly UiSelectOption<number>[] = [
  { value: 1, label: '1 — مبتدئ جداً' },
  { value: 2, label: '2 — قيد التعرّف' },
  { value: 3, label: '3 — مألوفة' },
  { value: 4, label: '4 — متقَنة' },
  { value: 5, label: '5 — راسخة تماماً' },
];

@Component({
  selector: 'app-grammar-page',
  imports: [
    ReactiveFormsModule,
    GrammarHighlightPipe,
    UiCardComponent,
    UiBadgeComponent,
    UiPrimaryButtonComponent,
    UiSecondaryButtonComponent,
    UiIconButtonComponent,
    UiInputComponent,
    UiSelectComponent,
    UiEmptyStateComponent,
    UiSkeletonComponent,
    UiModalComponent,
    UiConfirmationDialogComponent,
    GrammarFormModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-6">
      <!-- ترويسة الصفحة -->
      <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="space-y-1">
          <h1 class="text-2xl font-bold text-stone-900 dark:text-stone-100">
            بوابة القواعد السياقية
          </h1>
          <p class="text-sm text-stone-600 dark:text-stone-300">
            احفظ التراكيب النحوية في جملها الأصلية، وافهم لماذا اختارها الكاتب بدل البدائل الأخرى.
            @if (hasLoadedOnce() && totalCount() > 0) {
              <span class="ms-1 font-medium text-stone-800 tabular-nums dark:text-stone-200">
                ({{ totalCount() }} قاعدة)
              </span>
            }
          </p>
        </div>

        <app-primary-button (pressed)="openCreateModal()">
          <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          <span>إضافة قاعدة جديدة</span>
        </app-primary-button>
      </header>

      <!-- شريط البحث والفلاتر -->
      <app-card padding="sm">
        <form [formGroup]="filterForm" class="space-y-3" novalidate>
          <div class="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div class="md:col-span-5">
              <app-input
                formControlName="search"
                type="search"
                label="بحث في القواعد السياقية"
                dir="auto"
                placeholder="ابحث بالعنوان، التركيب المظلل، الجملة، أو الشرح..."
              />
            </div>

            <div class="md:col-span-3">
              <app-select
                formControlName="grammarCategory"
                label="الباب النحوي"
                placeholder="كل الأبواب"
                [allowEmpty]="true"
                [options]="categoryFilterOptions()"
              />
            </div>

            <div class="md:col-span-3">
              <app-select
                formControlName="learningSourceId"
                label="المصدر التعليمي"
                placeholder="جميع المصادر"
                [allowEmpty]="true"
                [options]="sourceFilterOptions()"
              />
            </div>

            <div class="flex items-end md:col-span-1">
              <app-secondary-button
                size="sm"
                [fullWidth]="true"
                [disabled]="!hasActiveFilters()"
                (pressed)="resetFilters()"
              >
                مسح
              </app-secondary-button>
            </div>
          </div>

          <!-- فلاتر سريعة + فتح الفلاتر المتقدمة (Progressive Disclosure) -->
          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div class="flex flex-wrap items-center gap-2" role="group" aria-label="فلاتر سريعة">
              <button
                type="button"
                [attr.aria-pressed]="neverReviewedOnly()"
                [class]="chipClasses(neverReviewedOnly())"
                (click)="toggleNeverReviewed()"
              >
                لم تُراجع بعد
              </button>

              <button
                type="button"
                [attr.aria-pressed]="masteredOnly()"
                [class]="chipClasses(masteredOnly())"
                (click)="toggleMasteredOnly()"
              >
                المتقَنة (4+)
              </button>

              <button
                type="button"
                [attr.aria-pressed]="favoritesOnly()"
                [class]="chipClasses(favoritesOnly())"
                (click)="toggleFavoritesOnly()"
              >
                المفضلة فقط
              </button>
            </div>

            <button
              type="button"
              [attr.aria-expanded]="advancedFiltersOpen()"
              class="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-indigo-700 transition-colors duration-150 hover:bg-indigo-50 cursor-pointer dark:text-indigo-300 dark:hover:bg-indigo-950"
              (click)="advancedFiltersOpen.set(!advancedFiltersOpen())"
            >
              <span>فلاتر متقدمة</span>
              @if (advancedFiltersCount() > 0) {
                <span class="rounded-full bg-indigo-700 px-1.5 py-0.5 text-[11px] text-white tabular-nums dark:bg-indigo-600">
                  {{ advancedFiltersCount() }}
                </span>
              }
            </button>
          </div>

          @if (advancedFiltersOpen()) {
            <div class="grid grid-cols-1 gap-3 border-t border-stone-200 pt-3 sm:grid-cols-2 dark:border-stone-800">
              <app-select
                formControlName="cefrLevel"
                label="المستوى اللغوي (CEFR)"
                placeholder="كل المستويات"
                [allowEmpty]="true"
                [options]="cefrLevelOptions"
              />

              <app-select
                formControlName="masteryScore"
                label="درجة الإتقان الدقيقة"
                placeholder="كل الدرجات"
                [allowEmpty]="true"
                [options]="masteryScoreOptions"
              />
            </div>
          }
        </form>
      </app-card>

      <!-- حالة التحميل الهيكلي في التحميل الأول فقط لمنع الاهتزاز -->
      @if (isLoading() && !hasLoadedOnce()) {
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2" aria-busy="true" aria-label="جارٍ تحميل القواعد">
          <app-skeleton variant="card" />
          <app-skeleton variant="card" />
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
      } @else if (notes().length === 0) {
        @if (hasActiveFilters()) {
          <app-empty-state
            title="لا توجد قواعد مطابقة للفلاتر الحالية"
            description="جرّب تغيير عبارة البحث أو إزالة بعض الفلاتر لعرض جميع قواعدك السياقية."
            actionLabel="مسح جميع الفلاتر"
            (actionClicked)="resetFilters()"
          />
        } @else {
          <app-empty-state
            title="بوابة القواعد جاهزة لأول ملاحظة"
            description="أضف أول تركيب نحوي لفت انتباهك في رواية أو بودكاست، مع تظليل التركيب وشرح سبب استخدامه."
            actionLabel="أضف قاعدتك الأولى"
            (actionClicked)="openCreateModal()"
          />
        }
      } @else {
        <!-- شبكة بطاقات القواعد مع تعتيم خفيف أثناء إعادة الفلترة دون إزالة العناصر -->
        <div
          class="grid grid-cols-1 gap-4 transition-opacity duration-150 md:grid-cols-2"
          [class.opacity-60]="isLoading()"
          [class.pointer-events-none]="isLoading()"
          [attr.aria-busy]="isLoading() ? 'true' : null"
        >
          @for (note of notes(); track note.id) {
            <app-card padding="md" [interactive]="true">
              <article class="flex h-full flex-col justify-between gap-4">
                <div class="space-y-3">
                  <!-- رأس البطاقة: العنوان + الشارات + النطق والمفضلة -->
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0 space-y-1.5">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <app-badge tone="grammar">
                          <bdi dir="auto">{{ note.grammarCategory }}</bdi>
                        </app-badge>
                        <app-badge tone="primary">{{ cefrLabel(note.cefrLevel) }}</app-badge>
                        <app-badge [tone]="masteryBadgeTone(note)">
                          {{ masteryLabel(note) }}
                        </app-badge>
                      </div>

                      <h2
                        class="line-clamp-2 text-lg font-bold leading-snug text-stone-900 dark:text-stone-100"
                        dir="auto"
                      >
                        {{ note.ruleTitle }}
                      </h2>
                    </div>

                    <div class="flex shrink-0 items-center gap-1">
                      @if (speechService.isSupported) {
                        <app-icon-button
                          ariaLabel="الاستماع للجملة الأصلية"
                          (pressed)="speakText(note.contextSentence)"
                        >
                          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" />
                          </svg>
                        </app-icon-button>
                      }

                      <app-icon-button
                        [ariaLabel]="note.isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'"
                        [active]="note.isFavorite"
                        [disabled]="togglingFavoriteId() === note.id"
                        (pressed)="toggleFavorite(note)"
                      >
                        <svg
                          class="size-5"
                          viewBox="0 0 24 24"
                          [attr.fill]="note.isFavorite ? 'currentColor' : 'none'"
                          stroke="currentColor"
                          stroke-width="1.75"
                          aria-hidden="true"
                        >
                          <path stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                        </svg>
                      </app-icon-button>
                    </div>
                  </div>

                  <!-- الجملة الأصلية مع التظليل الآمن بـ GrammarHighlightPipe -->
                  <blockquote class="en-text rounded-xl border-s-2 border-indigo-600 bg-indigo-50/50 px-3.5 py-2.5 text-sm leading-relaxed text-stone-800 dark:border-indigo-400 dark:bg-indigo-950/35 dark:text-stone-100">
                    @for (segment of note.contextSentence | grammarHighlight: note.highlightedStructure; track $index) {
                      @if (segment.highlighted) {
                        <mark class="rounded bg-indigo-200/85 px-1 py-0.5 font-semibold text-indigo-950 dark:bg-indigo-800/80 dark:text-indigo-100">{{ segment.text }}</mark>
                      } @else {
                        {{ segment.text }}
                      }
                    }
                  </blockquote>

                  <!-- ملخص الشرح التحليلي -->
                  <p
                    class="line-clamp-2 text-sm leading-relaxed text-stone-600 dark:text-stone-300"
                    dir="auto"
                  >
                    {{ note.whyUsedExplanation }}
                  </p>

                  <!-- معلومات المصدر ولقطة المصدر الأصلي إن نُقلت -->
                  <div class="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-stone-300">
                    <span class="font-medium text-stone-800 dark:text-stone-200" dir="auto">
                      {{ note.sourceTitle }}
                    </span>
                    @if (note.pageNumber !== null) {
                      <span class="tabular-nums">· ص {{ note.pageNumber }}</span>
                    }
                    @if (note.audioTimestampSeconds !== null) {
                      <span class="tabular-nums">· {{ formatTimestamp(note.audioTimestampSeconds) }}</span>
                    }
                  </div>

                  @if (note.isSourceDefaultVault && note.originalSourceTitle) {
                    <p class="text-xs text-amber-800 dark:text-amber-300">
                      منقولة من المصدر الأصلي:
                      <bdi dir="auto" class="font-medium">{{ note.originalSourceTitle }}</bdi>
                    </p>
                  }
                </div>

                <!-- تذييل البطاقة وإجراءاتها -->
                <div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3 dark:border-stone-800">
                  <app-secondary-button size="sm" (pressed)="openDetailModal(note)">
                    عرض الشرح الكامل
                  </app-secondary-button>

                  <div class="flex items-center gap-1">
                    <app-icon-button
                      ariaLabel="تعديل القاعدة"
                      (pressed)="openEditModal(note)"
                    >
                      <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                      </svg>
                    </app-icon-button>

                    <app-icon-button
                      ariaLabel="حذف القاعدة"
                      tone="danger"
                      (pressed)="openDeleteDialog(note)"
                    >
                      <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                      </svg>
                    </app-icon-button>
                  </div>
                </div>
              </article>
            </app-card>
          }
        </div>

        <!-- الترقيم الصفحي -->
        @if (totalPages() > 1) {
          <nav
            aria-label="التنقل بين صفحات القواعد"
            class="flex flex-col items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 sm:flex-row dark:border-stone-800 dark:bg-stone-900"
          >
            <p class="text-sm text-stone-600 tabular-nums dark:text-stone-300">
              صفحة {{ pageNumber() }} من {{ totalPages() }} · إجمالي {{ totalCount() }} قاعدة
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

    <!-- ========================================================= -->
    <!-- نافذة عرض تفاصيل القاعدة السياقية كاملةً -->
    <!-- ========================================================= -->
    <app-modal
      [open]="detailNote() !== null"
      [title]="detailNote()?.ruleTitle ?? ''"
      [description]="detailNote()?.grammarCategory ?? ''"
      size="lg"
      (closed)="detailNote.set(null)"
    >
      @if (detailNote(); as note) {
        <div class="space-y-5">
          <!-- شريط الشارات والإجراءات السريعة -->
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-1.5">
              <app-badge tone="grammar">
                <bdi dir="auto">{{ note.grammarCategory }}</bdi>
              </app-badge>
              <app-badge tone="primary">{{ cefrLabel(note.cefrLevel) }}</app-badge>
              <app-badge [tone]="masteryBadgeTone(note)">{{ masteryLabel(note) }}</app-badge>
              <app-badge tone="neutral">
                <bdi dir="auto">{{ note.sourceTitle }}</bdi>
              </app-badge>
              @if (note.pageNumber !== null) {
                <app-badge tone="neutral">ص {{ note.pageNumber }}</app-badge>
              }
              @if (note.audioTimestampSeconds !== null) {
                <app-badge tone="neutral">{{ formatTimestamp(note.audioTimestampSeconds) }}</app-badge>
              }
            </div>

            <app-secondary-button size="sm" (pressed)="openEditModal(note)">
              تعديل القاعدة
            </app-secondary-button>
          </div>

          @if (note.isSourceDefaultVault && note.originalSourceTitle) {
            <p class="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
              لقطة المصدر الأصلي قبل النقل إلى الخزنة العامة:
              <strong class="font-semibold" dir="auto">{{ note.originalSourceTitle }}</strong>
            </p>
          }

          <!-- الجملة الأصلية مع التركيب المظلل -->
          <div class="space-y-2 rounded-2xl border border-indigo-200/80 bg-indigo-50/50 p-4 dark:border-indigo-900/70 dark:bg-indigo-950/35">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                الجملة الأصلية · التركيب المستهدف:
                <bdi class="en-text ms-1 font-bold">{{ note.highlightedStructure }}</bdi>
              </p>

              @if (speechService.isSupported) {
                <app-icon-button
                  ariaLabel="الاستماع للجملة الأصلية"
                  (pressed)="speakText(note.contextSentence)"
                >
                  <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" />
                  </svg>
                </app-icon-button>
              }
            </div>

            <p class="en-text text-base leading-relaxed text-stone-900 dark:text-stone-100">
              @for (segment of note.contextSentence | grammarHighlight: note.highlightedStructure; track $index) {
                @if (segment.highlighted) {
                  <mark class="rounded bg-indigo-200/90 px-1.5 py-0.5 font-semibold text-indigo-950 dark:bg-indigo-800/85 dark:text-indigo-100">{{ segment.text }}</mark>
                } @else {
                  {{ segment.text }}
                }
              }
            </p>
          </div>

          <!-- الشرح التحليلي -->
          <div class="space-y-1.5 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
            <h3 class="text-sm font-semibold text-stone-900 dark:text-stone-100">
              لماذا استخدم الكاتب هذا التركيب؟
            </h3>
            <p class="whitespace-pre-line text-sm leading-relaxed text-stone-700 dark:text-stone-200" dir="auto">
              {{ note.whyUsedExplanation }}
            </p>
          </div>

          <!-- مقارنة البدائل إن وُجدت -->
          @if (note.alternativeComparison) {
            <div class="space-y-1.5 rounded-2xl border border-stone-200 bg-stone-50/80 p-4 dark:border-stone-800 dark:bg-stone-950/60">
              <h3 class="text-sm font-semibold text-stone-900 dark:text-stone-100">
                مقارنة بالبدائل
              </h3>
              <p class="whitespace-pre-line text-sm leading-relaxed text-stone-700 dark:text-stone-200" dir="auto">
                {{ note.alternativeComparison }}
              </p>
            </div>
          }

          <!-- جملة المحاكاة الشخصية إن وُجدت -->
          @if (note.userImitationSentence) {
            <div class="space-y-2 rounded-2xl border border-teal-200/80 bg-teal-50/60 p-4 dark:border-teal-900/70 dark:bg-teal-950/40">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-sm font-semibold text-teal-900 dark:text-teal-100">
                  جملة المحاكاة من تأليفك
                </h3>
                @if (speechService.isSupported) {
                  <app-icon-button
                    ariaLabel="الاستماع لجملة المحاكاة"
                    (pressed)="speakText(note.userImitationSentence)"
                  >
                    <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" />
                    </svg>
                  </app-icon-button>
                }
              </div>
              <p class="en-text text-sm leading-relaxed text-stone-900 dark:text-stone-100">
                {{ note.userImitationSentence }}
              </p>
            </div>
          }

          @if (note.recordings.length > 0) {
            <div class="rounded-2xl border border-stone-200 p-4 dark:border-stone-800">
              <p class="text-sm font-semibold text-stone-900 dark:text-stone-100">
                التسجيلات الصوتية المرتبطة ({{ note.recordings.length }})
              </p>
              <p class="mt-1 text-xs text-stone-600 dark:text-stone-300">
                يمكنك الاستماع إليها وإدارتها من قسم مختبر النطق.
              </p>
            </div>
          }
        </div>
      }

      <div modalFooter class="flex justify-end">
        <app-secondary-button (pressed)="detailNote.set(null)">
          إغلاق
        </app-secondary-button>
      </div>
    </app-modal>

    <!-- نافذة إضافة / تعديل القاعدة مع معالجة 409 Conflict -->
    <app-grammar-form-modal
      [open]="formModalOpen()"
      [note]="editingNote()"
      [sources]="sources()"
      [preselectedSourceId]="filterForm.controls.learningSourceId.value"
      (closed)="closeFormModal()"
      (saved)="onNoteSaved($event)"
      (serverVersionLoaded)="onNoteSyncedFromServer($event)"
    />

    <!-- تأكيد حذف القاعدة -->
    <app-confirmation-dialog
      [open]="deleteTarget() !== null"
      title="حذف القاعدة السياقية"
      [message]="deleteDialogMessage()"
      confirmLabel="حذف القاعدة نهائياً"
      cancelLabel="تراجع"
      confirmVariant="danger"
      [loading]="isDeleting()"
      (confirmed)="confirmDeleteNote()"
      (cancelled)="deleteTarget.set(null)"
    />
  `,
})
export class GrammarPageComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly grammarService = inject(GrammarService);
  private readonly sourcesService = inject(SourcesService);
  protected readonly speechService = inject(SpeechService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly cefrLevelOptions = CEFR_LEVEL_OPTIONS;
  protected readonly masteryScoreOptions = MASTERY_SCORE_OPTIONS;

  protected readonly sources = signal<readonly SourceDto[]>([]);

  // حالة النتائج والترقيم الصفحي
  protected readonly notes = signal<readonly GrammarNoteDto[]>([]);
  protected readonly pageNumber = signal<number>(1);
  protected readonly totalCount = signal<number>(0);
  protected readonly totalPages = signal<number>(0);
  protected readonly hasPreviousPage = signal<boolean>(false);
  protected readonly hasNextPage = signal<boolean>(false);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly hasLoadedOnce = signal<boolean>(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly togglingFavoriteId = signal<EntityId | null>(null);

  // أزرار الفلترة السريعة
  protected readonly neverReviewedOnly = signal<boolean>(false);
  protected readonly masteredOnly = signal<boolean>(false);
  protected readonly favoritesOnly = signal<boolean>(false);
  protected readonly advancedFiltersOpen = signal<boolean>(false);

  // النوافذ المنبثقة
  protected readonly detailNote = signal<GrammarNoteDto | null>(null);
  protected readonly formModalOpen = signal<boolean>(false);
  protected readonly editingNote = signal<GrammarNoteDto | null>(null);

  // تأكيد الحذف
  protected readonly deleteTarget = signal<GrammarNoteDto | null>(null);
  protected readonly isDeleting = signal<boolean>(false);

  protected readonly filterForm = this.fb.group({
    search: this.fb.nonNullable.control<string>(''),
    grammarCategory: this.fb.control<string | null>(null),
    learningSourceId: this.fb.control<EntityId | null>(null),
    cefrLevel: this.fb.control<CefrLevel | null>(null),
    masteryScore: this.fb.control<number | null>(null),
  });
  private readonly filterRevision = signal<number>(0);

  private readonly searchTrigger$ = new Subject<GrammarFilterParams>();
  private requestSeq = 0;

  protected readonly sourceFilterOptions = computed<readonly UiSelectOption<EntityId>[]>(() =>
    this.sources().map((s) => ({
      value: s.id,
      label: s.isDefaultVault ? `${s.title} (الخزنة العامة)` : s.title,
    })),
  );

  // دمج الأبواب المقترحة مع أي أبواب مخصصة أنشأها المستخدم
  protected readonly categoryFilterOptions = computed<readonly UiSelectOption<string>[]>(() => {
    const categories = new Set<string>(GRAMMAR_CATEGORY_SUGGESTIONS);
    for (const note of this.notes()) {
      if (note.grammarCategory.trim()) {
        categories.add(note.grammarCategory.trim());
      }
    }
    return Array.from(categories)
      .sort((a, b) => a.localeCompare(b))
      .map((cat) => ({ value: cat, label: cat }));
  });

  protected readonly advancedFiltersCount = computed(() => {
    this.filterRevision();
    const raw = this.filterForm.getRawValue();
    return [raw.cefrLevel, raw.masteryScore].filter((v) => v !== null).length;
  });

  protected readonly hasActiveFilters = computed(() => {
    this.filterRevision();
    const raw = this.filterForm.getRawValue();
    return Boolean(
      raw.search.trim() ||
        raw.grammarCategory ||
        raw.learningSourceId !== null ||
        raw.cefrLevel !== null ||
        raw.masteryScore !== null ||
        this.neverReviewedOnly() ||
        this.masteredOnly() ||
        this.favoritesOnly(),
    );
  });

  protected readonly deleteDialogMessage = computed(() => {
    const target = this.deleteTarget();
    if (!target) return '';
    return `سيتم حذف القاعدة «${target.ruleTitle}» نهائياً، مع الاحتفاظ بأي تسجيلات صوتية مرتبطة بها دون حذفها.`;
  });

  constructor() {
    this.searchTrigger$
      .pipe(
        switchMap((params) => {
          const seq = ++this.requestSeq;
          this.isLoading.set(true);
          this.loadError.set(null);

          return this.grammarService.search(params).pipe(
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

    this.filterForm.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.filterRevision.update((n) => n + 1);
    });

    this.filterForm.controls.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.pageNumber.set(1);
        this.triggerSearch();
      });

    const instantControls = [
      this.filterForm.controls.grammarCategory,
      this.filterForm.controls.learningSourceId,
      this.filterForm.controls.cefrLevel,
      this.filterForm.controls.masteryScore,
    ];

    for (const control of instantControls) {
      control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
        this.pageNumber.set(1);
        this.triggerSearch();
      });
    }
  }

  ngOnInit(): void {
    this.loadSources();
    this.triggerSearch();
  }

  protected triggerSearch(): void {
    const raw = this.filterForm.getRawValue();
    this.searchTrigger$.next({
      search: raw.search.trim(),
      grammarCategory: raw.grammarCategory ?? undefined,
      learningSourceId: raw.learningSourceId,
      cefrLevel: raw.cefrLevel,
      masteryScore: raw.masteryScore,
      neverReviewedOnly: this.neverReviewedOnly() ? true : null,
      masteredOnly: this.masteredOnly() ? true : null,
      favoritesOnly: this.favoritesOnly() ? true : null,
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

  protected toggleNeverReviewed(): void {
    const next = !this.neverReviewedOnly();
    this.neverReviewedOnly.set(next);
    if (next) {
      this.masteredOnly.set(false);
    }
    this.pageNumber.set(1);
    this.triggerSearch();
  }

  protected toggleMasteredOnly(): void {
    const next = !this.masteredOnly();
    this.masteredOnly.set(next);
    if (next) {
      this.neverReviewedOnly.set(false);
    }
    this.pageNumber.set(1);
    this.triggerSearch();
  }

  protected toggleFavoritesOnly(): void {
    this.favoritesOnly.update((v) => !v);
    this.pageNumber.set(1);
    this.triggerSearch();
  }

  protected resetFilters(): void {
    this.filterForm.reset(
      {
        search: '',
        grammarCategory: null,
        learningSourceId: null,
        cefrLevel: null,
        masteryScore: null,
      },
      { emitEvent: false },
    );
    this.neverReviewedOnly.set(false);
    this.masteredOnly.set(false);
    this.favoritesOnly.set(false);
    this.filterRevision.update((n) => n + 1);
    this.pageNumber.set(1);
    this.triggerSearch();
  }

  protected chipClasses(active: boolean): string {
    const base =
      'inline-flex min-h-10 items-center rounded-xl border px-3 text-xs font-medium ' +
      'transition-colors duration-150 cursor-pointer';

    return active
      ? `${base} border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950 dark:text-indigo-200`
      : `${base} border-stone-200 bg-white text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800`;
  }

  protected speakText(text: string): void {
    const spoken = this.speechService.speak(text);
    if (!spoken) {
      this.toastService.info('النطق الصوتي غير متاح في هذا المتصفح حالياً.');
    }
  }

  protected toggleFavorite(note: GrammarNoteDto): void {
    if (this.togglingFavoriteId() !== null) return;
    this.togglingFavoriteId.set(note.id);

    this.grammarService
      .toggleFavorite(note.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.togglingFavoriteId.set(null)),
      )
      .subscribe({
        next: (isFavorite) => {
          this.updateNoteInState({ ...note, isFavorite });
          if (this.favoritesOnly() && !isFavorite) {
            this.triggerSearch();
          }
        },
        error: (error: unknown) => {
          this.toastService.error(parseHttpError(error).message);
        },
      });
  }

  protected openDetailModal(note: GrammarNoteDto): void {
    this.detailNote.set(note);
  }

  protected openCreateModal(): void {
    this.editingNote.set(null);
    this.formModalOpen.set(true);
  }

  protected openEditModal(note: GrammarNoteDto): void {
    this.editingNote.set(note);
    this.formModalOpen.set(true);
  }

  protected closeFormModal(): void {
    this.formModalOpen.set(false);
    this.editingNote.set(null);
  }

  protected onNoteSaved(saved: GrammarNoteDto): void {
    const wasEdit = this.editingNote() !== null;
    this.closeFormModal();

    if (wasEdit) {
      this.updateNoteInState(saved);
      return;
    }

    this.pageNumber.set(1);
    this.triggerSearch();
  }

  protected onNoteSyncedFromServer(serverNote: GrammarNoteDto): void {
    this.updateNoteInState(serverNote);
  }

  protected openDeleteDialog(note: GrammarNoteDto): void {
    this.deleteTarget.set(note);
  }

  protected confirmDeleteNote(): void {
    const target = this.deleteTarget();
    if (!target || this.isDeleting()) return;

    this.isDeleting.set(true);
    this.grammarService
      .delete(target.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isDeleting.set(false)),
      )
      .subscribe({
        next: () => {
          this.deleteTarget.set(null);
          if (this.detailNote()?.id === target.id) {
            this.detailNote.set(null);
          }
          this.toastService.success('تم حذف القاعدة السياقية بنجاح.');
          if (this.notes().length === 1 && this.pageNumber() > 1) {
            this.pageNumber.update((p) => p - 1);
          }
          this.triggerSearch();
        },
        error: (error: unknown) => {
          this.toastService.error(parseHttpError(error).message);
        },
      });
  }

  protected cefrLabel(level: CefrLevel): string {
    return CEFR_LEVEL_LABELS[level] ?? '';
  }

  protected masteryLabel(note: GrammarNoteDto): string {
    if (note.isNeverReviewed) return 'جديدة · لم تُراجع';
    if (note.isMastered) return `متقَنة (${note.masteryScore}/5)`;
    return `الإتقان ${note.masteryScore}/5`;
  }

  protected masteryBadgeTone(note: GrammarNoteDto): BadgeTone {
    if (note.isNeverReviewed) return 'highlight';
    if (note.isMastered) return 'success';
    return 'neutral';
  }

  protected formatTimestamp(seconds: number): string {
    const safe = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  private loadSources(): void {
    this.sourcesService
      .getSources()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.sources.set(list),
        error: () => {
          // نترك القائمة فارغة بهدوء عند تعذّر جلب المصادر
        },
      });
  }

  private applyPagedResult(result: PagedResult<GrammarNoteDto>): void {
    this.hasLoadedOnce.set(true);
    this.notes.set(result.items);
    this.pageNumber.set(result.pageNumber);
    this.totalCount.set(result.totalCount);
    this.totalPages.set(result.totalPages);
    this.hasPreviousPage.set(result.hasPreviousPage);
    this.hasNextPage.set(result.hasNextPage);

    const openDetail = this.detailNote();
    if (openDetail) {
      const updated = result.items.find((n) => n.id === openDetail.id);
      if (updated) {
        this.detailNote.set(updated);
      }
    }
  }

  private updateNoteInState(updated: GrammarNoteDto): void {
    this.notes.update((list) =>
      list.map((item) => (item.id === updated.id ? updated : item)),
    );
    if (this.detailNote()?.id === updated.id) {
      this.detailNote.set(updated);
    }
  }
}