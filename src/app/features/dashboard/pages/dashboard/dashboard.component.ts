import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { parseHttpError } from '../../../../core/models/api-error.model';
import { SOURCE_TYPE_LABELS, SourceType } from '../../../../core/models/enums';
import { AuthService } from '../../../../core/services/auth.service';
import { UiBadgeComponent } from '../../../../shared/components/ui-badge/ui-badge.component';
import { UiCardComponent } from '../../../../shared/components/ui-card/ui-card.component';
import { UiEmptyStateComponent } from '../../../../shared/components/ui-empty-state/ui-empty-state.component';
import { UiPrimaryButtonComponent } from '../../../../shared/components/ui-primary-button/ui-primary-button.component';
import { UiProgressBarComponent } from '../../../../shared/components/ui-progress-bar/ui-progress-bar.component';
import { UiSecondaryButtonComponent } from '../../../../shared/components/ui-secondary-button/ui-secondary-button.component';
import { UiSkeletonComponent } from '../../../../shared/components/ui-skeleton/ui-skeleton.component';
import { DashboardStatsDto } from '../../models/dashboard.models';
import { DashboardService } from '../../services/dashboard.service';

@Component({
  selector: 'app-dashboard',
  imports: [
    RouterLink,
    UiCardComponent,
    UiBadgeComponent,
    UiProgressBarComponent,
    UiPrimaryButtonComponent,
    UiSecondaryButtonComponent,
    UiEmptyStateComponent,
    UiSkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-6">
      <!-- الترويسة والتحية الشخصية -->
      <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="space-y-1">
          <h1 class="text-2xl font-bold text-stone-900 dark:text-stone-100">
            أهلاً، {{ firstName() }}
          </h1>
          <p class="text-sm text-stone-600 dark:text-stone-300">
            ملخص تقدّمك اليومي ومراجعاتك المستحقة
            @if (stats()?.todayLocalDate) {
              <span class="mx-1.5 text-stone-400" aria-hidden="true">·</span>
              <bdi class="en-text text-xs font-medium text-stone-500 dark:text-stone-400">
                {{ stats()?.todayLocalDate }}
              </bdi>
            }
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <app-secondary-button size="sm" (pressed)="navigateTo('/settings')">
            تعديل الهدف اليومي
          </app-secondary-button>
          <app-primary-button size="sm" (pressed)="navigateTo('/practice')">
            بدء المراجعة
          </app-primary-button>
        </div>
      </header>

      <!-- حالة التحميل الهيكلي -->
      @if (isLoading()) {
        <div class="space-y-6" aria-busy="true" aria-label="جارٍ تحميل إحصائيات اللوحة">
          <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <app-skeleton variant="card" />
            <app-skeleton variant="card" />
          </div>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <app-skeleton variant="card" />
            <app-skeleton variant="card" />
            <app-skeleton variant="card" />
            <app-skeleton variant="card" />
          </div>
        </div>
      } @else if (errorMessage()) {
        <!-- حالة تعذّر التحميل مع زر إعادة المحاولة -->
        <app-card padding="lg">
          <div role="alert" class="flex flex-col items-center gap-4 py-4 text-center">
            <div
              class="flex size-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-200"
              aria-hidden="true"
            >
              <svg class="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
            </div>
            <div class="space-y-1">
              <h2 class="text-lg font-semibold text-stone-900 dark:text-stone-100">
                لم نتمكن من تحميل الإحصائيات
              </h2>
              <p class="max-w-md text-sm text-stone-600 dark:text-stone-300">
                {{ errorMessage() }}
              </p>
            </div>
            <app-primary-button (pressed)="loadStats()">
              إعادة المحاولة
            </app-primary-button>
          </div>
        </app-card>
      } @else if (stats(); as data) {
        <!-- حالة المستخدم الجديد الذي لم يضف كلمات أو قواعد بعد -->
        @if (isEmptyLibrary()) {
          <app-empty-state
            title="خزنتك اللغوية جاهزة للبداية"
            description="أضف أول كلمة أو قاعدة من كتابك أو بودكاستك المفضل، أو استكشف المصادر التعليمية لتبدأ جلسات المراجعة المتباعدة."
            actionLabel="أضف كلمتك الأولى"
            (actionClicked)="navigateTo('/vocabulary')"
          >
            <svg emptyIcon class="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
            </svg>

            <div class="mt-4 flex flex-wrap items-center justify-center gap-3 text-sm">
              <a
                routerLink="/sources"
                class="font-medium text-teal-700 underline-offset-4 hover:underline dark:text-teal-300"
              >
                إدارة المصادر والمكتبة العامة
              </a>
              <span class="text-stone-300 dark:text-stone-700" aria-hidden="true">|</span>
              <a
                routerLink="/grammar"
                class="font-medium text-indigo-700 underline-offset-4 hover:underline dark:text-indigo-300"
              >
                إضافة قاعدة سياقية
              </a>
            </div>
          </app-empty-state>
        }

        <!-- الصف الأول: الأولوية التعليمية (المراجعة المستحقة + الهدف اليومي والاستمرارية) -->
        <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <!-- بطاقة المراجعة المستحقة اليوم -->
          <app-card padding="lg">
            <div class="flex h-full flex-col justify-between gap-5">
              <div class="space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <h2 class="text-base font-semibold text-stone-900 dark:text-stone-100">
                    المستحق للمراجعة الآن
                  </h2>
                  @if (totalDueCount() > 0) {
                    <app-badge tone="primary">{{ totalDueCount() }} عنصر بانتظارك</app-badge>
                  } @else {
                    <app-badge tone="success">مُنجز بالكامل</app-badge>
                  }
                </div>

                @if (totalDueCount() > 0) {
                  <p class="text-3xl font-bold text-stone-900 tabular-nums dark:text-stone-100">
                    {{ totalDueCount() }}
                    <span class="ms-1 text-base font-normal text-stone-600 dark:text-stone-300">
                      مراجعة مستحقة
                    </span>
                  </p>
                } @else {
                  <p class="text-lg font-semibold text-emerald-700 dark:text-emerald-300">
                    لا توجد مراجعات متأخرة حالياً
                  </p>
                }

                <div class="flex flex-wrap items-center gap-2 pt-1">
                  <app-badge tone="neutral">
                    المفردات المستحقة: {{ data.dueVocabularyCount }}
                  </app-badge>
                  <app-badge tone="grammar">
                    القواعد المستحقة: {{ data.dueGrammarCount }}
                  </app-badge>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-3 pt-1">
                @if (totalDueCount() > 0) {
                  <app-primary-button (pressed)="navigateTo('/practice')">
                    ابدأ جلسة المراجعة الآن
                  </app-primary-button>
                } @else {
                  <app-secondary-button (pressed)="navigateTo('/vocabulary')">
                    تصفح خزنة المفردات
                  </app-secondary-button>
                }
              </div>
            </div>
          </app-card>

          <!-- بطاقة الهدف اليومي وسلسلة الاستمرارية -->
          <app-card padding="lg">
            <div class="flex h-full flex-col justify-between gap-5">
              <div class="space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h2 class="text-base font-semibold text-stone-900 dark:text-stone-100">
                    الهدف اليومي وسلسلة الاستمرارية
                  </h2>

                  <!-- العنبر مخصص للـ Streak وفق نظام الألوان -->
                  <app-badge tone="highlight">
                    <svg class="size-4 text-amber-600 dark:text-amber-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M15.362 5.214A8.252 8.252 0 0112 21 8.25 8.25 0 016.038 7.048 8.287 8.287 0 009 9.6a8.983 8.983 0 013.361-6.867 8.21 8.21 0 003 2.48z" />
                    </svg>
                    <span>سلسلة {{ data.currentStreakDays }} يوم</span>
                  </app-badge>
                </div>

                <app-progress-bar
                  label="التقدم نحو الهدف اليومي"
                  [value]="todayReviewedTotal()"
                  [max]="data.dailyReviewTarget"
                  [valueText]="todayGoalValueText()"
                  [tone]="data.isGoalMetToday ? 'success' : 'primary'"
                />

                <div class="flex flex-wrap items-center gap-2">
                  @if (data.isGoalMetToday) {
                    <app-badge tone="success">أكملت هدفك اليومي</app-badge>
                  } @else {
                    <app-badge tone="neutral">الهدف اليومي: {{ data.dailyReviewTarget }} مراجعة</app-badge>
                  }
                  <span class="text-xs text-stone-600 dark:text-stone-300">
                    مفردات اليوم: {{ data.todayReviewedWordsCount }}
                    · قواعد اليوم: {{ data.todayReviewedGrammarCount }}
                  </span>
                </div>
              </div>

              <p class="text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                تُحفظ سلسلة الاستمرارية بمجرد إتمام أول مراجعة كلمة أو قاعدة في يومك المحلي، ويتابع الهدف اليومي عدد مراجعاتك بشكل مستقل.
              </p>
            </div>
          </app-card>
        </div>

        <!-- الصف الثاني: الإتقان والنشاط الأسبوعي -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <!-- إتقان المفردات -->
          <app-card padding="md">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <p class="text-sm font-medium text-stone-600 dark:text-stone-300">المفردات</p>
                <app-badge tone="success">متقَنة: {{ data.masteredWordsCount }}</app-badge>
              </div>
              <p class="text-3xl font-bold text-stone-900 tabular-nums dark:text-stone-100">
                {{ data.totalWordsCount }}
              </p>
              <app-progress-bar
                ariaLabel="نسبة إتقان المفردات"
                [value]="data.masteredWordsCount"
                [max]="data.totalWordsCount"
                tone="success"
                [showPercentage]="true"
                label="نسبة الإتقان"
              />
            </div>
          </app-card>

          <!-- إتقان القواعد السياقية -->
          <app-card padding="md">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <p class="text-sm font-medium text-stone-600 dark:text-stone-300">القواعد السياقية</p>
                <app-badge tone="grammar">متقَنة: {{ data.masteredGrammarNotesCount }}</app-badge>
              </div>
              <p class="text-3xl font-bold text-stone-900 tabular-nums dark:text-stone-100">
                {{ data.totalGrammarNotesCount }}
              </p>
              <app-progress-bar
                ariaLabel="نسبة إتقان القواعد السياقية"
                [value]="data.masteredGrammarNotesCount"
                [max]="data.totalGrammarNotesCount"
                tone="primary"
                [showPercentage]="true"
                label="نسبة الإتقان"
              />
            </div>
          </app-card>

          <!-- نشاط آخر 7 أيام -->
          <app-card padding="md">
            <div class="space-y-2.5">
              <p class="text-sm font-medium text-stone-600 dark:text-stone-300">
                نشاط آخر 7 أيام
              </p>
              <p class="text-3xl font-bold text-stone-900 tabular-nums dark:text-stone-100">
                {{ data.reviewedUniqueWordsLast7Days }}
                <span class="ms-1 text-sm font-normal text-stone-600 dark:text-stone-300">
                  كلمة فريدة
                </span>
              </p>
              <p class="text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                إجمالي جلسات مراجعة الكلمات خلال الأسبوع:
                <strong class="font-semibold text-stone-900 tabular-nums dark:text-stone-100">
                  {{ data.totalWordReviewsLast7Days }}
                </strong>
              </p>
            </div>
          </app-card>

          <!-- أبرز مصدر للمفردات -->
          <app-card padding="md">
            <div class="flex h-full flex-col justify-between gap-3">
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <p class="text-sm font-medium text-stone-600 dark:text-stone-300">
                    أغنى مصدر بالمفردات
                  </p>
                  @if (data.topVocabularySource; as top) {
                    <app-badge tone="neutral">{{ sourceTypeLabel(top.type) }}</app-badge>
                  }
                </div>

                @if (data.topVocabularySource; as top) {
                  <p
                    class="line-clamp-2 text-base font-semibold text-stone-900 dark:text-stone-100"
                    dir="auto"
                  >
                    {{ top.title }}
                  </p>
                  <p class="text-xs text-stone-600 dark:text-stone-300">
                    {{ top.uniqueWordsCount }} كلمة فريدة · {{ top.contextsCount }} سياق مسجّل
                  </p>
                } @else {
                  <p class="text-sm leading-relaxed text-stone-600 dark:text-stone-300">
                    سيظهر هنا المصدر الأكثر ثراءً بالمفردات بعد إضافة أولى كلماتك.
                  </p>
                }
              </div>

              <a
                routerLink="/sources"
                class="text-xs font-semibold text-teal-700 underline-offset-4 hover:underline dark:text-teal-300"
              >
                عرض جميع المصادر
              </a>
            </div>
          </app-card>
        </div>
      }
    </section>
  `,
})
export class DashboardComponent implements OnInit {
  private readonly dashboardService = inject(DashboardService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly stats = signal<DashboardStatsDto | null>(null);
  protected readonly isLoading = signal<boolean>(true);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly firstName = computed(() => {
    const fullName = this.authService.user()?.fullName?.trim();
    if (!fullName) {
      return 'بك مجدداً';
    }
    return fullName.split(/\s+/)[0];
  });

  protected readonly totalDueCount = computed(() => {
    const current = this.stats();
    if (!current) return 0;
    return current.dueVocabularyCount + current.dueGrammarCount;
  });

  protected readonly todayReviewedTotal = computed(() => {
    const current = this.stats();
    if (!current) return 0;
    return current.todayReviewedWordsCount + current.todayReviewedGrammarCount;
  });

  protected readonly todayGoalValueText = computed(() => {
    const current = this.stats();
    if (!current) return '';
    return `${this.todayReviewedTotal()} / ${current.dailyReviewTarget}`;
  });

  protected readonly isEmptyLibrary = computed(() => {
    const current = this.stats();
    return Boolean(
      current && current.totalWordsCount === 0 && current.totalGrammarNotesCount === 0,
    );
  });

  ngOnInit(): void {
    this.loadStats();
  }

  protected loadStats(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.dashboardService
      .getStats()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoading.set(false)),
      )
      .subscribe({
        next: (response) => {
          this.stats.set(response);
        },
        error: (error: unknown) => {
          const parsed = parseHttpError(error);
          this.errorMessage.set(parsed.message);
        },
      });
  }

  protected sourceTypeLabel(type: SourceType): string {
    return SOURCE_TYPE_LABELS[type] ?? 'مصدر';
  }

  protected navigateTo(path: string): void {
    void this.router.navigateByUrl(path);
  }
}