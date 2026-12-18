import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { AuthApi } from '../../core/services/auth-api';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
private readonly authApi = inject(AuthApi);
  private readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);

  readonly email = signal('');
  readonly password = signal('');
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  onSubmit(): void {
    this.errorMessage.set(null);
    if (!this.email().trim() || !this.password()) {
      this.errorMessage.set('Please enter both email and password.');
      return;
    }

    this.loading.set(true);
    this.authApi
      .login(this.email(), this.password())
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (user) => {
          this.authStore.setUser(user);
          const target = user.role === 'admin' ? '/customers' : '/products';
          void this.router.navigate([target]);
        },
        error: (err: Error) => {
          this.errorMessage.set(err.message || 'Login failed.');
        },
      });
  }
}
