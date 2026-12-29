import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  if (authService.isAuthenticated()) {
    return true;
  }

  const router = inject(Router);
  const queryParams =
    state.url && state.url !== '/' && state.url !== '/dashboard'
      ? { returnUrl: state.url }
      : undefined;

  return router.createUrlTree(['/login'], { queryParams });
};