import { computed, Injectable, signal } from '@angular/core';

export type AppRole = 'customer' | 'seller' | 'admin';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: AppRole;
  address?: string;
}

export interface NavItem {
  label: string;
  path: string;
  roles: Array<AppRole | 'guest'>;
}

export const ALL_NAV_ITEMS: NavItem[] = [
  { label: 'Login', path: '/login', roles: ['guest'] },
  { label: 'Signup', path: '/signup', roles: ['guest'] },
  { label: 'Products', path: '/products', roles: ['customer', 'seller', 'admin'] },
  { label: 'My Profile', path: '/customers/profile', roles: ['customer'] },
  { label: 'Customers', path: '/customers', roles: ['admin'] },
];

@Injectable({ providedIn: 'root' })
export class AuthStore {
  readonly currentUser = signal<AuthUser | null>(null);

  readonly role = computed<AppRole | null>(() => this.currentUser()?.role ?? null);
  readonly isLoggedIn = computed(() => this.currentUser() !== null);

  readonly visibleNavItems = computed<NavItem[]>(() => {
    const activeRole = this.role() ?? 'guest';
    return ALL_NAV_ITEMS.filter((item) => item.roles.includes(activeRole));
  });

  setUser(user: AuthUser | null): void {
    this.currentUser.set(user);
  }

  logout(): void {
    this.currentUser.set(null);
  }
}