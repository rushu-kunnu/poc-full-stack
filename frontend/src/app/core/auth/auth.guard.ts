import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AppRole, AuthStore } from './auth.store';

export const requireAuthGuard: CanActivateFn = () => {
  const authStore = inject(AuthStore);
  const router = inject(Router);
  return authStore.isLoggedIn() ? true : router.createUrlTree(['/login']);
};

export function requireRoleGuard(allowedRoles: AppRole[]): CanActivateFn {
  return () => {
    const authStore = inject(AuthStore);
    const router = inject(Router);
    if (!authStore.isLoggedIn()) {
      return router.createUrlTree(['/login']);
    }
    const currentRole = authStore.role();
    if (currentRole && allowedRoles.includes(currentRole)) {
      return true;
    }
    return router.createUrlTree(['/products']);
  };
}