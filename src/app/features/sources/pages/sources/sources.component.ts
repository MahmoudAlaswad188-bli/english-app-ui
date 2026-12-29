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
import {
  CEFR_LEVEL_LABELS,
  CefrLevel,
  SOURCE_STATUS_LABELS,
  SOURCE_STATUS_OPTIONS,
  SOURCE_TYPE_LABELS,
  SOURCE_TYPE_OPTIONS,
  SourceDeleteMode,
  SourceStatus,
  SourceType,
} from '../../../../core/models/enums';
import { ToastService } from '../../../../core/services/toast.service';
import { BadgeTone, UiBadgeComponent } from '../../../../shared/components/ui-badge/ui-badge.component';
import { UiCardComponent } from '../../../../shared/components/ui-card/ui-card.component';
import { UiConfirmationDialogComponent } from '../../../../shared/components/ui-confirmation-dialog/ui-confirmation-dialog.component';
import { UiEmptyStateComponent } from '../../../../shared/components/ui-empty-state/ui-empty-state.component';
import { UiIconButtonComponent } from '../../../../shared/components/ui-icon-button/ui-icon-button.component';
import { UiInputComponent } from '../../../../shared/components/ui-input/ui-input.component';
import { UiModalComponent } from '../../../../shared/components/ui-modal/ui-modal.component';
import { UiPrimaryButtonComponent } from '../../../../shared/components/ui-primary-button/ui-primary-button.component';
import { UiProgressBarComponent } from '../../../../shared/components/ui-progress-bar/ui-progress-bar.component';
import { UiSecondaryButtonComponent } from '../../../../shared/components/ui-secondary-button/ui-secondary-button.component';
import { UiSelectComponent } from '../../../../shared/components/ui-select/ui-select.component';
import { UiSkeletonComponent } from '../../../../shared/components/ui-skeleton/ui-skeleton.component';
import { SourceFormModalComponent } from '../../components/source-form-modal/source-form-modal.component';
import {
  CloneSourceResultDto,
  PublicSourceDto,
  SourceDto,
  SourcesFilterParams,
  UpdateSourceProgressRequestDto,
} from '../../models/sources.models';
import { SourcesService } from '../../services/sources.service';

type SourcesTab = 'personal' | 'public';

function optionalIntegerValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return Number.isInteger(Number(value)) ? null : { notInteger: true };
}

@Component({
  selector: 'app-sources-page',
  imports: [
    ReactiveFormsModule,
    UiCardComponent,
    UiBadgeComponent,
    UiProgressBarComponent,
    UiPrimaryButtonComponent,
    UiSecondaryButtonComponent,
    UiIconButtonComponent,
    UiInputComponent,
    UiSelectComponent,
    UiEmptyStateComponent,
    UiSkeletonComponent,
    UiModalComponent,
    UiConfirmationDialogComponent,
    SourceFormModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-6">
      <!-- ترويسة الصفحة والإجراء الرئيسي -->
      <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="space-y-1">
          <h1 class="text-2xl font-bold text-stone-900 dark:text-stone-100">
            المصادر والمكتبة العامة
          </h1>
          <p class="text-sm text-stone-600 dark:text-stone-300">
            نظّم كتبك ورواياتك وحلقات البودكاست، أو استنسخ مصادر جاهزة من المكتبة العامة بدمج ذكي.
          </p>
        </div>

        <app-primary-button (pressed)="openCreateModal()">
          <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          <span>إضافة مصدر جديد</span>
        </app-primary-button>
      </header>

      <!-- التبديل بين المصادر الشخصية والمكتبة العامة -->
      <div
        role="tablist"
        aria-label="أقسام المصادر"
        class="inline-flex w-full rounded-2xl border border-stone-200 bg-white p-1 sm:w-auto dark:border-stone-800 dark:bg-stone-900"
      >
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeTab() === 'personal'"
          [class]="tabButtonClasses('personal')"
          (click)="switchTab('personal')"
        >
          مصادري الشخصية
          @if (personalLoaded()) {
            <span class="ms-1.5 rounded-full bg-stone-100 px-2 py-0.5 text-xs tabular-nums text-stone-700 dark:bg-stone-800 dark:text-stone-200">
              {{ personalSources().length }}
            </span>
          }
        </button>

        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeTab() === 'public'"
          [class]="tabButtonClasses('public')"
          (click)="switchTab('public')"
        >
          المكتبة العامة
          @if (publicLoaded()) {
            <span class="ms-1.5 rounded-full bg-stone-100 px-2 py-0.5 text-xs tabular-nums text-stone-700 dark:bg-stone-800 dark:text-stone-200">
              {{ publicSources().length }}
            </span>
          }
        </button>
      </div>

      <!-- بطاقة ملخص نتيجة الاستنساخ الذكي (Smart Merge) بعد نسخ مصدر عام -->
      @if (lastCloneSummary(); as summary) {
        <div
          role="status"
          class="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 sm:flex-row sm:items-start sm:justify-between dark:border-emerald-900 dark:bg-emerald-950/60"
        >
          <div class="space-y-1.5 text-sm">
            <p class="font-semibold text-emerald-900 dark:text-emerald-100">
              تم استنساخ «<bdi dir="auto">{{ summary.clonedSource.title }}</bdi>» إلى مكتبتك بنجاح
            </p>
            <p class="leading-relaxed text-emerald-800 dark:text-emerald-200">
              أُضيفت
              <strong class="font-semibold tabular-nums">{{ summary.createdWordsCount }}</strong>
              كلمة جديدة، ودُمج سياق
              <strong class="font-semibold tabular-nums">{{ summary.mergedExistingWordsCount }}</strong>
              كلمة موجودة مسبقاً بذكاء (Smart Merge)، بإجمالي
              <strong class="font-semibold tabular-nums">{{ summary.clonedContextsCount }}</strong>
              سياق و
              <strong class="font-semibold tabular-nums">{{ summary.clonedGrammarNotesCount }}</strong>
              قاعدة نحوية.
            </p>
          </div>

          <app-icon-button
            ariaLabel="إخفاء ملخص الاستنساخ"
            (pressed)="lastCloneSummary.set(null)"
          >
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </app-icon-button>
        </div>
      }

      <!-- ========================================================= -->
      <!-- التبويب 1: المصادر الشخصية -->
      <!-- ========================================================= -->
      @if (activeTab() === 'personal') {
        <!-- شريط البحث والفلترة -->
        <app-card padding="sm">
          <form [formGroup]="filterForm" class="grid grid-cols-1 gap-3 md:grid-cols-12" novalidate>
            <div class="md:col-span-5">
              <app-input
                formControlName="search"
                type="search"
                label="بحث في المصادر"
                dir="auto"
                placeholder="ابحث بالعنوان أو المؤلف..."
              />
            </div>

            <div class="md:col-span-3">
              <app-select
                formControlName="type"
                label="نوع المصدر"
                placeholder="كل الأنواع"
                [allowEmpty]="true"
                [options]="sourceTypeOptions"
              />
            </div>

            <div class="md:col-span-3">
              <app-select
                formControlName="status"
                label="حالة الدراسة"
                placeholder="كل الحالات"
                [allowEmpty]="true"
                [options]="sourceStatusOptions"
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
          </form>
        </app-card>

        @if (isLoadingPersonal() && !personalLoaded()) {
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="جارٍ تحميل المصادر">
            <app-skeleton variant="card" />
            <app-skeleton variant="card" />
            <app-skeleton variant="card" />
          </div>
        } @else if (personalError()) {
          <app-card padding="lg">
            <div role="alert" class="flex flex-col items-center gap-4 py-4 text-center">
              <p class="text-sm text-rose-700 dark:text-rose-200">{{ personalError() }}</p>
              <app-primary-button (pressed)="triggerPersonalLoad()">
                إعادة المحاولة
              </app-primary-button>
            </div>
          </app-card>
        } @else if (personalSources().length === 0) {
          @if (hasActiveFilters()) {
            <app-empty-state
              title="لا توجد مصادر مطابقة للبحث"
              description="جرّب تعديل كلمة البحث أو إزالة بعض الفلاتر لعرض جميع مصادرك."
              actionLabel="مسح الفلاتر"
              (actionClicked)="resetFilters()"
            />
          } @else {
            <app-empty-state
              title="لم تضف أي مصادر بعد"
              description="أضف روايتك أو كتابك أو بودكاستك المفضل لتنظيم كلماتك وقواعدك حسب مصدرها."
              actionLabel="أضف مصدرك الأول"
              (actionClicked)="openCreateModal()"
            />
          }
        } @else {
          <div
            class="grid grid-cols-1 gap-4 transition-opacity duration-150 md:grid-cols-2 xl:grid-cols-3"
            [class.opacity-60]="isLoadingPersonal()"
            [class.pointer-events-none]="isLoadingPersonal()"
            [attr.aria-busy]="isLoadingPersonal() ? 'true' : null"
          >
            @for (source of personalSources(); track source.id) {
              <app-card padding="none" [interactive]="true">
                <article class="flex h-full flex-col overflow-hidden rounded-2xl">
                  <!-- شريط علوي رفيع يحمل لون الغلاف إن وُجد دون تلوين البطاقة بالكامل -->
                  @if (source.coverColorHex) {
                    <div
                      class="h-1.5 w-full"
                      [style.backgroundColor]="source.coverColorHex"
                      aria-hidden="true"
                    ></div>
                  }

                  <div class="flex flex-1 flex-col justify-between gap-4 p-5">
                    <div class="space-y-3">
                      <!-- الشارات العلوية -->
                      <div class="flex flex-wrap items-center gap-1.5">
                        @if (source.isDefaultVault) {
                          <app-badge tone="primary">الخزنة العامة (افتراضي)</app-badge>
                        } @else {
                          <app-badge tone="neutral">{{ sourceTypeLabel(source.type) }}</app-badge>
                          <app-badge tone="neutral">{{ cefrLabel(source.targetLevel) }}</app-badge>
                          <app-badge [tone]="statusBadgeTone(source.status)">
                            {{ sourceStatusLabel(source.status) }}
                          </app-badge>
                        }

                        @if (source.isPublicCatalog) {
                          <app-badge tone="grammar">منشور في المكتبة</app-badge>
                        }
                      </div>

                      <!-- العنوان والمؤلف -->
                      <div class="space-y-1">
                        <h2
                          class="line-clamp-2 text-lg font-semibold leading-snug text-stone-900 dark:text-stone-100"
                          dir="auto"
                        >
                          {{ source.title }}
                        </h2>

                        @if (source.authorOrCreator || source.publisher) {
                          <p class="truncate text-sm text-stone-600 dark:text-stone-300" dir="auto">
                            {{ source.authorOrCreator }}
                            @if (source.authorOrCreator && source.publisher) {
                              <span class="mx-1 text-stone-400">·</span>
                            }
                            {{ source.publisher }}
                          </p>
                        } @else if (source.isDefaultVault) {
                          <p class="text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                            تحفظ الكلمات والقواعد العامة والمنقولة من المصادر المحذوفة مع توثيق اسم مصدرها الأصلي.
                          </p>
                        }
                      </div>

                      <!-- شريط تقدّم القراءة أو الاستماع إن توفّر -->
                      @if (!source.isDefaultVault && hasTrackableProgress(source)) {
                        <app-progress-bar
                          [label]="progressLabel(source)"
                          [value]="progressValue(source)"
                          [max]="progressMax(source)"
                          [valueText]="progressValueText(source)"
                          [tone]="source.status === SourceStatus.Completed ? 'success' : 'primary'"
                        />
                      }

                      <!-- إحصائيات المصدر -->
                      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600 dark:text-stone-300">
                        <span class="tabular-nums">{{ source.uniqueWordsCount }} كلمة فريدة</span>
                        <span class="tabular-nums">{{ source.contextsCount }} سياق</span>
                        <span class="tabular-nums">{{ source.grammarNotesCount }} قاعدة</span>
                      </div>
                    </div>

                    <!-- إجراءات البطاقة (تُخفى أزرار التعديل والتقدم والحذف عن الخزنة العامة) -->
                    <div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3 dark:border-stone-800">
                      @if (source.isDefaultVault) {
                        <span class="text-xs font-medium text-stone-500 dark:text-stone-400">
                          مصدر نظام محمي
                        </span>
                      } @else {
                        <app-secondary-button
                          size="sm"
                          (pressed)="openProgressModal(source)"
                        >
                          تحديث التقدّم
                        </app-secondary-button>

                        <div class="flex items-center gap-1">
                          @if (source.sourceUrl) {
                            <a
                              [href]="source.sourceUrl"
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="فتح رابط المصدر"
                              title="فتح رابط المصدر"
                              class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-stone-600 transition-colors duration-150 hover:bg-stone-100 hover:text-stone-900 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-stone-100"
                            >
                              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                              </svg>
                            </a>
                          }

                          <app-icon-button
                            ariaLabel="تعديل المصدر"
                            (pressed)="openEditModal(source)"
                          >
                            <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                              <path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                            </svg>
                          </app-icon-button>

                          <app-icon-button
                            ariaLabel="حذف المصدر"
                            tone="danger"
                            (pressed)="openDeleteDialog(source)"
                          >
                            <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                              <path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                            </svg>
                          </app-icon-button>
                        </div>
                      }
                    </div>
                  </div>
                </article>
              </app-card>
            }
          </div>
        }
      }

      <!-- ========================================================= -->
      <!-- التبويب 2: المكتبة العامة والاستنساخ الذكي -->
      <!-- ========================================================= -->
      @if (activeTab() === 'public') {
        @if (isLoadingPublic()) {
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="جارٍ تحميل المكتبة العامة">
            <app-skeleton variant="card" />
            <app-skeleton variant="card" />
            <app-skeleton variant="card" />
          </div>
        } @else if (publicError()) {
          <app-card padding="lg">
            <div role="alert" class="flex flex-col items-center gap-4 py-4 text-center">
              <p class="text-sm text-rose-700 dark:text-rose-200">{{ publicError() }}</p>
              <app-primary-button (pressed)="loadPublicSources()">
                إعادة المحاولة
              </app-primary-button>
            </div>
          </app-card>
        } @else if (publicSources().length === 0) {
          <app-empty-state
            title="المكتبة العامة فارغة حالياً"
            description="ستظهر هنا المصادر المختارة والمنشورة للجميع فور توفرها."
          />
        } @else {
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            @for (item of publicSources(); track item.id) {
              <app-card padding="none" [interactive]="true">
                <article class="flex h-full flex-col overflow-hidden rounded-2xl">
                  @if (item.coverColorHex) {
                    <div
                      class="h-1.5 w-full"
                      [style.backgroundColor]="item.coverColorHex"
                      aria-hidden="true"
                    ></div>
                  }

                  <div class="flex flex-1 flex-col justify-between gap-4 p-5">
                    <div class="space-y-3">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <app-badge tone="neutral">{{ sourceTypeLabel(item.type) }}</app-badge>
                        <app-badge tone="primary">{{ cefrLabel(item.targetLevel) }}</app-badge>
                        @if (item.isAlreadyClonedByCurrentUser) {
                          <app-badge tone="success">مُضاف إلى مكتبتك</app-badge>
                        }
                      </div>

                      <div class="space-y-1">
                        <h2
                          class="line-clamp-2 text-lg font-semibold leading-snug text-stone-900 dark:text-stone-100"
                          dir="auto"
                        >
                          {{ item.title }}
                        </h2>

                        @if (item.authorOrCreator || item.publisher) {
                          <p class="truncate text-sm text-stone-600 dark:text-stone-300" dir="auto">
                            {{ item.authorOrCreator }}
                            @if (item.authorOrCreator && item.publisher) {
                              <span class="mx-1 text-stone-400">·</span>
                            }
                            {{ item.publisher }}
                          </p>
                        }
                      </div>

                      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600 dark:text-stone-300">
                        <span class="tabular-nums">{{ item.uniqueWordsCount }} كلمة فريدة</span>
                        <span class="tabular-nums">{{ item.contextsCount }} سياق</span>
                        <span class="tabular-nums">{{ item.grammarNotesCount }} قاعدة</span>
                      </div>
                    </div>

                    <div class="border-t border-stone-200 pt-3 dark:border-stone-800">
                      @if (item.isAlreadyClonedByCurrentUser) {
                        <app-secondary-button
                          size="sm"
                          [fullWidth]="true"
                          (pressed)="switchTab('personal')"
                        >
                          عرض في مصادري
                        </app-secondary-button>
                      } @else {
                        <app-primary-button
                          size="sm"
                          [fullWidth]="true"
                          [loading]="cloningSourceId() === item.id"
                          [disabled]="cloningSourceId() !== null && cloningSourceId() !== item.id"
                          (pressed)="clonePublicSource(item)"
                        >
                          استنساخ إلى مكتبتي
                        </app-primary-button>
                      }
                    </div>
                  </div>
                </article>
              </app-card>
            }
          </div>
        }
      }
    </section>

    <!-- نافذة إضافة / تعديل المصدر مع معالجة 409 Conflict -->
    <app-source-form-modal
      [open]="formModalOpen()"
      [source]="editingSource()"
      (closed)="closeFormModal()"
      (saved)="onSourceSaved($event)"
      (serverVersionLoaded)="onServerVersionLoaded($event)"
    />

    <!-- نافذة تحديث التقدّم السريع (PATCH /api/sources/{id}/progress) -->
    <app-modal
      [open]="progressTarget() !== null"
      title="تحديث التقدّم السريع"
      [description]="progressTarget()?.title ?? ''"
      size="sm"
      [dismissible]="!isUpdatingProgress()"
      [closeOnBackdrop]="!isUpdatingProgress()"
      (closed)="closeProgressModal()"
    >
      @if (progressTarget(); as target) {
        <form [formGroup]="progressForm" (ngSubmit)="submitProgressUpdate()" novalidate class="space-y-4">
          @if (progressError()) {
            <div
              role="alert"
              class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
            >
              {{ progressError() }}
            </div>
          }

          <app-select
            formControlName="status"
            label="حالة الدراسة"
            [required]="true"
            [options]="sourceStatusOptions"
          />

          @if (showPagesInProgressModal(target)) {
            <app-input
              formControlName="currentPage"
              label="الصفحة الحالية"
              type="number"
              dir="ltr"
              inputMode="numeric"
              [min]="0"
              [max]="target.totalPages"
              [step]="1"
              [hint]="target.totalPages ? 'من أصل ' + target.totalPages + ' صفحة.' : ''"
              [error]="progressCurrentPageError()"
            />
          }

          @if (showDurationInProgressModal(target)) {
            <app-input
              formControlName="currentPositionSeconds"
              label="موضع الاستماع الحالي (بالثواني)"
              type="number"
              dir="ltr"
              inputMode="numeric"
              [min]="0"
              [max]="target.totalDurationSeconds"
              [step]="1"
              [hint]="
                target.totalDurationSeconds
                  ? 'من أصل ' + formatDuration(target.totalDurationSeconds) + ' (' + target.totalDurationSeconds + ' ثانية).'
                  : ''
              "
              [error]="progressCurrentPositionError()"
            />
          }
        </form>
      }

      <div modalFooter class="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <app-secondary-button
          [disabled]="isUpdatingProgress()"
          (pressed)="closeProgressModal()"
        >
          إلغاء
        </app-secondary-button>
        <app-primary-button
          [loading]="isUpdatingProgress()"
          (pressed)="submitProgressUpdate()"
        >
          حفظ التقدّم
        </app-primary-button>
      </div>
    </app-modal>

    <!-- نافذة تأكيد حذف المصدر بخيارَين (mode=2 افتراضي، mode=1 حذف كامل) -->
    <app-confirmation-dialog
      [open]="deleteTarget() !== null"
      title="حذف المصدر التعليمي"
      [message]="deleteDialogMessage()"
      [confirmLabel]="
        selectedDeleteMode() === SourceDeleteMode.MoveItemsToDefaultVault
          ? 'حذف المصدر ونقل المحتويات'
          : 'حذف المصدر ومحتوياته نهائياً'
      "
      cancelLabel="تراجع"
      confirmVariant="danger"
      [loading]="isDeleting()"
      (confirmed)="confirmDeleteSource()"
      (cancelled)="closeDeleteDialog()"
    >
      <fieldset class="space-y-2.5">
        <legend class="text-sm font-semibold text-stone-900 dark:text-stone-100">
          اختر مصير الكلمات والقواعد المرتبطة بهذا المصدر:
        </legend>

        <label
          class="flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors duration-150"
          [class.border-teal-600]="selectedDeleteMode() === SourceDeleteMode.MoveItemsToDefaultVault"
          [class.bg-teal-50/70]="selectedDeleteMode() === SourceDeleteMode.MoveItemsToDefaultVault"
          [class.dark:border-teal-400]="selectedDeleteMode() === SourceDeleteMode.MoveItemsToDefaultVault"
          [class.dark:bg-teal-950/60]="selectedDeleteMode() === SourceDeleteMode.MoveItemsToDefaultVault"
          [class.border-stone-200]="selectedDeleteMode() !== SourceDeleteMode.MoveItemsToDefaultVault"
          [class.dark:border-stone-800]="selectedDeleteMode() !== SourceDeleteMode.MoveItemsToDefaultVault"
        >
          <input
            type="radio"
            name="sourceDeleteMode"
            class="mt-1 size-4 accent-teal-700"
            [checked]="selectedDeleteMode() === SourceDeleteMode.MoveItemsToDefaultVault"
            (change)="selectedDeleteMode.set(SourceDeleteMode.MoveItemsToDefaultVault)"
          />
          <span class="space-y-1 text-sm">
            <span class="flex flex-wrap items-center gap-2 font-semibold text-stone-900 dark:text-stone-100">
              <span>نقل المحتويات إلى الخزنة العامة</span>
              <app-badge tone="primary">موصى به</app-badge>
            </span>
            <span class="block text-xs leading-relaxed text-stone-600 dark:text-stone-300">
              يُحذف المصدر وتُحفظ جميع كلماته وقواعده داخل <bdi class="en-text">General Vault</bdi> مع توثيق اسم المصدر الأصلي.
            </span>
          </span>
        </label>

        <label
          class="flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors duration-150"
          [class.border-rose-600]="selectedDeleteMode() === SourceDeleteMode.DeleteWithAllItems"
          [class.bg-rose-50/70]="selectedDeleteMode() === SourceDeleteMode.DeleteWithAllItems"
          [class.dark:border-rose-400]="selectedDeleteMode() === SourceDeleteMode.DeleteWithAllItems"
          [class.dark:bg-rose-950/60]="selectedDeleteMode() === SourceDeleteMode.DeleteWithAllItems"
          [class.border-stone-200]="selectedDeleteMode() !== SourceDeleteMode.DeleteWithAllItems"
          [class.dark:border-stone-800]="selectedDeleteMode() !== SourceDeleteMode.DeleteWithAllItems"
        >
          <input
            type="radio"
            name="sourceDeleteMode"
            class="mt-1 size-4 accent-rose-700"
            [checked]="selectedDeleteMode() === SourceDeleteMode.DeleteWithAllItems"
            (change)="selectedDeleteMode.set(SourceDeleteMode.DeleteWithAllItems)"
          />
          <span class="space-y-1 text-sm">
            <span class="block font-semibold text-rose-800 dark:text-rose-200">
              حذف المصدر وجميع محتوياته الفريدة نهائياً
            </span>
            <span class="block text-xs leading-relaxed text-stone-600 dark:text-stone-300">
              يُحذف المصدر وسياقاته وقواعده والكلمات التي لم يبقَ لها سياق آخر بشكل نهائي لا يمكن التراجع عنه.
            </span>
          </span>
        </label>
      </fieldset>
    </app-confirmation-dialog>
  `,
})
export class SourcesPageComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly sourcesService = inject(SourcesService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly SourceStatus = SourceStatus;
  protected readonly SourceDeleteMode = SourceDeleteMode;
  protected readonly sourceTypeOptions = SOURCE_TYPE_OPTIONS;
  protected readonly sourceStatusOptions = SOURCE_STATUS_OPTIONS;

  protected readonly activeTab = signal<SourcesTab>('personal');

  // حالة المصادر الشخصية
  protected readonly personalSources = signal<readonly SourceDto[]>([]);
  protected readonly isLoadingPersonal = signal<boolean>(true);
  protected readonly personalLoaded = signal<boolean>(false);
  protected readonly personalError = signal<string | null>(null);

  // حالة المكتبة العامة والاستنساخ
  protected readonly publicSources = signal<readonly PublicSourceDto[]>([]);
  protected readonly publicLoaded = signal<boolean>(false);
  protected readonly isLoadingPublic = signal<boolean>(false);
  protected readonly publicError = signal<string | null>(null);
  protected readonly cloningSourceId = signal<PublicSourceDto['id'] | null>(null);
  protected readonly lastCloneSummary = signal<CloneSourceResultDto | null>(null);

  // نافذة الإضافة والتعديل
  protected readonly formModalOpen = signal<boolean>(false);
  protected readonly editingSource = signal<SourceDto | null>(null);

  // نافذة التقدّم السريع
  protected readonly progressTarget = signal<SourceDto | null>(null);
  protected readonly isUpdatingProgress = signal<boolean>(false);
  protected readonly progressError = signal<string | null>(null);
  protected readonly progressSubmitted = signal<boolean>(false);
  private readonly progressFormRevision = signal<number>(0);

  // نافذة الحذف بخيارَين (الافتراضي الموصى به هو النقل للخزنة العامة mode=2)
  protected readonly deleteTarget = signal<SourceDto | null>(null);
  protected readonly selectedDeleteMode = signal<SourceDeleteMode>(
    SourceDeleteMode.MoveItemsToDefaultVault,
  );
  protected readonly isDeleting = signal<boolean>(false);

  protected readonly filterForm = this.fb.group({
    search: this.fb.nonNullable.control<string>(''),
    type: this.fb.control<SourceType | null>(null),
    status: this.fb.control<SourceStatus | null>(null),
  });
  private readonly filterRevision = signal<number>(0);

  protected readonly progressForm = this.fb.group({
    status: this.fb.nonNullable.control<SourceStatus>(SourceStatus.InProgress, [
      Validators.required,
    ]),
    currentPage: this.fb.control<number | null>(null, [
      Validators.min(0),
      optionalIntegerValidator,
    ]),
    currentPositionSeconds: this.fb.control<number | null>(null, [
      Validators.min(0),
      optionalIntegerValidator,
    ]),
  });

  // استخدام switchMap مع عدّاد متسلسل لإلغاء الطلبات الأقدم دون تداخل حالة التحميل
  private readonly personalLoadTrigger$ = new Subject<SourcesFilterParams>();
  private personalRequestSeq = 0;

  protected readonly hasActiveFilters = computed(() => {
    this.filterRevision();
    const raw = this.filterForm.getRawValue();
    return Boolean(raw.search.trim() || raw.type !== null || raw.status !== null);
  });

  protected readonly deleteDialogMessage = computed(() => {
    const target = this.deleteTarget();
    if (!target) return '';
    return `أنت على وشك حذف المصدر «${target.title}» (${target.uniqueWordsCount} كلمة و${target.grammarNotesCount} قاعدة).`;
  });

  protected readonly progressCurrentPageError = computed<string | null>(() => {
    this.progressFormRevision();
    const c = this.progressForm.controls.currentPage;
    if (!this.progressSubmitted() && !c.touched) return null;
    if (c.hasError('notInteger')) return 'أدخل رقماً صحيحاً.';
    if (c.hasError('min')) return 'لا يمكن أن تكون الصفحة سالبة.';
    const total = this.progressTarget()?.totalPages;
    if (total !== null && total !== undefined && c.value !== null && c.value > total) {
      return `لا يمكن تجاوز إجمالي الصفحات (${total}).`;
    }
    return null;
  });

  protected readonly progressCurrentPositionError = computed<string | null>(() => {
    this.progressFormRevision();
    const c = this.progressForm.controls.currentPositionSeconds;
    if (!this.progressSubmitted() && !c.touched) return null;
    if (c.hasError('notInteger')) return 'أدخل رقماً صحيحاً بالثواني.';
    if (c.hasError('min')) return 'لا يمكن أن يكون الموضع سالباً.';
    const total = this.progressTarget()?.totalDurationSeconds;
    if (total !== null && total !== undefined && c.value !== null && c.value > total) {
      return `لا يمكن تجاوز إجمالي المدة (${total} ثانية).`;
    }
    return null;
  });

  constructor() {
    this.personalLoadTrigger$
      .pipe(
        switchMap((filters) => {
          const seq = ++this.personalRequestSeq;
          this.isLoadingPersonal.set(true);
          this.personalError.set(null);

          return this.sourcesService.getSources(filters).pipe(
            catchError((error: unknown) => {
              if (seq === this.personalRequestSeq) {
                this.personalError.set(parseHttpError(error).message);
              }
              return of(null);
            }),
            finalize(() => {
              if (seq === this.personalRequestSeq) {
                this.isLoadingPersonal.set(false);
              }
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((sources) => {
        if (sources !== null) {
          this.personalSources.set(sources);
          this.personalLoaded.set(true);
        }
      });

    this.filterForm.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.filterRevision.update((n) => n + 1);
    });

    this.filterForm.controls.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.triggerPersonalLoad());

    this.filterForm.controls.type.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.triggerPersonalLoad());

    this.filterForm.controls.status.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.triggerPersonalLoad());

    this.progressForm.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.progressFormRevision.update((n) => n + 1);
    });
  }

  ngOnInit(): void {
    this.triggerPersonalLoad();
  }

  protected switchTab(tab: SourcesTab): void {
    this.activeTab.set(tab);
    if (tab === 'public' && !this.publicLoaded() && !this.isLoadingPublic()) {
      this.loadPublicSources();
    }
  }

  protected tabButtonClasses(tab: SourcesTab): string {
    const active = this.activeTab() === tab;
    const base =
      'flex min-h-11 flex-1 items-center justify-center rounded-xl px-4 py-2 text-sm font-medium ' +
      'transition-colors duration-150 cursor-pointer sm:flex-initial';

    return active
      ? `${base} bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200`
      : `${base} text-stone-600 hover:text-stone-900 dark:text-stone-300 dark:hover:text-stone-100`;
  }

  protected triggerPersonalLoad(): void {
    const raw = this.filterForm.getRawValue();
    this.personalLoadTrigger$.next({
      search: raw.search.trim(),
      type: raw.type,
      status: raw.status,
    });
  }

  protected resetFilters(): void {
    this.filterForm.reset({ search: '', type: null, status: null }, { emitEvent: false });
    this.filterRevision.update((n) => n + 1);
    this.triggerPersonalLoad();
  }

  protected loadPublicSources(): void {
    this.isLoadingPublic.set(true);
    this.publicError.set(null);

    this.sourcesService
      .getPublicSources()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoadingPublic.set(false)),
      )
      .subscribe({
        next: (sources) => {
          this.publicSources.set(sources);
          this.publicLoaded.set(true);
        },
        error: (error: unknown) => {
          this.publicError.set(parseHttpError(error).message);
        },
      });
  }

  protected openCreateModal(): void {
    this.editingSource.set(null);
    this.formModalOpen.set(true);
  }

  protected openEditModal(source: SourceDto): void {
    if (source.isDefaultVault) return;
    this.editingSource.set(source);
    this.formModalOpen.set(true);
  }

  protected closeFormModal(): void {
    this.formModalOpen.set(false);
    this.editingSource.set(null);
  }

  protected onSourceSaved(saved: SourceDto): void {
    this.closeFormModal();
    this.upsertPersonalSource(saved);
  }

  protected onServerVersionLoaded(serverSource: SourceDto): void {
    this.upsertPersonalSource(serverSource);
  }

  protected openProgressModal(source: SourceDto): void {
    if (source.isDefaultVault) return;
    this.progressTarget.set(source);
    this.progressError.set(null);
    this.progressSubmitted.set(false);
    this.progressForm.reset(
      {
        status: source.status,
        currentPage: source.currentPage,
        currentPositionSeconds: source.currentPositionSeconds,
      },
      { emitEvent: false },
    );
    this.progressFormRevision.update((n) => n + 1);
  }

  protected closeProgressModal(): void {
    if (this.isUpdatingProgress()) return;
    this.progressTarget.set(null);
    this.progressError.set(null);
  }

  protected submitProgressUpdate(): void {
    const target = this.progressTarget();
    if (!target || this.isUpdatingProgress()) return;

    this.progressSubmitted.set(true);
    this.progressError.set(null);

    if (
      this.progressForm.invalid ||
      this.progressCurrentPageError() !== null ||
      this.progressCurrentPositionError() !== null
    ) {
      this.progressForm.markAllAsTouched();
      this.progressFormRevision.update((n) => n + 1);
      return;
    }

    const raw = this.progressForm.getRawValue();
    const payload: UpdateSourceProgressRequestDto = {
      rowVersion: target.rowVersion,
      status: raw.status,
      ...(this.showPagesInProgressModal(target) ? { currentPage: raw.currentPage } : {}),
      ...(this.showDurationInProgressModal(target)
        ? { currentPositionSeconds: raw.currentPositionSeconds }
        : {}),
    };

    this.isUpdatingProgress.set(true);

    this.sourcesService
      .updateProgress(target.id, payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isUpdatingProgress.set(false)),
      )
      .subscribe({
        next: (updated) => {
          this.upsertPersonalSource(updated);
          this.progressTarget.set(null);
          this.toastService.success('تم تحديث تقدّم المصدر بنجاح.');
        },
        error: (error: unknown) => {
          const parsed = parseHttpError(error);

          if (parsed.isConcurrencyConflict) {
            // لتحديث التقدّم السريع: نعيد جلب النسخة الأحدث ونحدّث الواجهة دون إعادة الإرسال تلقائياً
            this.toastService.warning('تم تحديث هذه البيانات في نافذة أخرى. تم تحديث العرض بأحدث نسخة.');
            this.progressTarget.set(null);
            this.refreshSingleSource(target.id);
            return;
          }

          this.progressError.set(parsed.message);
        },
      });
  }

  protected openDeleteDialog(source: SourceDto): void {
    if (source.isDefaultVault) return;
    this.selectedDeleteMode.set(SourceDeleteMode.MoveItemsToDefaultVault);
    this.deleteTarget.set(source);
  }

  protected closeDeleteDialog(): void {
    if (this.isDeleting()) return;
    this.deleteTarget.set(null);
  }

  protected confirmDeleteSource(): void {
    const target = this.deleteTarget();
    if (!target || this.isDeleting()) return;

    const mode = this.selectedDeleteMode();
    this.isDeleting.set(true);

    this.sourcesService
      .deleteSource(target.id, mode)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isDeleting.set(false)),
      )
      .subscribe({
        next: () => {
          this.deleteTarget.set(null);
          this.personalSources.update((items) => items.filter((item) => item.id !== target.id));
          this.toastService.success(
            mode === SourceDeleteMode.MoveItemsToDefaultVault
              ? 'تم حذف المصدر ونقل محتوياته إلى الخزنة العامة.'
              : 'تم حذف المصدر ومحتوياته نهائياً.',
          );
          // إعادة الجلب لتحديث عدّادات الخزنة العامة بعد النقل
          if (mode === SourceDeleteMode.MoveItemsToDefaultVault) {
            this.triggerPersonalLoad();
          }
        },
        error: (error: unknown) => {
          this.toastService.error(parseHttpError(error).message);
        },
      });
  }

  protected clonePublicSource(item: PublicSourceDto): void {
    if (this.cloningSourceId() !== null || item.isAlreadyClonedByCurrentUser) return;

    this.cloningSourceId.set(item.id);

    this.sourcesService
      .cloneSource(item.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.cloningSourceId.set(null)),
      )
      .subscribe({
        next: (result) => {
          this.lastCloneSummary.set(result);
          this.publicSources.update((list) =>
            list.map((entry) =>
              entry.id === item.id ? { ...entry, isAlreadyClonedByCurrentUser: true } : entry,
            ),
          );
          this.upsertPersonalSource(result.clonedSource);
          this.toastService.success(
            `تم الاستنساخ بنجاح: ${result.createdWordsCount} كلمة جديدة و${result.mergedExistingWordsCount} كلمة مدمجة بذكاء.`,
          );
        },
        error: (error: unknown) => {
          this.toastService.error(parseHttpError(error).message);
        },
      });
  }

  protected sourceTypeLabel(type: SourceType): string {
    return SOURCE_TYPE_LABELS[type] ?? 'مصدر';
  }

  protected sourceStatusLabel(status: SourceStatus): string {
    return SOURCE_STATUS_LABELS[status] ?? 'غير محدد';
  }

  protected cefrLabel(level: CefrLevel): string {
    return CEFR_LEVEL_LABELS[level] ?? '';
  }

  protected statusBadgeTone(status: SourceStatus): BadgeTone {
    switch (status) {
      case SourceStatus.Completed:
        return 'success';
      case SourceStatus.InProgress:
        return 'primary';
      case SourceStatus.Paused:
        return 'highlight';
      case SourceStatus.Abandoned:
        return 'danger';
      default:
        return 'neutral';
    }
  }

  protected hasTrackableProgress(source: SourceDto): boolean {
    return (
      (source.totalPages !== null && source.totalPages > 0) ||
      (source.totalDurationSeconds !== null && source.totalDurationSeconds > 0)
    );
  }

  protected progressLabel(source: SourceDto): string {
    return source.totalPages && source.totalPages > 0 ? 'تقدّم القراءة' : 'تقدّم الاستماع';
  }

  protected progressValue(source: SourceDto): number {
    if (source.totalPages && source.totalPages > 0) {
      return source.currentPage ?? 0;
    }
    return source.currentPositionSeconds ?? 0;
  }

  protected progressMax(source: SourceDto): number {
    if (source.totalPages && source.totalPages > 0) {
      return source.totalPages;
    }
    return source.totalDurationSeconds ?? 0;
  }

  protected progressValueText(source: SourceDto): string {
    if (source.totalPages && source.totalPages > 0) {
      return `${source.currentPage ?? 0} / ${source.totalPages} صفحة`;
    }
    if (source.totalDurationSeconds && source.totalDurationSeconds > 0) {
      return `${this.formatDuration(source.currentPositionSeconds ?? 0)} / ${this.formatDuration(source.totalDurationSeconds)}`;
    }
    return '';
  }

  protected showPagesInProgressModal(source: SourceDto): boolean {
    return (
      source.totalPages !== null ||
      source.currentPage !== null ||
      source.type === SourceType.Book ||
      source.type === SourceType.Novel ||
      source.type === SourceType.TechnicalDoc ||
      source.type === SourceType.Article ||
      source.type === SourceType.Course
    );
  }

  protected showDurationInProgressModal(source: SourceDto): boolean {
    return (
      source.totalDurationSeconds !== null ||
      source.currentPositionSeconds !== null ||
      source.type === SourceType.Podcast ||
      source.type === SourceType.Course
    );
  }

  protected formatDuration(totalSeconds: number): string {
    const safe = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(safe / 3600);
    const minutes = Math.floor((safe % 3600) / 60);
    const seconds = safe % 60;
    const pad = (n: number) => String(n).padStart(2, '0');

    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
  }

  private upsertPersonalSource(updated: SourceDto): void {
    this.personalSources.update((items) => {
      const exists = items.some((item) => item.id === updated.id);
      if (exists) {
        return items.map((item) => (item.id === updated.id ? updated : item));
      }
      return [updated, ...items];
    });
  }

  private refreshSingleSource(id: SourceDto['id']): void {
    this.sourcesService
      .getSourceById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (fresh) => this.upsertPersonalSource(fresh),
        error: () => this.triggerPersonalLoad(),
      });
  }
}