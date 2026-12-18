import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { ProductPayload, ProductRecord, ProductService } from '../../core/services/product.service';

@Component({
  selector: 'app-product',
  imports: [CommonModule, FormsModule],
  templateUrl: './product.component.html',
  styleUrl: './product.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductComponent {
  private readonly productService = inject(ProductService);
  readonly authStore = inject(AuthStore);

  readonly products = signal<ProductRecord[]>([]);
  readonly searchQuery = signal('');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly statusMessage = signal<string | null>(null);

  // Form state (used for both Add and Edit)
  readonly editingId = signal<string | number | null>(null);
  readonly name = signal('');
  readonly description = signal('');
  readonly price = signal<number>(0);
  readonly stockQuantity = signal<number>(0);
  readonly categoryId = signal<string>('1');

  readonly canManageProducts = computed(() => {
    const role = this.authStore.currentUser()?.role;
    return role === 'seller' || role === 'admin';
  });

  readonly filteredProducts = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const list = this.products();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        String(p.categoryId).toLowerCase().includes(q)
    );
  });

  ngOnInit(): void {
    this.loadProducts();
  }

  loadProducts(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.productService
      .getAll()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (rows) => this.products.set(rows),
        error: () => this.errorMessage.set('Could not load products from http://localhost:5001/products.'),
      });
  }

  startEdit(item: ProductRecord): void {
    if (!this.canManageProducts()) return;
    this.editingId.set(item.id);
    this.name.set(item.name);
    this.description.set(item.description);
    this.price.set(item.price);
    this.stockQuantity.set(item.stockQuantity);
    this.categoryId.set(String(item.categoryId));
    this.statusMessage.set(null);
    this.errorMessage.set(null);
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.name.set('');
    this.description.set('');
    this.price.set(0);
    this.stockQuantity.set(0);
    this.categoryId.set('1');
  }

  saveProduct(): void {
    if (!this.canManageProducts()) return;
    const user = this.authStore.currentUser();
    if (!user) return;

    const cleanName = this.name().trim();
    if (!cleanName) {
      this.errorMessage.set('Product name is required.');
      return;
    }

    const payload: ProductPayload = {
      name: cleanName,
      description: this.description().trim(),
      price: Number(this.price()) || 0,
      stockQuantity: Math.max(0, Math.floor(Number(this.stockQuantity()) || 0)),
      categoryId: this.categoryId().trim() || '1',
      sellerId: this.editingId() ? this.getExistingSellerId() : user.id,
    };

    this.saving.set(true);
    this.errorMessage.set(null);
    this.statusMessage.set(null);

    const id = this.editingId();
    const request$ = id !== null
      ? this.productService.update(id, payload)
      : this.productService.create(payload);

    request$
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (saved) => {
          if (id !== null) {
            this.products.update((list) => list.map((p) => (p.id === id ? saved : p)));
            this.statusMessage.set(`Updated "${saved.name}".`);
          } else {
            this.products.update((list) => [...list, saved]);
            this.statusMessage.set(`Added "${saved.name}".`);
          }
          this.cancelEdit();
        },
        error: () => this.errorMessage.set('Failed to save product.'),
      });
  }

  deleteProduct(item: ProductRecord): void {
    if (!this.canManageProducts()) return;

    this.saving.set(true);
    this.errorMessage.set(null);
    this.statusMessage.set(null);

    this.productService
      .delete(item.id)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          this.products.update((list) => list.filter((p) => p.id !== item.id));
          if (this.editingId() === item.id) {
            this.cancelEdit();
          }
          this.statusMessage.set(`Deleted "${item.name}".`);
        },
        error: () => this.errorMessage.set('Failed to delete product.'),
      });
  }

  private getExistingSellerId(): string | number {
    const id = this.editingId();
    const existing = this.products().find((p) => p.id === id);
    return existing?.sellerId ?? this.authStore.currentUser()?.id ?? 0;
  }
}
