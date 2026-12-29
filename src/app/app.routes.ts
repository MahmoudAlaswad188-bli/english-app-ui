import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { AppShellComponent } from './core/layout/app-shell/app-shell.component';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/pages/login/login.component').then((m) => m.LoginComponent),
    title: 'تسجيل الدخول | مساعدي الشخصي',
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/pages/register/register.component').then((m) => m.RegisterComponent),
    title: 'إنشاء حساب | مساعدي الشخصي',
  },
  {
    path: '',
    component: AppShellComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
    {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/pages/dashboard/dashboard.component').then(
            (m) => m.DashboardComponent,
          ),
        title: 'الرئيسية | مساعدي الشخصي',
      },
   {
        path: 'settings',
        loadComponent: () =>
          import('./features/settings/pages/settings/settings.component').then(
            (m) => m.SettingsComponent,
          ),
        title: 'الحساب والتفضيلات | مساعدي الشخصي',
      },
    {
        path: 'sources',
        loadComponent: () =>
          import('./features/sources/pages/sources/sources.component').then(
            (m) => m.SourcesPageComponent,
          ),
        title: 'المصادر والمكتبة العامة | مساعدي الشخصي',
      },
    {
        path: 'vocabulary',
        loadComponent: () =>
          import('./features/vocabulary/pages/vocabulary/vocabulary.component').then(
            (m) => m.VocabularyPageComponent,
          ),
        title: 'خزنة المفردات | مساعدي الشخصي',
      },
     {
        path: 'grammar',
        loadComponent: () =>
          import('./features/grammar/pages/grammar/grammar.component').then(
            (m) => m.GrammarPageComponent,
          ),
        title: 'بوابة القواعد | مساعدي الشخصي',
      },
      {
        path: 'practice',
        loadComponent: () =>
          import('./features/practice/pages/practice/practice.component').then(
            (m) => m.PracticePageComponent,
          ),
        title: 'المراجعة اليومية | مساعدي الشخصي',
      },
   {
        path: 'recordings',
        loadComponent: () =>
          import('./features/recordings/pages/recordings/recordings.component').then(
            (m) => m.RecordingsPageComponent,
          ),
        title: 'مختبر النطق | مساعدي الشخصي',
      },
     {
        path: 'admin',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/pages/admin/admin.component').then(
            (m) => m.AdminPageComponent,
          ),
        title: 'لوحة الإدارة | مساعدي الشخصي',
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
