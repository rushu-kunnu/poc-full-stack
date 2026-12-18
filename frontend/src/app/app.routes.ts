// src/app/app.routes.ts
import { Routes } from '@angular/router';
import { requireAuthGuard, requireRoleGuard } from './core/auth/auth.guard';
import { LoginComponent } from './components/login/login.component';
import { SignupComponent } from './components/signup/signup.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: 'login', component: LoginComponent },
  { path: 'signup', component: SignupComponent },
  {
    path: 'products',
    canActivate: [requireAuthGuard],
    loadComponent: () =>
      import('./components/product/product.component').then((m) => m.ProductComponent),
  },
  {
    path: 'customers/profile',
    canActivate: [requireRoleGuard(['customer'])],
    loadComponent: () =>
      import('./components/customer-profile/customer-profile.component').then(
      (m) => m.CustomerProfileComponent
    ),
  },
  {
    path: 'customers',
    canActivate: [requireRoleGuard(['admin'])],
    loadComponent: () =>
      import('./components/customer/customer.component').then((m) => m.CustomerComponent),
  },
  { path: '**', redirectTo: 'login' },
];