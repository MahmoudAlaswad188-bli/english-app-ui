import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { UiBadgeComponent } from '../ui-badge/ui-badge.component';
import { UiCardComponent } from '../ui-card/ui-card.component';

@Component({
  selector: 'app-feature-placeholder',
  imports: [UiCardComponent, UiBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto max-w-2xl space-y-4">
      <app-card padding="lg">
        <div class="space-y-3">
          <app-badge tone="primary">قيد البناء</app-badge>
          <h1 class="text-2xl font-bold text-stone-900 dark:text-stone-100">
            {{ title }}
          </h1>
          <p class="text-sm leading-relaxed text-stone-600 dark:text-stone-300">
            {{ description }}
          </p>
        </div>
      </app-card>
    </section>
  `,
})
export class FeaturePlaceholderComponent {
  private readonly route = inject(ActivatedRoute);

  protected readonly title =
    (this.route.snapshot.data['title'] as string | undefined) ?? 'قسم قيد التطوير';
  protected readonly description =
    (this.route.snapshot.data['description'] as string | undefined) ??
    'سيُبنى هذا القسم في المرحلة المخصصة له وفق خطة التنفيذ.';
}