import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AppRole, AuthStore } from '../../core/auth/auth.store';
import { AuthApi } from '../../core/services/auth-api';

@Component({
  selector: 'app-signup',
  imports: [FormsModule, RouterLink],
  templateUrl: './signup.component.html',
  styleUrl: './signup.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignupComponent {
private readonly authApi = inject(AuthApi);
  private readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);

  readonly name = signal('');
  readonly email = signal('');
  readonly password = signal('');
  readonly role = signal<AppRole>('customer');
  readonly address = signal('');
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  onSubmit(): void {
    this.errorMessage.set(null);
    if (!this.name().trim() || !this.email().trim() || !this.password()) {
      this.errorMessage.set('Name, email, and password are required.');
      return;
    }

    this.loading.set(true);
    this.authApi
      .signup({
        name: this.name(),
        email: this.email(),
        password: this.password(),
        role: this.role(),
        address: this.address().trim() || undefined,
      })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (user) => {
          this.authStore.setUser(user);
          const target = user.role === 'admin' ? '/customers' : '/products';
          void this.router.navigate([target]);
        },
        error: (err: Error) => {
          this.errorMessage.set(err.message || 'Signup failed.');
        },
      });
  }
}
