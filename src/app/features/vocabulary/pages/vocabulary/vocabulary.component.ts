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
  ENTRY_TYPE_LABELS,
  ENTRY_TYPE_OPTIONS,
  LanguageRegister,
  PART_OF_SPEECH_LABELS,
  PART_OF_SPEECH_OPTIONS,
  PartOfSpeech,
  REGISTER_LABELS,
  VocabularyEntryType,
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
import { VocabularyContextModalComponent } from '../../components/vocabulary-context-modal/vocabulary-context-modal.component';
import { VocabularyFormModalComponent } from '../../components/vocabulary-form-modal/vocabulary-form-modal.component';
import {
  VocabularyCardDto,
  VocabularyContextDto,
  VocabularyFilterParams,
} from '../../models/vocabulary.models';
import { VocabularyService } from '../../services/vocabulary.service';

const PAGE_SIZE = 12;

const MASTERY_SCORE_OPTIONS: readonly UiSelectOption<number>[] = [
  { value: 1, label: '1 — مبتدئ جداً' },
  { value: 2, label: '2 — قيد التعرّف' },
  { value: 3, label: '3 — مألوفة' },
  { value: 4, label: '4 — متقَنة' },
  { value: 5, label: '5 — راسخة تماماً' },
];

@Component({
  selector: 'app-vocabulary-page',
  imports: [
    ReactiveFormsModule,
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
    VocabularyFormModalComponent,
    VocabularyContextModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-6">
      <!-- ترويسة الصفحة -->
      <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="space-y-1">
          <h1 class="text-2xl font-bold text-stone-900 dark:text-stone-100">
            خزنة المفردات السياقية
          </h1>
          <p class="text-sm text-stone-600 dark:text-stone-300">
            ابحث في كلماتك وبطاقاتك الموحّدة، واستعرض معانيها وسياقاتها المتعددة حسب المصادر.
            @if (!isLoading() && totalCount() > 0) {
              <span class="ms-1 font-medium text-stone-800 tabular-nums dark:text-stone-200">
                ({{ totalCount() }} كلمة)
              </span>
            }
          </p>
        </div>

        <app-primary-button (pressed)="openCreateCardModal()">
          <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          <span>إضافة كلمة جديدة</span>
        </app-primary-button>
      </header>

      <!-- شريط البحث والفلاتر الذكية -->
      <app-card padding="sm">
        <form [formGroup]="filterForm" class="space-y-3" novalidate>
          <div class="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div class="md:col-span-6">
              <app-input
                formControlName="search"
                type="search"
                label="بحث ذكي في المفردات"
                dir="auto"
                placeholder="ابحث بالكلمة، المعنى، الجملة، أو الملاحظات..."
              />
            </div>

            <div class="md:col-span-4">
              <app-select
                formControlName="learningSourceId"
                label="المصدر التعليمي"
                placeholder="جميع المصادر"
                [allowEmpty]="true"
                [options]="sourceFilterOptions()"
              />
            </div>

            <div class="flex items-end gap-2 md:col-span-2">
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

          <!-- أزرار التصفية السريعة + فتح الفلاتر المتقدمة (Progressive Disclosure) -->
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
              class="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-teal-700 transition-colors duration-150 hover:bg-teal-50 cursor-pointer dark:text-teal-300 dark:hover:bg-teal-950"
              (click)="advancedFiltersOpen.set(!advancedFiltersOpen())"
            >
              <span>فلاتر متقدمة</span>
              @if (advancedFiltersCount() > 0) {
                <span class="rounded-full bg-teal-700 px-1.5 py-0.5 text-[11px] text-white tabular-nums dark:bg-teal-600">
                  {{ advancedFiltersCount() }}
                </span>
              }
            </button>
          </div>

          @if (advancedFiltersOpen()) {
            <div class="grid grid-cols-1 gap-3 border-t border-stone-200 pt-3 sm:grid-cols-2 lg:grid-cols-4 dark:border-stone-800">
              <app-select
                formControlName="partOfSpeech"
                label="القسم النحوي"
                placeholder="كل الأقسام"
                [allowEmpty]="true"
                [options]="partOfSpeechOptions"
              />

              <app-select
                formControlName="masteryScore"
                label="درجة الإتقان الدقيقة"
                placeholder="كل الدرجات"
                [allowEmpty]="true"
                [options]="masteryScoreOptions"
              />

              <app-select
                formControlName="cefrLevel"
                label="المستوى اللغوي (CEFR)"
                placeholder="كل المستويات"
                [allowEmpty]="true"
                [options]="cefrLevelOptions"
              />

              <app-select
                formControlName="entryType"
                label="نوع المدخل"
                placeholder="كل الأنواع"
                [allowEmpty]="true"
                [options]="entryTypeOptions"
              />
            </div>
          }
        </form>
      </app-card>

      <!-- حالة التحميل الهيكلي -->
      @if (isLoading() && !hasLoadedOnce()) {
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2" aria-busy="true" aria-label="جارٍ تحميل المفردات">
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
      } @else if (cards().length === 0) {
        @if (hasActiveFilters()) {
          <app-empty-state
            title="لا توجد كلمات مطابقة للفلاتر الحالية"
            description="جرّب تغيير عبارة البحث أو إزالة بعض الفلاتر لعرض جميع بطاقات خزنتك."
            actionLabel="مسح جميع الفلاتر"
            (actionClicked)="resetFilters()"
          />
        } @else {
          <app-empty-state
            title="خزنة المفردات فارغة حالياً"
            description="ابدأ بإضافة أول كلمة مع جملتها الأصلية ومصدرها، وستجمع البطاقة الموحدة كل معانيها وسياقاتها لاحقاً."
            actionLabel="أضف كلمتك الأولى"
            (actionClicked)="openCreateCardModal()"
          />
        }
      } @else {
        <!-- شبكة البطاقات الموحدة للمفردات -->
        <div
          class="grid grid-cols-1 gap-4 transition-opacity duration-150 md:grid-cols-2"
          [class.opacity-60]="isLoading()"
          [class.pointer-events-none]="isLoading()"
          [attr.aria-busy]="isLoading() ? 'true' : null"
        >
          @for (card of cards(); track card.id) {
            <app-card padding="md" [interactive]="true">
              <article class="flex h-full flex-col justify-between gap-4">
                <div class="space-y-3">
                  <!-- رأس البطاقة: الكلمة + النطق + المفضلة -->
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0 space-y-1">
                      <div class="flex flex-wrap items-baseline gap-2">
                        <h2 class="en-text text-xl font-bold text-stone-900 dark:text-stone-100">
                          {{ card.word }}
                        </h2>
                        @if (card.phoneticIpa) {
                          <span class="en-text text-sm text-stone-500 dark:text-stone-400">
                            {{ card.phoneticIpa }}
                          </span>
                        }
                      </div>

                      <div class="flex flex-wrap items-center gap-1.5">
                        <app-badge tone="primary">{{ cefrLabel(card.cefrLevel) }}</app-badge>
                        <app-badge tone="neutral">{{ entryTypeLabel(card.entryType) }}</app-badge>
                        <app-badge [tone]="masteryBadgeTone(card)">
                          {{ masteryLabel(card) }}
                        </app-badge>
                        @if (card.contexts.length > 1) {
                          <app-badge tone="grammar">
                            {{ card.contexts.length }} معانٍ / سياقات
                          </app-badge>
                        }
                      </div>
                    </div>

                    <div class="flex shrink-0 items-center gap-1">
                      @if (speechService.isSupported) {
                        <app-icon-button
                          ariaLabel="الاستماع لنطق الكلمة"
                          (pressed)="speakText(card.word)"
                        >
                          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" />
                          </svg>
                        </app-icon-button>
                      }

                      <app-icon-button
                        [ariaLabel]="card.isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'"
                        [active]="card.isFavorite"
                        [disabled]="togglingFavoriteId() === card.id"
                        (pressed)="toggleFavorite(card)"
                      >
                        <svg
                          class="size-5"
                          viewBox="0 0 24 24"
                          [attr.fill]="card.isFavorite ? 'currentColor' : 'none'"
                          stroke="currentColor"
                          stroke-width="1.75"
                          aria-hidden="true"
                        >
                          <path stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                        </svg>
                      </app-icon-button>
                    </div>
                  </div>

                  <!-- معاينة السياق الأول (والمعنى الثاني إن وُجد) -->
                  <div class="space-y-2.5">
                    @for (ctx of card.contexts.slice(0, 2); track ctx.id) {
                      <div class="space-y-1.5 rounded-xl border border-stone-200/80 bg-stone-50/80 p-3 dark:border-stone-800 dark:bg-stone-950/60">
                        <div class="flex flex-wrap items-center justify-between gap-1.5">
                          <p class="text-sm font-semibold text-stone-900 dark:text-stone-100">
                            {{ ctx.arabicTranslation }}
                          </p>
                          <div class="flex flex-wrap items-center gap-1">
                            <app-badge tone="neutral">{{ partOfSpeechShort(ctx.partOfSpeech) }}</app-badge>
                            <span class="text-xs text-stone-600 dark:text-stone-300" dir="auto">
                              {{ ctx.sourceTitle }}
                            </span>
                          </div>
                        </div>

                        <p class="en-text line-clamp-2 text-sm leading-relaxed text-stone-700 dark:text-stone-200">
                          {{ ctx.contextSentence }}
                        </p>

                        @if (ctx.isSourceDefaultVault && ctx.originalSourceTitle) {
                          <p class="text-xs text-amber-800 dark:text-amber-300">
                            منقول من المصدر الأصلي:
                            <bdi dir="auto" class="font-medium">{{ ctx.originalSourceTitle }}</bdi>
                          </p>
                        }
                      </div>
                    }

                    @if (card.contexts.length > 2) {
                      <p class="text-xs font-medium text-teal-700 dark:text-teal-300">
                        + {{ card.contexts.length - 2 }} سياق إضافي داخل تفاصيل البطاقة
                      </p>
                    }
                  </div>
                </div>

                <!-- تذييل البطاقة وإجراءاتها -->
                <div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3 dark:border-stone-800">
                  <div class="flex flex-wrap items-center gap-2">
                    <app-secondary-button size="sm" (pressed)="openDetailModal(card)">
                      عرض البطاقة
                    </app-secondary-button>

                    <app-secondary-button size="sm" (pressed)="openAddContextModal(card)">
                      + معنى / سياق
                    </app-secondary-button>
                  </div>

                  <div class="flex items-center gap-1">
                    <app-icon-button
                      ariaLabel="تعديل بطاقة الكلمة"
                      (pressed)="openEditCardModal(card)"
                    >
                      <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                      </svg>
                    </app-icon-button>

                    <app-icon-button
                      ariaLabel="حذف بطاقة الكلمة"
                      tone="danger"
                      (pressed)="openDeleteCardDialog(card)"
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

        <!-- الترقيم الصفحي (Pagination) -->
        @if (totalPages() > 1) {
          <nav
            aria-label="التنقل بين صفحات المفردات"
            class="flex flex-col items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 sm:flex-row dark:border-stone-800 dark:bg-stone-900"
          >
            <p class="text-sm text-stone-600 tabular-nums dark:text-stone-300">
              صفحة {{ pageNumber() }} من {{ totalPages() }} · إجمالي {{ totalCount() }} كلمة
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
    <!-- نافذة عرض البطاقة الموحدة بكامل معانيها وسياقاتها وملاحظاتها -->
    <!-- ========================================================= -->
    <app-modal
      [open]="detailCard() !== null"
      [title]="detailCard()?.word ?? ''"
      [description]="detailCard()?.phoneticIpa ?? ''"
      size="lg"
      (closed)="detailCard.set(null)"
    >
      @if (detailCard(); as card) {
        <div class="space-y-5">
          <!-- شريط الشارات والإجراءات السريعة داخل التفاصيل -->
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-1.5">
              <app-badge tone="primary">{{ cefrLabel(card.cefrLevel) }}</app-badge>
              <app-badge tone="neutral">{{ entryTypeLabel(card.entryType) }}</app-badge>
              <app-badge [tone]="masteryBadgeTone(card)">{{ masteryLabel(card) }}</app-badge>
              <app-badge tone="neutral">
                التكرارات: {{ card.repetitionCount }} · الفاصل: {{ card.intervalDays }} يوم
              </app-badge>
            </div>

            <div class="flex items-center gap-1.5">
              @if (speechService.isSupported) {
                <app-secondary-button size="sm" (pressed)="speakText(card.word)">
                  نطق الكلمة
                </app-secondary-button>
              }
              <app-secondary-button size="sm" (pressed)="openEditCardModal(card)">
                تعديل البطاقة
              </app-secondary-button>
            </div>
          </div>

          <!-- المعاني والسياقات المتعددة -->
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-base font-semibold text-stone-900 dark:text-stone-100">
                المعاني والسياقات ({{ card.contexts.length }})
              </h3>
              <app-primary-button size="sm" (pressed)="openAddContextModal(card)">
                + إضافة معنى وسياق
              </app-primary-button>
            </div>

            <div class="space-y-3">
              @for (ctx of card.contexts; track ctx.id) {
                <div class="space-y-2.5 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 dark:border-stone-800 dark:bg-stone-950/60">
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div class="space-y-1">
                      <p class="text-base font-bold text-stone-900 dark:text-stone-100">
                        {{ ctx.arabicTranslation }}
                      </p>
                      <div class="flex flex-wrap items-center gap-1.5">
                        <app-badge tone="neutral">{{ partOfSpeechLabel(ctx.partOfSpeech) }}</app-badge>
                        <app-badge tone="neutral">{{ registerLabel(ctx.register) }}</app-badge>
                        <app-badge tone="primary">
                          <bdi dir="auto">{{ ctx.sourceTitle }}</bdi>
                        </app-badge>
                        @if (ctx.pageNumber !== null) {
                          <app-badge tone="neutral">ص {{ ctx.pageNumber }}</app-badge>
                        }
                        @if (ctx.audioTimestampSeconds !== null) {
                          <app-badge tone="neutral">{{ formatTimestamp(ctx.audioTimestampSeconds) }}</app-badge>
                        }
                      </div>
                    </div>

                    <div class="flex items-center gap-1">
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

                      <app-icon-button
                        ariaLabel="تعديل السياق"
                        (pressed)="openEditContextModal(card, ctx)"
                      >
                        <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                        </svg>
                      </app-icon-button>

                      <!-- منع حذف آخر سياق متبقٍ للبطاقة وفق قاعدة الباك إند -->
                      <app-icon-button
                        ariaLabel="حذف السياق"
                        tone="danger"
                        [disabled]="card.contexts.length <= 1"
                        (pressed)="openDeleteContextDialog(card, ctx)"
                      >
                        <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                        </svg>
                      </app-icon-button>
                    </div>
                  </div>

                  @if (ctx.isSourceDefaultVault && ctx.originalSourceTitle) {
                    <p class="text-xs text-amber-800 dark:text-amber-300">
                      لقطة المصدر الأصلي قبل النقل إلى الخزنة العامة:
                      <strong class="font-semibold" dir="auto">{{ ctx.originalSourceTitle }}</strong>
                    </p>
                  }

                  <blockquote class="en-text rounded-xl border-s-2 border-teal-600 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-stone-800 dark:border-teal-400 dark:bg-stone-900 dark:text-stone-100">
                    {{ ctx.contextSentence }}
                  </blockquote>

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
          </div>

          <!-- الملاحظات اللغوية والشخصية (منفصلة بوضوح وفق العقد) -->
          @if (
            card.collocations ||
            card.synonyms ||
            card.wordFamily ||
            card.usageNote ||
            card.personalNotes
          ) {
            <div class="space-y-3 rounded-2xl border border-stone-200 p-4 dark:border-stone-800">
              <h3 class="text-sm font-semibold text-stone-900 dark:text-stone-100">
                الإثراء اللغوي والملاحظات
              </h3>

              <dl class="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                @if (card.collocations) {
                  <div>
                    <dt class="text-xs font-semibold text-stone-500 dark:text-stone-400">المتلازمات اللفظية</dt>
                    <dd class="en-text mt-0.5 text-stone-800 dark:text-stone-200">{{ card.collocations }}</dd>
                  </div>
                }
                @if (card.synonyms) {
                  <div>
                    <dt class="text-xs font-semibold text-stone-500 dark:text-stone-400">المرادفات</dt>
                    <dd class="en-text mt-0.5 text-stone-800 dark:text-stone-200">{{ card.synonyms }}</dd>
                  </div>
                }
                @if (card.wordFamily) {
                  <div>
                    <dt class="text-xs font-semibold text-stone-500 dark:text-stone-400">عائلة الكلمة</dt>
                    <dd class="en-text mt-0.5 text-stone-800 dark:text-stone-200">{{ card.wordFamily }}</dd>
                  </div>
                }
              </dl>

              @if (card.usageNote) {
                <div class="rounded-xl bg-teal-50/70 p-3 text-sm dark:bg-teal-950/50">
                  <p class="text-xs font-semibold text-teal-800 dark:text-teal-200">ملاحظة الاستخدام اللغوي</p>
                  <p class="mt-1 leading-relaxed text-stone-800 dark:text-stone-200" dir="auto">
                    {{ card.usageNote }}
                  </p>
                </div>
              }

              @if (card.personalNotes) {
                <div class="rounded-xl bg-stone-50 p-3 text-sm dark:bg-stone-950/70">
                  <p class="text-xs font-semibold text-stone-600 dark:text-stone-300">ملاحظاتك الشخصية</p>
                  <p class="mt-1 leading-relaxed text-stone-800 dark:text-stone-200" dir="auto">
                    {{ card.personalNotes }}
                  </p>
                </div>
              }
            </div>
          }

          @if (card.recordings.length > 0) {
            <div class="rounded-2xl border border-stone-200 p-4 dark:border-stone-800">
              <p class="text-sm font-semibold text-stone-900 dark:text-stone-100">
                التسجيلات الصوتية المرتبطة ({{ card.recordings.length }})
              </p>
              <p class="mt-1 text-xs text-stone-600 dark:text-stone-300">
                يمكنك الاستماع إليها وإدارتها من قسم مختبر النطق.
              </p>
            </div>
          }
        </div>
      }

      <div modalFooter class="flex justify-end">
        <app-secondary-button (pressed)="detailCard.set(null)">
          إغلاق
        </app-secondary-button>
      </div>
    </app-modal>

    <!-- نافذة إضافة / تعديل بطاقة الكلمة -->
    <app-vocabulary-form-modal
      [open]="cardModalOpen()"
      [card]="editingCard()"
      [sources]="sources()"
      [preselectedSourceId]="filterForm.controls.learningSourceId.value"
      (closed)="closeCardModal()"
      (saved)="onCardSaved($event)"
      (serverVersionLoaded)="onCardSyncedFromServer($event)"
      (viewExistingWord)="onDuplicateViewExisting($event)"
      (addContextToExistingWord)="onDuplicateAddContext($event)"
    />

    <!-- نافذة إضافة / تعديل سياق تحت البطاقة -->
    <app-vocabulary-context-modal
      [open]="contextModalOpen()"
      [vocabularyCard]="contextTargetCard()"
      [context]="editingContext()"
      [sources]="sources()"
      (closed)="closeContextModal()"
      (saved)="onContextSaved($event)"
      (serverCardLoaded)="onCardSyncedFromServer($event)"
    />

    <!-- تأكيد حذف بطاقة الكلمة -->
    <app-confirmation-dialog
      [open]="deleteCardTarget() !== null"
      title="حذف بطاقة الكلمة"
      [message]="deleteCardMessage()"
      confirmLabel="حذف البطاقة نهائياً"
      cancelLabel="تراجع"
      confirmVariant="danger"
      [loading]="isDeletingCard()"
      (confirmed)="confirmDeleteCard()"
      (cancelled)="deleteCardTarget.set(null)"
    />

    <!-- تأكيد حذف سياق محدد -->
    <app-confirmation-dialog
      [open]="deleteContextTarget() !== null"
      title="حذف السياق والمعنى"
      [message]="deleteContextMessage()"
      confirmLabel="حذف السياق"
      cancelLabel="تراجع"
      confirmVariant="danger"
      [loading]="isDeletingContext()"
      (confirmed)="confirmDeleteContext()"
      (cancelled)="deleteContextTarget.set(null)"
    />
  `,
})
export class VocabularyPageComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly vocabularyService = inject(VocabularyService);
  private readonly sourcesService = inject(SourcesService);
  protected readonly speechService = inject(SpeechService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly partOfSpeechOptions = PART_OF_SPEECH_OPTIONS;
  protected readonly cefrLevelOptions = CEFR_LEVEL_OPTIONS;
  protected readonly entryTypeOptions = ENTRY_TYPE_OPTIONS;
  protected readonly masteryScoreOptions = MASTERY_SCORE_OPTIONS;

  // المصادر للفلترة وللنوافذ
  protected readonly sources = signal<readonly SourceDto[]>([]);

  // حالة النتائج والترقيم الصفحي
  protected readonly cards = signal<readonly VocabularyCardDto[]>([]);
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
  protected readonly detailCard = signal<VocabularyCardDto | null>(null);
  protected readonly cardModalOpen = signal<boolean>(false);
  protected readonly editingCard = signal<VocabularyCardDto | null>(null);

  protected readonly contextModalOpen = signal<boolean>(false);
  protected readonly contextTargetCard = signal<VocabularyCardDto | null>(null);
  protected readonly editingContext = signal<VocabularyContextDto | null>(null);

  // نوافذ تأكيد الحذف
  protected readonly deleteCardTarget = signal<VocabularyCardDto | null>(null);
  protected readonly isDeletingCard = signal<boolean>(false);

  protected readonly deleteContextTarget = signal<{
    card: VocabularyCardDto;
    context: VocabularyContextDto;
  } | null>(null);
  protected readonly isDeletingContext = signal<boolean>(false);

  protected readonly filterForm = this.fb.group({
    search: this.fb.nonNullable.control<string>(''),
    learningSourceId: this.fb.control<EntityId | null>(null),
    partOfSpeech: this.fb.control<PartOfSpeech | null>(null),
    masteryScore: this.fb.control<number | null>(null),
    cefrLevel: this.fb.control<CefrLevel | null>(null),
    entryType: this.fb.control<VocabularyEntryType | null>(null),
  });
  private readonly filterRevision = signal<number>(0);

  private readonly searchTrigger$ = new Subject<VocabularyFilterParams>();
  private requestSeq = 0;

  protected readonly sourceFilterOptions = computed<readonly UiSelectOption<EntityId>[]>(() =>
    this.sources().map((s) => ({
      value: s.id,
      label: s.isDefaultVault ? `${s.title} (الخزنة العامة)` : s.title,
    })),
  );

  protected readonly advancedFiltersCount = computed(() => {
    this.filterRevision();
    const raw = this.filterForm.getRawValue();
    return [raw.partOfSpeech, raw.masteryScore, raw.cefrLevel, raw.entryType].filter(
      (v) => v !== null,
    ).length;
  });

  protected readonly hasActiveFilters = computed(() => {
    this.filterRevision();
    const raw = this.filterForm.getRawValue();
    return Boolean(
      raw.search.trim() ||
        raw.learningSourceId !== null ||
        raw.partOfSpeech !== null ||
        raw.masteryScore !== null ||
        raw.cefrLevel !== null ||
        raw.entryType !== null ||
        this.neverReviewedOnly() ||
        this.masteredOnly() ||
        this.favoritesOnly(),
    );
  });

  protected readonly deleteCardMessage = computed(() => {
    const target = this.deleteCardTarget();
    if (!target) return '';
    return `سيتم حذف بطاقة الكلمة «${target.word}» وجميع سياقاتها (${target.contexts.length}) وسجل مراجعاتها نهائياً، مع الاحتفاظ بتسجيلاتها الصوتية دون حذفها.`;
  });

  protected readonly deleteContextMessage = computed(() => {
    const target = this.deleteContextTarget();
    if (!target) return '';
    return `هل تريد حذف المعنى «${target.context.arabicTranslation}» من بطاقة «${target.card.word}»؟`;
  });

  constructor() {
    this.searchTrigger$
      .pipe(
        switchMap((params) => {
          const seq = ++this.requestSeq;
          this.isLoading.set(true);
          this.loadError.set(null);

          return this.vocabularyService.search(params).pipe(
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

    const instantFilterControls = [
      this.filterForm.controls.learningSourceId,
      this.filterForm.controls.partOfSpeech,
      this.filterForm.controls.masteryScore,
      this.filterForm.controls.cefrLevel,
      this.filterForm.controls.entryType,
    ];

    for (const control of instantFilterControls) {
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
      learningSourceId: raw.learningSourceId,
      partOfSpeech: raw.partOfSpeech,
      masteryScore: raw.masteryScore,
      cefrLevel: raw.cefrLevel,
      entryType: raw.entryType,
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
        learningSourceId: null,
        partOfSpeech: null,
        masteryScore: null,
        cefrLevel: null,
        entryType: null,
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
      ? `${base} border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-400 dark:bg-teal-950 dark:text-teal-200`
      : `${base} border-stone-200 bg-white text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800`;
  }

  protected speakText(text: string): void {
    const spoken = this.speechService.speak(text);
    if (!spoken) {
      this.toastService.info('النطق الصوتي غير متاح في هذا المتصفح حالياً.');
    }
  }

  protected toggleFavorite(card: VocabularyCardDto): void {
    if (this.togglingFavoriteId() !== null) return;
    this.togglingFavoriteId.set(card.id);

    this.vocabularyService
      .toggleFavorite(card.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.togglingFavoriteId.set(null)),
      )
      .subscribe({
        next: (isFavorite) => {
          this.updateCardInState({ ...card, isFavorite });
          if (this.favoritesOnly() && !isFavorite) {
            this.triggerSearch();
          }
        },
        error: (error: unknown) => {
          this.toastService.error(parseHttpError(error).message);
        },
      });
  }

  protected openDetailModal(card: VocabularyCardDto): void {
    this.detailCard.set(card);
  }

  protected openCreateCardModal(): void {
    this.editingCard.set(null);
    this.cardModalOpen.set(true);
  }

  protected openEditCardModal(card: VocabularyCardDto): void {
    this.editingCard.set(card);
    this.cardModalOpen.set(true);
  }

  protected closeCardModal(): void {
    this.cardModalOpen.set(false);
    this.editingCard.set(null);
  }

  protected onCardSaved(savedCard: VocabularyCardDto): void {
    const wasEdit = this.editingCard() !== null;
    this.closeCardModal();

    if (wasEdit) {
      this.updateCardInState(savedCard);
      return;
    }

    this.pageNumber.set(1);
    this.triggerSearch();
  }

  protected onCardSyncedFromServer(serverCard: VocabularyCardDto): void {
    this.updateCardInState(serverCard);
  }

  protected onDuplicateViewExisting(existing: VocabularyCardDto): void {
    this.closeCardModal();
    this.detailCard.set(existing);
  }

  protected onDuplicateAddContext(existing: VocabularyCardDto): void {
    this.closeCardModal();
    this.openAddContextModal(existing);
  }

  protected openAddContextModal(card: VocabularyCardDto): void {
    this.contextTargetCard.set(card);
    this.editingContext.set(null);
    this.contextModalOpen.set(true);
  }

  protected openEditContextModal(card: VocabularyCardDto, context: VocabularyContextDto): void {
    this.contextTargetCard.set(card);
    this.editingContext.set(context);
    this.contextModalOpen.set(true);
  }

  protected closeContextModal(): void {
    this.contextModalOpen.set(false);
    this.contextTargetCard.set(null);
    this.editingContext.set(null);
  }

  protected onContextSaved(event: {
    vocabularyId: EntityId;
    context: VocabularyContextDto;
  }): void {
    this.closeContextModal();
    this.refreshSingleCard(event.vocabularyId);
  }

  protected openDeleteCardDialog(card: VocabularyCardDto): void {
    this.deleteCardTarget.set(card);
  }

  protected confirmDeleteCard(): void {
    const target = this.deleteCardTarget();
    if (!target || this.isDeletingCard()) return;

    this.isDeletingCard.set(true);
    this.vocabularyService
      .delete(target.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isDeletingCard.set(false)),
      )
      .subscribe({
        next: () => {
          this.deleteCardTarget.set(null);
          if (this.detailCard()?.id === target.id) {
            this.detailCard.set(null);
          }
          this.toastService.success('تم حذف بطاقة الكلمة بنجاح.');
          if (this.cards().length === 1 && this.pageNumber() > 1) {
            this.pageNumber.update((p) => p - 1);
          }
          this.triggerSearch();
        },
        error: (error: unknown) => {
          this.toastService.error(parseHttpError(error).message);
        },
      });
  }

  protected openDeleteContextDialog(card: VocabularyCardDto, context: VocabularyContextDto): void {
    if (card.contexts.length <= 1) {
      this.toastService.warning('لا يمكن حذف آخر سياق متبقٍ للبطاقة.');
      return;
    }
    this.deleteContextTarget.set({ card, context });
  }

  protected confirmDeleteContext(): void {
    const target = this.deleteContextTarget();
    if (!target || this.isDeletingContext()) return;

    this.isDeletingContext.set(true);
    this.vocabularyService
      .deleteContext(target.card.id, target.context.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isDeletingContext.set(false)),
      )
      .subscribe({
        next: () => {
          this.deleteContextTarget.set(null);
          this.toastService.success('تم حذف السياق بنجاح.');
          this.refreshSingleCard(target.card.id);
        },
        error: (error: unknown) => {
          this.toastService.error(parseHttpError(error).message);
        },
      });
  }

  protected cefrLabel(level: CefrLevel): string {
    return CEFR_LEVEL_LABELS[level] ?? '';
  }

  protected entryTypeLabel(type: VocabularyEntryType): string {
    return ENTRY_TYPE_LABELS[type] ?? '';
  }

  protected partOfSpeechLabel(pos: PartOfSpeech): string {
    return PART_OF_SPEECH_LABELS[pos] ?? '';
  }

  protected partOfSpeechShort(pos: PartOfSpeech): string {
    const full = PART_OF_SPEECH_LABELS[pos] ?? '';
    return full.split('(')[0].trim() || full;
  }

  protected registerLabel(register: LanguageRegister): string {
    return REGISTER_LABELS[register] ?? '';
  }

  protected masteryLabel(card: VocabularyCardDto): string {
    if (card.isNeverReviewed) return 'جديدة · لم تُراجع';
    if (card.isMastered) return `متقَنة (${card.masteryScore}/5)`;
    return `الإتقان ${card.masteryScore}/5`;
  }

  protected masteryBadgeTone(card: VocabularyCardDto): BadgeTone {
    if (card.isNeverReviewed) return 'highlight';
    if (card.isMastered) return 'success';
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
          // نترك القائمة فارغة بهدوء إذا تعذر جلب المصادر ونحاول مجدداً لاحقاً
        },
      });
  }

  private applyPagedResult(result: PagedResult<VocabularyCardDto>): void {
    this.hasLoadedOnce.set(true);
    this.cards.set(result.items);
    this.pageNumber.set(result.pageNumber);
    this.totalCount.set(result.totalCount);
    this.totalPages.set(result.totalPages);
    this.hasPreviousPage.set(result.hasPreviousPage);
    this.hasNextPage.set(result.hasNextPage);

    const openDetail = this.detailCard();
    if (openDetail) {
      const updated = result.items.find((c) => c.id === openDetail.id);
      if (updated) {
        this.detailCard.set(updated);
      }
    }
  }

  private updateCardInState(updated: VocabularyCardDto): void {
    this.cards.update((list) =>
      list.map((item) => (item.id === updated.id ? updated : item)),
    );
    if (this.detailCard()?.id === updated.id) {
      this.detailCard.set(updated);
    }
  }

  private refreshSingleCard(id: EntityId): void {
    this.vocabularyService
      .getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (freshCard) => this.updateCardInState(freshCard),
        error: () => this.triggerSearch(),
      });
  }
}