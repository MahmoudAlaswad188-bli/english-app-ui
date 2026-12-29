import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

export type NavigationItemLayout = 'sidebar' | 'bottom';

@Component({
  selector: 'app-navigation-item',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <a
      [routerLink]="route()"
      [routerLinkActive]="activeClasses()"
      [routerLinkActiveOptions]="activeOptions()"
      ariaCurrentWhenActive="page"
      [class]="baseClasses()"
    >
      <span class="relative inline-flex shrink-0 items-center justify-center" aria-hidden="true">
        <ng-content />
        @if (layout() === 'bottom' && formattedBadge()) {
          <span
            class="absolute -top-1.5 -end-2.5 inline-flex min-w-4.5 items-center justify-center rounded-full bg-teal-700 px-1 text-[11px] font-semibold leading-4 text-white dark:bg-teal-500 dark:text-stone-950"
          >
            {{ formattedBadge() }}
          </span>
        }
      </span>

      <span [class]="labelClasses()">{{ label() }}</span>

      @if (layout() === 'sidebar' && formattedBadge()) {
        <span
          class="ms-auto inline-flex min-w-6 items-center justify-center rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800 tabular-nums dark:bg-teal-950 dark:text-teal-200"
        >
          {{ formattedBadge() }}
        </span>
      }
    </a>
  `,
})
export class UiNavigationItemComponent {
  readonly route = input.required<string | readonly string[]>();
  readonly label = input.required<string>();
  readonly layout = input<NavigationItemLayout>('sidebar');
  readonly exact = input<boolean>(false);
  readonly badgeCount = input<number | null>(null);

  protected readonly activeOptions = computed(() => ({ exact: this.exact() }));

  // تقليص الأعداد الكبيرة جداً حتى لا يتشوّه شكل شارة التنقل
  protected readonly formattedBadge = computed<string | null>(() => {
    const count = this.badgeCount();
    if (count === null || count <= 0) {
      return null;
    }
    return count > 99 ? '99+' : String(count);
  });

  protected readonly baseClasses = computed(() => {
    if (this.layout() === 'bottom') {
      return (
        'flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 ' +
        'text-stone-600 transition-colors duration-150 hover:text-stone-900 ' +
        'dark:text-stone-300 dark:hover:text-stone-100'
      );
    }

    return (
      'flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-start font-medium ' +
      'text-stone-700 transition-colors duration-150 hover:bg-stone-100 hover:text-stone-900 ' +
      'dark:text-stone-200 dark:hover:bg-stone-800/80 dark:hover:text-stone-100'
    );
  });

  protected readonly activeClasses = computed(() => {
    if (this.layout() === 'bottom') {
      return 'text-teal-700 dark:text-teal-300 font-semibold';
    }

    return 'bg-teal-50 text-teal-800 hover:bg-teal-50 dark:bg-teal-950 dark:text-teal-200 dark:hover:bg-teal-950';
  });

  protected readonly labelClasses = computed(() =>
    this.layout() === 'bottom' ? 'text-xs leading-tight truncate max-w-full' : 'text-[15px] truncate',
  );
}