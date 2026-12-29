import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeService } from './core/services/theme.service';
import { UiToastContainerComponent } from './shared/components/ui-toast-container/ui-toast-container.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, UiToastContainerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <router-outlet />
    <app-toast-container />
  `,
})
export class App {
  // تفعيل خدمة المظهر عند بدء التطبيق لمتابعة إعدادات النظام تلقائياً
  protected readonly themeService = inject(ThemeService);
}