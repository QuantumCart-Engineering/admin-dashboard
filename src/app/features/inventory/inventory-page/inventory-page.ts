import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime, distinctUntilChanged, firstValueFrom } from 'rxjs';
import { DatePipe } from '@angular/common';
import { ProductApi } from '../../../core/api/product-api';
import { InventoryApi } from '../../../core/api/inventory-api';
import type { Product } from '../../../core/models/catalog';
import type { Inventory, InventoryAdjustment } from '../../../core/models/inventory';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { Skeleton } from '../../../shared/components/skeleton/skeleton';
import { formatCurrency } from '../../../core/utils/money';
import { NotificationService } from '../../../core/services/notification.service';

type LoadState = 'idle' | 'loading' | 'loaded' | 'not-found' | 'unavailable' | 'error';

@Component({
  selector: 'app-inventory-page',
  standalone: true,
  imports: [ReactiveFormsModule, EmptyState, ErrorState, Skeleton, DatePipe],
  templateUrl: './inventory-page.html',
  styleUrl: './inventory-page.css',
})
export class InventoryPage {
  private readonly productApi = inject(ProductApi);
  private readonly inventoryApi = inject(InventoryApi);
  private readonly notify = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly adjustForm = new FormGroup({
    delta: new FormControl<number | null>(null, {
      validators: [Validators.required, Validators.pattern(/^-?\d+$/)],
    }),
    reason: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(255)],
    }),
  });

  readonly results = signal<Product[]>([]);
  readonly searching = signal(false);
  readonly searched = signal(false);

  readonly selected = signal<Product | null>(null);
  readonly inventory = signal<Inventory | null>(null);
  readonly adjustments = signal<InventoryAdjustment[]>([]);
  readonly state = signal<LoadState>('idle');
  readonly errorMessage = signal('');
  readonly adjusting = signal(false);

  readonly formatCurrency = formatCurrency;

  constructor() {
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((term) => void this.search(term));
  }

  private async search(term: string) {
    const query = term.trim();
    if (!query) {
      this.results.set([]);
      this.searched.set(false);
      return;
    }

    this.searching.set(true);
    try {
      const page = await firstValueFrom(this.productApi.list({ search: query, limit: 8 }));
      this.results.set(page.data);
      this.searched.set(true);
    } catch {
      this.results.set([]);
      this.searched.set(true);
    } finally {
      this.searching.set(false);
    }
  }

  async select(product: Product) {
    this.selected.set(product);
    this.state.set('loading');
    this.inventory.set(null);
    this.adjustments.set([]);
    this.errorMessage.set('');
    this.adjustForm.reset({ delta: null, reason: '' });

    await this.loadInventory(product.id);
  }

  async loadInventory(productId: string) {
    try {
      const [inventory, history] = await Promise.all([
        firstValueFrom(this.inventoryApi.getByProduct(productId)),
        firstValueFrom(this.inventoryApi.listAdjustments(productId, 20, 0)).catch(() => ({
          adjustments: [],
          total: 0,
          limit: 20,
          offset: 0,
        })),
      ]);
      this.inventory.set(inventory);
      this.adjustments.set(history.adjustments);
      this.state.set('loaded');
    } catch (err) {
      if (err instanceof HttpErrorResponse) {
        if (err.status === 404) {
          this.state.set('not-found');
          return;
        }
        if (err.status === 0 || err.status >= 500) {
          this.state.set('unavailable');
          this.errorMessage.set('The inventory service is not reachable right now.');
          return;
        }
      }
      this.state.set('error');
      this.errorMessage.set('Inventory could not be loaded for this product.');
    }
  }

  async retrySelected() {
    const product = this.selected();
    if (!product) return;
    this.state.set('loading');
    this.errorMessage.set('');
    await this.loadInventory(product.id);
  }

  async submitAdjustment() {
    const product = this.selected();
    const inventory = this.inventory();
    if (!product || !inventory || this.adjusting()) return;

    const deltaControl = this.adjustForm.controls.delta;
    const reasonControl = this.adjustForm.controls.reason;
    this.adjustForm.markAllAsTouched();
    if (this.adjustForm.invalid) return;

    const delta = Number(deltaControl.value);
    const reason = reasonControl.value.trim();
    if (!Number.isInteger(delta) || delta === 0) {
      deltaControl.setErrors({ nonZeroInteger: true });
      return;
    }
    if (!reason) {
      reasonControl.setErrors({ required: true });
      return;
    }
    if (inventory.available_quantity + delta < 0) {
      deltaControl.setErrors({ insufficient: true });
      return;
    }

    this.adjusting.set(true);
    try {
      const result = await firstValueFrom(
        this.inventoryApi.adjust(product.id, { delta, reason }),
      );
      this.inventory.set(result.inventory);
      this.adjustments.update((list) => [result.adjustment, ...list].slice(0, 20));
      this.adjustForm.reset({ delta: null, reason: '' });
      this.notify.showSuccess('Stock adjusted successfully.');
    } catch (err) {
      if (err instanceof HttpErrorResponse) {
        const msg = err.error?.message || err.error?.error?.message;
        this.notify.showError(msg || 'Failed to adjust stock. Please try again.');
      } else {
        this.notify.showError('Failed to adjust stock. Please try again.');
      }
    } finally {
      this.adjusting.set(false);
    }
  }

  clearSelection() {
    this.selected.set(null);
    this.inventory.set(null);
    this.adjustments.set([]);
    this.state.set('idle');
    this.errorMessage.set('');
    this.adjustForm.reset({ delta: null, reason: '' });
  }

  totalStock(inv: Inventory | null): number {
    if (!inv) return 0;
    return inv.available_quantity + inv.reserved_quantity;
  }

  deltaError(): string {
    const c = this.adjustForm.controls.delta;
    if (c.errors?.['required'] || c.errors?.['pattern'] || c.errors?.['nonZeroInteger']) {
      return 'Enter a non-zero integer (e.g. 10 or -5).';
    }
    if (c.errors?.['insufficient']) return 'Adjustment would make available stock negative.';
    return 'Invalid delta.';
  }

  reasonError(): string {
    const c = this.adjustForm.controls.reason;
    if (c.errors?.['required']) return 'Reason is required.';
    if (c.errors?.['maxlength']) return 'Reason must be 255 characters or fewer.';
    return 'Invalid reason.';
  }
}
