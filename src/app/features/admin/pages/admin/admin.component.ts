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
import {
  CEFR_LEVEL_LABELS,
  CefrLevel,
  SOURCE_TYPE_LABELS,
  SourceType,
} from '../../../../core/models/enums';
import { PagedResult } from '../../../../core/models/pagination.model';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { UiBadgeComponent } from '../../../../shared/components/ui-badge/ui-badge.component';
import { UiCardComponent } from '../../../../shared/components/ui-card/ui-card.component';
import { UiConfirmationDialogComponent } from '../../../../shared/components/ui-confirmation-dialog/ui-confirmation-dialog.component';
import { UiEmptyStateComponent } from '../../../../shared/components/ui-empty-state/ui-empty-state.component';
import { UiInputComponent } from '../../../../shared/components/ui-input/ui-input.component';
import { UiPrimaryButtonComponent } from '../../../../shared/components/ui-primary-button/ui-primary-button.component';
import { UiSecondaryButtonComponent } from '../../../../shared/components/ui-secondary-button/ui-secondary-button.component';
import {
  UiSelectComponent,
  UiSelectOption,
} from '../../../../shared/components/ui-select/ui-select.component';
import { UiSkeletonComponent } from '../../../../shared/components/ui-skeleton/ui-skeleton.component';
import { SourceDto } from '../../../sources/models/sources.models';
import { SourcesService } from '../../../sources/services/sources.service';
import {
  ADMIN_USER_ROLE_LABELS,
  ADMIN_USER_ROLE_OPTIONS,
  AdminCatalogSourceDto,
  AdminSystemStatsDto,
  AdminUserDto,
  AdminUserFilterParams,
  AdminUserRole,
} from '../../models/admin.models';
import { AdminService } from '../../services/admin.service';

type AdminTab = 'users' | 'catalog';
type UserStatusFilter = 'active' | 'disabled';

interface PendingCatalogToggle {
  readonly id: AdminCatalogSourceDto['id'];
  readonly title: string;
  readonly rowVersion: string;
  readonly targetPublicStatus: boolean;
}

const USERS_PAGE_SIZE = 15;

const USER_STATUS_FILTER_OPTIONS: readonly UiSelectOption<UserStatusFilter>[] = [
  { value: 'active', label: 'الحسابات المفعّلة فقط' },
  { value: 'disabled', label: 'الحسابات الموقوفة فقط' },
];

@Component({
  selector: 'app-admin-page',
  imports: [
    ReactiveFormsModule,
    UiCardComponent,
    UiBadgeComponent,
    UiPrimaryButtonComponent,
    UiSecondaryButtonComponent,
    UiInputComponent,
    UiSelectComponent,
    UiEmptyStateComponent,
    UiSkeletonComponent,
    UiConfirmationDialogComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-6">
      <!-- ترويسة الصفحة -->
      <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-2xl font-bold text-stone-900 dark:text-stone-100">
              لوحة إدارة النظام
            </h1>
            <app-badge tone="primary">صلاحية المدير</app-badge>
          </div>
          <p class="text-sm text-stone-600 dark:text-stone-300">
            راقب مؤشرات المنصة، وأدر حسابات المستخدمين، وانشر أو اسحب المصادر التعليمية في المكتبة العامة.
          </p>
        </div>

        <app-secondary-button size="sm" [disabled]="isLoadingStats()" (pressed)="refreshAll()">
          تحديث البيانات
        </app-secondary-button>
      </header>

      <!-- مؤشرات النظام العامة (GET /api/admin/stats) -->
      @if (isLoadingStats() && !stats()) {
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true" aria-label="جارٍ تحميل مؤشرات النظام">
          <app-skeleton variant="card" />
          <app-skeleton variant="card" />
          <app-skeleton variant="card" />
          <app-skeleton variant="card" />
        </div>
      } @else if (statsError()) {
        <app-card padding="md">
          <div role="alert" class="flex flex-wrap items-center justify-between gap-3">
            <p class="text-sm text-rose-700 dark:text-rose-200">{{ statsError() }}</p>
            <app-primary-button size="sm" (pressed)="loadStats()">
              إعادة المحاولة
            </app-primary-button>
          </div>
        </app-card>
      } @else if (stats(); as s) {
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <app-card padding="md">
            <div class="space-y-1.5">
              <p class="text-xs font-medium text-stone-500 dark:text-stone-400">حسابات المستخدمين</p>
              <p class="text-2xl font-bold text-stone-900 tabular-nums dark:text-stone-100">
                {{ s.totalUsersCount }}
              </p>
              <p class="text-xs text-stone-600 tabular-nums dark:text-stone-300">
                مفعّل: {{ s.activeUsersCount }} · موقوف: {{ s.disabledUsersCount }}
              </p>
            </div>
          </app-card>

          <app-card padding="md">
            <div class="space-y-1.5">
              <p class="text-xs font-medium text-stone-500 dark:text-stone-400">المكتبة العامة</p>
              <p class="text-2xl font-bold text-teal-700 tabular-nums dark:text-teal-300">
                {{ s.publicCatalogSourcesCount }}
              </p>
              <p class="text-xs text-stone-600 dark:text-stone-300">
                مصدر منشور للاستنساخ
              </p>
            </div>
          </app-card>

          <app-card padding="md">
            <div class="space-y-1.5">
              <p class="text-xs font-medium text-stone-500 dark:text-stone-400">المفردات والقواعد</p>
              <p class="text-2xl font-bold text-indigo-700 tabular-nums dark:text-indigo-300">
                {{ s.totalVocabularyItemsCount }}
              </p>
              <p class="text-xs text-stone-600 tabular-nums dark:text-stone-300">
                كلمة · {{ s.totalGrammarNotesCount }} قاعدة سياقية
              </p>
            </div>
          </app-card>

          <app-card padding="md">
            <div class="space-y-1.5">
              <p class="text-xs font-medium text-stone-500 dark:text-stone-400">التسجيلات الصوتية</p>
              <p class="text-2xl font-bold text-stone-900 tabular-nums dark:text-stone-100">
                {{ s.totalVoiceRecordingsCount }}
              </p>
              <p class="text-xs text-stone-600 dark:text-stone-300">
                تسجيل نطق محفوظ في المنصة
              </p>
            </div>
          </app-card>
        </div>
      }

      <!-- التبديل بين إدارة المستخدمين والمكتبة العامة -->
      <div
        role="tablist"
        aria-label="أقسام لوحة الإدارة"
        class="inline-flex w-full rounded-2xl border border-stone-200 bg-white p-1 sm:w-auto dark:border-stone-800 dark:bg-stone-900"
      >
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeTab() === 'users'"
          [class]="tabButtonClasses('users')"
          (click)="switchTab('users')"
        >
          إدارة المستخدمين
          @if (usersLoaded()) {
            <span class="ms-1.5 rounded-full bg-stone-100 px-2 py-0.5 text-xs tabular-nums text-stone-700 dark:bg-stone-800 dark:text-stone-200">
              {{ usersTotalCount() }}
            </span>
          }
        </button>

        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeTab() === 'catalog'"
          [class]="tabButtonClasses('catalog')"
          (click)="switchTab('catalog')"
        >
          المكتبة العامة
          @if (catalogLoaded()) {
            <span class="ms-1.5 rounded-full bg-stone-100 px-2 py-0.5 text-xs tabular-nums text-stone-700 dark:bg-stone-800 dark:text-stone-200">
              {{ catalogSources().length }}
            </span>
          }
        </button>
      </div>

      <!-- ========================================================= -->
      <!-- التبويب 1: إدارة حسابات المستخدمين -->
      <!-- ========================================================= -->
      @if (activeTab() === 'users') {
        <app-card padding="sm">
          <form [formGroup]="userFilterForm" class="grid grid-cols-1 gap-3 md:grid-cols-12" novalidate>
            <div class="md:col-span-5">
              <app-input
                formControlName="search"
                type="search"
                label="بحث عن مستخدم"
                dir="auto"
                placeholder="ابحث بالاسم الكامل أو البريد الإلكتروني..."
              />
            </div>

            <div class="md:col-span-3">
              <app-select
                formControlName="status"
                label="حالة الحساب"
                placeholder="كل الحالات"
                [allowEmpty]="true"
                [options]="userStatusFilterOptions"
              />
            </div>

            <div class="md:col-span-3">
              <app-select
                formControlName="role"
                label="الدور"
                placeholder="كل الأدوار"
                [allowEmpty]="true"
                [options]="userRoleOptions"
              />
            </div>

            <div class="flex items-end md:col-span-1">
              <app-secondary-button
                size="sm"
                [fullWidth]="true"
                [disabled]="!hasActiveUserFilters()"
                (pressed)="resetUserFilters()"
              >
                مسح
              </app-secondary-button>
            </div>
          </form>
        </app-card>

        @if (isLoadingUsers() && !usersLoaded()) {
          <div class="space-y-3" aria-busy="true" aria-label="جارٍ تحميل المستخدمين">
            <app-skeleton variant="card" />
            <app-skeleton variant="card" />
          </div>
        } @else if (usersError()) {
          <app-card padding="lg">
            <div role="alert" class="flex flex-col items-center gap-4 py-4 text-center">
              <p class="text-sm text-rose-700 dark:text-rose-200">{{ usersError() }}</p>
              <app-primary-button (pressed)="triggerUsersLoad()">
                إعادة المحاولة
              </app-primary-button>
            </div>
          </app-card>
        } @else if (users().length === 0) {
          <app-empty-state
            title="لا توجد حسابات مطابقة للبحث"
            description="جرّب تغيير عبارة البحث أو إزالة الفلاتر لعرض جميع حسابات المنصة."
            [actionLabel]="hasActiveUserFilters() ? 'مسح الفلاتر' : ''"
            (actionClicked)="resetUserFilters()"
          />
        } @else {
          <div
            class="space-y-3 transition-opacity duration-150"
            [class.opacity-60]="isLoadingUsers()"
            [class.pointer-events-none]="isLoadingUsers()"
            [attr.aria-busy]="isLoadingUsers() ? 'true' : null"
          >
            @for (user of users(); track user.id) {
              <app-card padding="md">
                <article class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div class="min-w-0 space-y-2">
                    <div class="flex flex-wrap items-center gap-2">
                      <h2 class="text-base font-bold text-stone-900 dark:text-stone-100" dir="auto">
                        {{ user.fullName }}
                      </h2>
                      <app-badge [tone]="user.role === AdminUserRole.Admin ? 'primary' : 'neutral'">
                        {{ roleLabel(user.role) }}
                      </app-badge>
                      <app-badge [tone]="user.isActive ? 'success' : 'danger'">
                        {{ user.isActive ? 'مفعّل' : 'موقوف' }}
                      </app-badge>
                      @if (isCurrentAdmin(user)) {
                        <app-badge tone="highlight">حسابك الحالي</app-badge>
                      }
                    </div>

                    <p class="en-text text-sm text-stone-600 dark:text-stone-300">
                      {{ user.email }}
                    </p>

                    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600 tabular-nums dark:text-stone-300">
                      <span>{{ user.sourcesCount }} مصدر</span>
                      <span>{{ user.vocabularyCount }} كلمة</span>
                      <span>{{ user.grammarNotesCount }} قاعدة</span>
                      <span>{{ user.voiceRecordingsCount }} تسجيل</span>
                      <span>سلسلة {{ user.currentStreakDays }} يوم</span>
                      <bdi class="en-text text-stone-500 dark:text-stone-400">{{ user.timeZoneId }}</bdi>
                    </div>
                  </div>

                  <div class="flex shrink-0 items-center gap-2 border-t border-stone-200 pt-3 lg:border-t-0 lg:pt-0 dark:border-stone-800">
                    @if (isCurrentAdmin(user)) {
                      <span class="text-xs font-medium text-stone-500 dark:text-stone-400">
                        لا يمكن إيقاف حسابك الحالي
                      </span>
                    } @else if (user.isActive) {
                      <button
                        type="button"
                        [disabled]="updatingUserId() === user.id"
                        class="inline-flex min-h-10 items-center justify-center rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 transition-colors duration-150 hover:bg-rose-100 disabled:opacity-50 cursor-pointer dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-200 dark:hover:bg-rose-950"
                        (click)="requestUserStatusToggle(user)"
                      >
                        إيقاف الحساب
                      </button>
                    } @else {
                      <app-primary-button
                        size="sm"
                        [loading]="updatingUserId() === user.id"
                        (pressed)="requestUserStatusToggle(user)"
                      >
                        تفعيل الحساب
                      </app-primary-button>
                    }
                  </div>
                </article>
              </app-card>
            }
          </div>

          @if (usersTotalPages() > 1) {
            <nav
              aria-label="التنقل بين صفحات المستخدمين"
              class="flex flex-col items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 sm:flex-row dark:border-stone-800 dark:bg-stone-900"
            >
              <p class="text-sm text-stone-600 tabular-nums dark:text-stone-300">
                صفحة {{ usersPageNumber() }} من {{ usersTotalPages() }} · إجمالي {{ usersTotalCount() }} حساب
              </p>

              <div class="flex items-center gap-2">
                <app-secondary-button
                  size="sm"
                  [disabled]="!usersHasPreviousPage()"
                  (pressed)="goToUsersPage(usersPageNumber() - 1)"
                >
                  السابق
                </app-secondary-button>

                <app-secondary-button
                  size="sm"
                  [disabled]="!usersHasNextPage()"
                  (pressed)="goToUsersPage(usersPageNumber() + 1)"
                >
                  التالي
                </app-secondary-button>
              </div>
            </nav>
          }
        }
      }

      <!-- ========================================================= -->
      <!-- التبويب 2: إدارة المكتبة العامة ونشر/سحب المصادر -->
      <!-- ========================================================= -->
      @if (activeTab() === 'catalog') {
        <div class="space-y-6">
          <!-- المصادر المنشورة حالياً في المكتبة العامة -->
          <div class="space-y-3">
            <h2 class="text-lg font-bold text-stone-900 dark:text-stone-100">
              المصادر المنشورة حالياً في المكتبة العامة
            </h2>

            @if (isLoadingCatalog() && !catalogLoaded()) {
              <div class="grid grid-cols-1 gap-4 md:grid-cols-2" aria-busy="true">
                <app-skeleton variant="card" />
                <app-skeleton variant="card" />
              </div>
            } @else if (catalogError()) {
              <app-card padding="lg">
                <div role="alert" class="flex flex-col items-center gap-4 py-4 text-center">
                  <p class="text-sm text-rose-700 dark:text-rose-200">{{ catalogError() }}</p>
                  <app-primary-button (pressed)="loadCatalogTab()">
                    إعادة المحاولة
                  </app-primary-button>
                </div>
              </app-card>
            } @else if (catalogSources().length === 0) {
              <app-empty-state
                title="لا توجد مصادر منشورة في المكتبة العامة حالياً"
                description="يمكنك نشر أي مصدر من مصادرك الشخصية أدناه ليصبح متاحاً للاستنساخ الذكي لجميع المستخدمين."
              />
            } @else {
              <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                @for (src of catalogSources(); track src.id) {
                  <app-card padding="md">
                    <article class="flex h-full flex-col justify-between gap-4">
                      <div class="space-y-2.5">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <app-badge tone="success">منشور للجميع</app-badge>
                          <app-badge tone="neutral">{{ sourceTypeLabel(src.type) }}</app-badge>
                          <app-badge tone="primary">{{ cefrLabel(src.targetLevel) }}</app-badge>
                        </div>

                        <div class="space-y-1">
                          <h3 class="text-base font-bold text-stone-900 dark:text-stone-100" dir="auto">
                            {{ src.title }}
                          </h3>
                          <p class="text-xs text-stone-600 dark:text-stone-300" dir="auto">
                            الناشر: {{ src.ownerFullName }}
                            @if (src.authorOrCreator) {
                              <span class="mx-1 text-stone-400">·</span>
                              {{ src.authorOrCreator }}
                            }
                          </p>
                        </div>

                        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600 tabular-nums dark:text-stone-300">
                          <span>{{ src.uniqueWordsCount }} كلمة</span>
                          <span>{{ src.contextsCount }} سياق</span>
                          <span>{{ src.grammarNotesCount }} قاعدة</span>
                          <span class="font-semibold text-teal-700 dark:text-teal-300">
                            استنسخه {{ src.clonedUsersCount }} مستخدم
                          </span>
                        </div>
                      </div>

                      <div class="border-t border-stone-200 pt-3 dark:border-stone-800">
                        <app-secondary-button
                          size="sm"
                          [fullWidth]="true"
                          [disabled]="updatingSourceId() === src.id"
                          (pressed)="requestCatalogToggle(src.id, src.title, src.rowVersion, false)"
                        >
                          سحب من المكتبة العامة
                        </app-secondary-button>
                      </div>
                    </article>
                  </app-card>
                }
              </div>
            }
          </div>

          <!-- مصادر المدير الشخصية الجاهزة للنشر -->
          <div class="space-y-3 border-t border-stone-200 pt-6 dark:border-stone-800">
            <div class="space-y-0.5">
              <h2 class="text-lg font-bold text-stone-900 dark:text-stone-100">
                مصادرك الشخصية الجاهزة للنشر
              </h2>
              <p class="text-xs text-stone-600 dark:text-stone-300">
                انشر أي مصدر شخصي من مكتبتك (باستثناء الخزنة العامة) ليظهر للمستخدمين في تبويب المكتبة العامة.
              </p>
            </div>

            @if (isLoadingPublishable()) {
              <div class="grid grid-cols-1 gap-4 md:grid-cols-2" aria-busy="true">
                <app-skeleton variant="card" />
              </div>
            } @else if (publishableSources().length === 0) {
              <app-card padding="md">
                <p class="text-center text-sm text-stone-600 dark:text-stone-300">
                  لا توجد مصادر شخصية غير منشورة حالياً. أضف مصدراً جديداً من شاشة «المصادر والمكتبة» لنشره هنا.
                </p>
              </app-card>
            } @else {
              <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                @for (src of publishableSources(); track src.id) {
                  <app-card padding="md">
                    <article class="flex h-full flex-col justify-between gap-4">
                      <div class="space-y-2">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <app-badge tone="neutral">{{ sourceTypeLabel(src.type) }}</app-badge>
                          <app-badge tone="primary">{{ cefrLabel(src.targetLevel) }}</app-badge>
                        </div>

                        <h3 class="text-base font-bold text-stone-900 dark:text-stone-100" dir="auto">
                          {{ src.title }}
                        </h3>

                        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600 tabular-nums dark:text-stone-300">
                          <span>{{ src.uniqueWordsCount }} كلمة</span>
                          <span>{{ src.contextsCount }} سياق</span>
                          <span>{{ src.grammarNotesCount }} قاعدة</span>
                        </div>
                      </div>

                      <div class="border-t border-stone-200 pt-3 dark:border-stone-800">
                        <app-primary-button
                          size="sm"
                          [fullWidth]="true"
                          [loading]="updatingSourceId() === src.id"
                          (pressed)="requestCatalogToggle(src.id, src.title, src.rowVersion, true)"
                        >
                          نشر في المكتبة العامة
                        </app-primary-button>
                      </div>
                    </article>
                  </app-card>
                }
              </div>
            }
          </div>
        </div>
      }
    </section>

    <!-- تأكيد تفعيل / إيقاف حساب مستخدم -->
    <app-confirmation-dialog
      [open]="pendingUserToggle() !== null"
      [title]="pendingUserToggle()?.isActive ? 'إيقاف حساب المستخدم' : 'تفعيل حساب المستخدم'"
      [message]="userToggleConfirmMessage()"
      [confirmLabel]="pendingUserToggle()?.isActive ? 'نعم، أوقف الحساب' : 'نعم، فعّل الحساب'"
      cancelLabel="تراجع"
      [confirmVariant]="pendingUserToggle()?.isActive ? 'danger' : 'primary'"
      [loading]="updatingUserId() !== null"
      (confirmed)="confirmUserStatusToggle()"
      (cancelled)="pendingUserToggle.set(null)"
    />

    <!-- تأكيد نشر / سحب مصدر من المكتبة العامة -->
    <app-confirmation-dialog
      [open]="pendingCatalogToggle() !== null"
      [title]="pendingCatalogToggle()?.targetPublicStatus ? 'نشر المصدر في المكتبة العامة' : 'سحب المصدر من المكتبة العامة'"
      [message]="catalogToggleConfirmMessage()"
      [confirmLabel]="pendingCatalogToggle()?.targetPublicStatus ? 'نعم، انشر المصدر' : 'نعم، اسحب المصدر'"
      cancelLabel="تراجع"
      [confirmVariant]="pendingCatalogToggle()?.targetPublicStatus ? 'primary' : 'danger'"
      [loading]="updatingSourceId() !== null"
      (confirmed)="confirmCatalogToggle()"
      (cancelled)="pendingCatalogToggle.set(null)"
    />
  `,
})
export class AdminPageComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly adminService = inject(AdminService);
  private readonly sourcesService = inject(SourcesService);
  private readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly AdminUserRole = AdminUserRole;
  protected readonly userStatusFilterOptions = USER_STATUS_FILTER_OPTIONS;
  protected readonly userRoleOptions = ADMIN_USER_ROLE_OPTIONS;

  protected readonly activeTab = signal<AdminTab>('users');

  // مؤشرات النظام العامة
  protected readonly stats = signal<AdminSystemStatsDto | null>(null);
  protected readonly isLoadingStats = signal<boolean>(true);
  protected readonly statsError = signal<string | null>(null);

  // إدارة المستخدمين
  protected readonly users = signal<readonly AdminUserDto[]>([]);
  protected readonly usersPageNumber = signal<number>(1);
  protected readonly usersTotalCount = signal<number>(0);
  protected readonly usersTotalPages = signal<number>(0);
  protected readonly usersHasPreviousPage = signal<boolean>(false);
  protected readonly usersHasNextPage = signal<boolean>(false);
  protected readonly isLoadingUsers = signal<boolean>(true);
  protected readonly usersLoaded = signal<boolean>(false);
  protected readonly usersError = signal<string | null>(null);
  protected readonly pendingUserToggle = signal<AdminUserDto | null>(null);
  protected readonly updatingUserId = signal<AdminUserDto['id'] | null>(null);

  // إدارة المكتبة العامة
  protected readonly catalogSources = signal<readonly AdminCatalogSourceDto[]>([]);
  protected readonly catalogLoaded = signal<boolean>(false);
  protected readonly isLoadingCatalog = signal<boolean>(false);
  protected readonly catalogError = signal<string | null>(null);
  protected readonly ownPersonalSources = signal<readonly SourceDto[]>([]);
  protected readonly isLoadingPublishable = signal<boolean>(false);
  protected readonly pendingCatalogToggle = signal<PendingCatalogToggle | null>(null);
  protected readonly updatingSourceId = signal<AdminCatalogSourceDto['id'] | null>(null);

  protected readonly userFilterForm = this.fb.group({
    search: this.fb.nonNullable.control<string>(''),
    status: this.fb.control<UserStatusFilter | null>(null),
    role: this.fb.control<AdminUserRole | null>(null),
  });
  private readonly filterRevision = signal<number>(0);

  private readonly usersTrigger$ = new Subject<AdminUserFilterParams>();
  private usersSeq = 0;

  protected readonly hasActiveUserFilters = computed(() => {
    this.filterRevision();
    const raw = this.userFilterForm.getRawValue();
    return Boolean(raw.search.trim() || raw.status !== null || raw.role !== null);
  });

  protected readonly publishableSources = computed<readonly SourceDto[]>(() =>
    this.ownPersonalSources().filter((s) => !s.isDefaultVault && !s.isPublicCatalog),
  );

  protected readonly userToggleConfirmMessage = computed(() => {
    const target = this.pendingUserToggle();
    if (!target) return '';
    return target.isActive
      ? `سيتم إيقاف حساب «${target.fullName}» (${target.email}) وإبطال جميع جلساته النشطة فوراً.`
      : `سيتم إعادة تفعيل حساب «${target.fullName}» (${target.email}) والسماح له بتسجيل الدخول مجدداً.`;
  });

  protected readonly catalogToggleConfirmMessage = computed(() => {
    const target = this.pendingCatalogToggle();
    if (!target) return '';
    return target.targetPublicStatus
      ? `سيصبح المصدر «${target.title}» متاحاً للجميع في المكتبة العامة لاستنساخه بذكاء إلى مكتباتهم.`
      : `سيتم إخفاء المصدر «${target.title}» من المكتبة العامة دون التأثير على النسخ التي استنسخها المستخدمون سابقاً.`;
  });

  constructor() {
    this.usersTrigger$
      .pipe(
        switchMap((filters) => {
          const seq = ++this.usersSeq;
          this.isLoadingUsers.set(true);
          this.usersError.set(null);

          return this.adminService.getUsers(filters).pipe(
            catchError((error: unknown) => {
              if (seq === this.usersSeq) {
                this.usersError.set(parseHttpError(error).message);
              }
              return of(null);
            }),
            finalize(() => {
              if (seq === this.usersSeq) {
                this.isLoadingUsers.set(false);
              }
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (result !== null) {
          this.applyUsersPage(result);
        }
      });

    this.userFilterForm.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.filterRevision.update((n) => n + 1);
    });

    this.userFilterForm.controls.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.usersPageNumber.set(1);
        this.triggerUsersLoad();
      });

    this.userFilterForm.controls.status.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.usersPageNumber.set(1);
        this.triggerUsersLoad();
      });

    this.userFilterForm.controls.role.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.usersPageNumber.set(1);
        this.triggerUsersLoad();
      });
  }

  ngOnInit(): void {
    this.loadStats();
    this.triggerUsersLoad();
  }

  protected refreshAll(): void {
    this.loadStats();
    if (this.activeTab() === 'users') {
      this.triggerUsersLoad();
    } else {
      this.loadCatalogTab();
    }
  }

  protected switchTab(tab: AdminTab): void {
    this.activeTab.set(tab);
    if (tab === 'catalog' && !this.catalogLoaded() && !this.isLoadingCatalog()) {
      this.loadCatalogTab();
    }
  }

  protected tabButtonClasses(tab: AdminTab): string {
    const active = this.activeTab() === tab;
    const base =
      'flex min-h-11 flex-1 items-center justify-center rounded-xl px-4 py-2 text-sm font-medium ' +
      'transition-colors duration-150 cursor-pointer sm:flex-initial';

    return active
      ? `${base} bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200`
      : `${base} text-stone-600 hover:text-stone-900 dark:text-stone-300 dark:hover:text-stone-100`;
  }

  protected loadStats(): void {
    this.isLoadingStats.set(true);
    this.statsError.set(null);

    this.adminService
      .getSystemStats()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoadingStats.set(false)),
      )
      .subscribe({
        next: (data) => this.stats.set(data),
        error: (error: unknown) => {
          this.statsError.set(parseHttpError(error).message);
        },
      });
  }

  protected triggerUsersLoad(): void {
    const raw = this.userFilterForm.getRawValue();
    const isActive =
      raw.status === 'active' ? true : raw.status === 'disabled' ? false : null;

    this.usersTrigger$.next({
      search: raw.search.trim(),
      isActive,
      role: raw.role,
      pageNumber: this.usersPageNumber(),
      pageSize: USERS_PAGE_SIZE,
    });
  }

  protected resetUserFilters(): void {
    this.userFilterForm.reset({ search: '', status: null, role: null }, { emitEvent: false });
    this.filterRevision.update((n) => n + 1);
    this.usersPageNumber.set(1);
    this.triggerUsersLoad();
  }

  protected goToUsersPage(nextPage: number): void {
    if (nextPage < 1 || (this.usersTotalPages() > 0 && nextPage > this.usersTotalPages())) {
      return;
    }
    this.usersPageNumber.set(nextPage);
    this.triggerUsersLoad();
  }

  protected isCurrentAdmin(user: AdminUserDto): boolean {
    const currentEmail = this.authService.user()?.email?.toLowerCase();
    return Boolean(currentEmail && user.email.toLowerCase() === currentEmail);
  }

  protected requestUserStatusToggle(user: AdminUserDto): void {
    if (this.isCurrentAdmin(user) || this.updatingUserId() !== null) return;
    this.pendingUserToggle.set(user);
  }

  protected confirmUserStatusToggle(): void {
    const target = this.pendingUserToggle();
    if (!target || this.updatingUserId() !== null) return;

    const nextActive = !target.isActive;
    this.updatingUserId.set(target.id);

    this.adminService
      .setUserActiveStatus(target.id, { isActive: nextActive })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.updatingUserId.set(null)),
      )
      .subscribe({
        next: (updated) => {
          this.pendingUserToggle.set(null);
          this.users.update((list) =>
            list.map((item) => (item.id === updated.id ? updated : item)),
          );
          this.toastService.success(
            updated.isActive ? 'تم تفعيل حساب المستخدم بنجاح.' : 'تم إيقاف حساب المستخدم وإبطال جلساته.',
          );
          this.loadStats();
        },
        error: (error: unknown) => {
          this.pendingUserToggle.set(null);
          this.toastService.error(parseHttpError(error).message);
        },
      });
  }

  protected loadCatalogTab(): void {
    this.isLoadingCatalog.set(true);
    this.catalogError.set(null);

    this.adminService
      .getPublicCatalogSources()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoadingCatalog.set(false)),
      )
      .subscribe({
        next: (sources) => {
          this.catalogSources.set(sources);
          this.catalogLoaded.set(true);
        },
        error: (error: unknown) => {
          this.catalogError.set(parseHttpError(error).message);
        },
      });

    this.isLoadingPublishable.set(true);
    this.sourcesService
      .getSources()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoadingPublishable.set(false)),
      )
      .subscribe({
        next: (sources) => this.ownPersonalSources.set(sources),
        error: () => {
          // نكتفي بعدم عرض المصادر الشخصية عند تعذّر جلبها
        },
      });
  }

  protected requestCatalogToggle(
    id: AdminCatalogSourceDto['id'],
    title: string,
    rowVersion: string,
    targetPublicStatus: boolean,
  ): void {
    if (this.updatingSourceId() !== null) return;
    this.pendingCatalogToggle.set({ id, title, rowVersion, targetPublicStatus });
  }

  protected confirmCatalogToggle(): void {
    const target = this.pendingCatalogToggle();
    if (!target || this.updatingSourceId() !== null) return;

    this.updatingSourceId.set(target.id);

    this.adminService
      .setSourcePublicStatus(target.id, {
        isPublicCatalog: target.targetPublicStatus,
        rowVersion: target.rowVersion,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.updatingSourceId.set(null)),
      )
      .subscribe({
        next: () => {
          this.pendingCatalogToggle.set(null);
          this.toastService.success(
            target.targetPublicStatus
              ? 'تم نشر المصدر في المكتبة العامة بنجاح.'
              : 'تم سحب المصدر من المكتبة العامة بنجاح.',
          );
          this.loadCatalogTab();
          this.loadStats();
        },
        error: (error: unknown) => {
          this.pendingCatalogToggle.set(null);
          const parsed = parseHttpError(error);
          if (parsed.isConcurrencyConflict) {
            this.toastService.warning(
              'تم تحديث حالة هذا المصدر في نافذة أخرى. تم تحديث القائمة بأحدث نسخة.',
            );
            this.loadCatalogTab();
            return;
          }
          this.toastService.error(parsed.message);
        },
      });
  }

  protected roleLabel(role: AdminUserRole): string {
    return ADMIN_USER_ROLE_LABELS[role] ?? String(role);
  }

  protected sourceTypeLabel(type: SourceType): string {
    return SOURCE_TYPE_LABELS[type] ?? 'مصدر';
  }

  protected cefrLabel(level: CefrLevel): string {
    return CEFR_LEVEL_LABELS[level] ?? '';
  }

  private applyUsersPage(result: PagedResult<AdminUserDto>): void {
    this.usersLoaded.set(true);
    this.users.set(result.items);
    this.usersPageNumber.set(result.pageNumber);
    this.usersTotalCount.set(result.totalCount);
    this.usersTotalPages.set(result.totalPages);
    this.usersHasPreviousPage.set(result.hasPreviousPage);
    this.usersHasNextPage.set(result.hasNextPage);
  }
}