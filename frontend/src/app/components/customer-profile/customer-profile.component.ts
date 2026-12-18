import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { CustomerProfileService } from '../../core/services/customer-profile.services';

@Component({
  selector: 'app-customer-profile',
  imports: [FormsModule],
  templateUrl: './customer-profile.component.html',
  styleUrl: './customer-profile.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CustomerProfileComponent {
private readonly profileService = inject(CustomerProfileService);
  readonly authStore = inject(AuthStore);

  readonly name = signal('');
  readonly email = signal('');
  readonly address = signal('');

  readonly originalName = signal('');
  readonly originalEmail = signal('');
  readonly originalAddress = signal('');

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly statusMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  private loadedUserId: number | string | null = null;

  readonly isDirty = computed(
    () =>
      this.name().trim() !== this.originalName() ||
      this.email().trim().toLowerCase() !== this.originalEmail() ||
      this.address().trim() !== this.originalAddress()
  );

  constructor() {
    effect(() => {
      const user = this.authStore.currentUser();
      if (!user) {
        this.loadedUserId = null;
        return;
      }
      if (this.loadedUserId === user.id) {
        return;
      }
      this.loadedUserId = user.id;
      this.seedFromStore(user.name, user.email, user.address ?? '');
      this.fetchLatestProfile();
    });
  }

  fetchLatestProfile(): void {
    const user = this.authStore.currentUser();
    if (!user) return;

    this.loading.set(true);
    this.errorMessage.set(null);

    this.profileService
      .getProfile(user)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (record) => {
          this.seedFromStore(record.name, record.email, record.address ?? '');
        },
        error: () => {
          this.errorMessage.set('Could not load customer profile from API.');
        },
      });
  }

  resetForm(): void {
    this.name.set(this.originalName());
    this.email.set(this.originalEmail());
    this.address.set(this.originalAddress());
    this.statusMessage.set(null);
    this.errorMessage.set(null);
  }

  saveProfile(): void {
    const user = this.authStore.currentUser();
    if (!user || !this.isDirty()) return;

    const trimmedName = this.name().trim();
    const trimmedEmail = this.email().trim().toLowerCase();
    if (!trimmedName || !trimmedEmail) {
      this.errorMessage.set('Name and email are required.');
      return;
    }

    this.saving.set(true);
    this.statusMessage.set(null);
    this.errorMessage.set(null);

    const payload = {
      name: trimmedName,
      email: trimmedEmail,
      address: this.address().trim(),
    };

    this.profileService
      .updateProfile(user, payload)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (saved) => {
          const nextName = saved.name ?? payload.name;
          const nextEmail = saved.email ?? payload.email;
          const nextAddress = saved.address ?? payload.address;

          this.seedFromStore(nextName, nextEmail, nextAddress);
          this.authStore.setUser({
            ...user,
            name: nextName,
            email: nextEmail,
            address: nextAddress,
          });
          this.statusMessage.set('Profile saved.');
        },
        error: () => {
          this.errorMessage.set('Failed to update profile.');
        },
      });
  }

  private seedFromStore(name: string, email: string, address: string): void {
    const cleanEmail = email.trim().toLowerCase();
    this.name.set(name);
    this.email.set(cleanEmail);
    this.address.set(address);

    this.originalName.set(name.trim());
    this.originalEmail.set(cleanEmail);
    this.originalAddress.set(address.trim());
  }
}
