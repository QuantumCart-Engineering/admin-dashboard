import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged, firstValueFrom } from 'rxjs';
import { OrderApi } from '../../../core/api/order-api';
import type { AdminOrder, DeliveryStatus, OrderStatus } from '../../../core/models/order';
import { extractErrorMessage } from '../../../core/models/api';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { Skeleton } from '../../../shared/components/skeleton/skeleton';
import {
  StatusSelect,
  type StatusSelectOption,
} from '../../../shared/components/status-select/status-select';
import { formatCurrency } from '../../../core/utils/money';
import {
  deliveryStatusLabel,
  deliveryStatusTone,
  nextDeliveryStatuses,
  nextOrderStatuses,
  orderStatusLabel,
  orderStatusTone,
  paymentStatusLabel,
  paymentStatusTone,
  refundStatusLabel,
  refundStatusTone,
} from '../../../core/utils/order-status';
import { toneClass } from '../../../core/utils/status';

const PAGE_SIZE = 10;

@Component({
  selector: 'app-orders-page',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule, EmptyState, ErrorState, Skeleton, StatusSelect],
  templateUrl: './orders-page.html',
  styleUrl: './orders-page.css',
})
export class OrdersPage implements OnInit {
  private readonly orderApi = inject(OrderApi);
  private readonly notify = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly destroyRef = inject(DestroyRef);

  readonly searchControl = new FormControl('', { nonNullable: true });

  readonly orders = signal<AdminOrder[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly pageIndex = signal(1);
  readonly totalPages = signal(0);
  readonly total = signal(0);

  readonly statusFilter = signal<OrderStatus | ''>('');
  readonly deliveryFilter = signal<DeliveryStatus | ''>('');

  readonly viewing = signal<AdminOrder | null>(null);
  readonly detailLoading = signal(false);
  readonly detailError = signal(false);
  readonly actionError = signal('');
  readonly savingStatus = signal(false);
  readonly savingDelivery = signal(false);

  readonly selectedStatus = signal<OrderStatus | ''>('');
  readonly selectedDelivery = signal<DeliveryStatus | ''>('');

  readonly statusOptions: OrderStatus[] = ['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED'];
  readonly deliveryOptions: DeliveryStatus[] = ['NOT_SHIPPED', 'SHIPPED', 'DELIVERED'];

  readonly toneClass = toneClass;
  readonly formatCurrency = formatCurrency;
  readonly orderStatusLabel = orderStatusLabel;
  readonly orderStatusTone = orderStatusTone;
  readonly deliveryStatusLabel = deliveryStatusLabel;
  readonly deliveryStatusTone = deliveryStatusTone;
  readonly paymentStatusLabel = paymentStatusLabel;
  readonly paymentStatusTone = paymentStatusTone;
  readonly refundStatusLabel = refundStatusLabel;
  readonly refundStatusTone = refundStatusTone;

  ngOnInit(): void {
    void this.load();

    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.pageIndex.set(1);
        void this.load();
      });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);

    try {
      const page = await firstValueFrom(
        this.orderApi.list({
          search: this.searchControl.value.trim() || undefined,
          status: this.statusFilter() || undefined,
          deliveryStatus: this.deliveryFilter() || undefined,
          page: this.pageIndex(),
          pageSize: PAGE_SIZE,
        }),
      );

      this.orders.set(page.data);
      this.total.set(page.pagination.totalItems);
      this.totalPages.set(page.pagination.totalPages);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  onStatusChange(value: string): void {
    this.statusFilter.set(value as OrderStatus | '');
    this.pageIndex.set(1);
    void this.load();
  }

  onDeliveryChange(value: string): void {
    this.deliveryFilter.set(value as DeliveryStatus | '');
    this.pageIndex.set(1);
    void this.load();
  }

  nextPage(): void {
    if (this.pageIndex() >= this.totalPages()) {
      return;
    }
    this.pageIndex.update((page) => page + 1);
    void this.load();
  }

  previousPage(): void {
    if (this.pageIndex() <= 1) {
      return;
    }
    this.pageIndex.update((page) => Math.max(1, page - 1));
    void this.load();
  }

  customerName(order: AdminOrder): string {
    return order.receiverName?.trim() || 'Guest customer';
  }

  itemCount(order: AdminOrder): number {
    return (order.items ?? []).reduce((sum, item) => sum + item.quantity, 0);
  }

  deliveryLines(order: AdminOrder): string[] {
    const lines = [
      order.addressLine1,
      order.addressLine2,
      [order.city, order.state, order.postalCode].filter(Boolean).join(', '),
      order.country,
    ]
      .map((line) => line?.trim())
      .filter((line): line is string => Boolean(line));

    if (lines.length === 0) {
      return order.deliveryAddress?.trim() ? [order.deliveryAddress.trim()] : [];
    }

    return lines;
  }

  orderStatusOptions(order: AdminOrder): OrderStatus[] {
    return nextOrderStatuses(order.status);
  }

  deliveryStatusOptions(order: AdminOrder): DeliveryStatus[] {
    return nextDeliveryStatuses(order.status, order.deliveryStatus);
  }

  orderStatusMenuOptions(order: AdminOrder): StatusSelectOption[] {
    return this.orderStatusOptions(order).map((status) => ({
      value: status,
      label: orderStatusLabel(status),
      tone: orderStatusTone(status),
      danger: status === 'CANCELLED',
      hint:
        status === 'CONFIRMED'
          ? 'Requires a successful payment'
          : status === 'CANCELLED'
            ? 'Releases reserved stock and refunds paid orders'
            : undefined,
    }));
  }

  deliveryStatusMenuOptions(order: AdminOrder): StatusSelectOption[] {
    return this.deliveryStatusOptions(order).map((status) => ({
      value: status,
      label: deliveryStatusLabel(status),
      tone: deliveryStatusTone(status),
      hint:
        status === 'SHIPPED'
          ? 'Marks the order as handed to delivery'
          : 'Confirms the customer received the order',
    }));
  }

  orderStatusHint(order: AdminOrder): string {
    if (order.status === 'CANCELLED') {
      return 'This order is cancelled. Order status cannot be changed further.';
    }

    if (order.status === 'PENDING_PAYMENT') {
      return 'Confirm only after payment succeeds, or cancel to release reserved stock.';
    }

    return 'Cancelling this confirmed order releases reserved stock and refunds any successful payment.';
  }

  deliveryStatusHint(order: AdminOrder): string {
    if (order.status === 'CANCELLED') {
      return 'Delivery status cannot be changed for a cancelled order.';
    }

    if (order.status !== 'CONFIRMED') {
      return 'Delivery updates become available once the order is confirmed.';
    }

    if (order.deliveryStatus === 'DELIVERED') {
      return 'This order has been delivered. Delivery status cannot be changed further.';
    }

    if (order.deliveryStatus === 'SHIPPED') {
      return 'Mark the order as delivered once the customer receives it.';
    }

    return 'Mark the order as shipped when it leaves the warehouse.';
  }

  onSelectedStatusChange(value: string): void {
    this.selectedStatus.set(value as OrderStatus | '');
  }

  onSelectedDeliveryChange(value: string): void {
    this.selectedDelivery.set(value as DeliveryStatus | '');
  }

  async openDetails(order: AdminOrder): Promise<void> {
    this.viewing.set(order);
    this.detailLoading.set(true);
    this.detailError.set(false);
    this.actionError.set('');
    this.resetSelections();

    try {
      const details = await firstValueFrom(this.orderApi.get(order.id));
      this.viewing.set(details);
      this.resetSelections();
    } catch {
      this.detailError.set(true);
    } finally {
      this.detailLoading.set(false);
    }
  }

  closeDetails(): void {
    this.viewing.set(null);
    this.detailLoading.set(false);
    this.detailError.set(false);
    this.actionError.set('');
    this.selectedStatus.set('');
    this.selectedDelivery.set('');
  }

  async reloadDetails(): Promise<void> {
    const order = this.viewing();
    if (!order) {
      return;
    }

    try {
      const details = await firstValueFrom(this.orderApi.get(order.id));
      this.viewing.set(details);
      this.resetSelections();
      this.detailError.set(false);
    } catch {
      this.detailError.set(true);
    }
  }

  async updateOrderStatus(): Promise<void> {
    const order = this.viewing();
    const target = this.selectedStatus();

    if (!order || !target || this.savingStatus()) {
      return;
    }

    if (target === 'CANCELLED') {
      const confirmed = await this.confirmDialog.confirm({
        title: 'Cancel order',
        message: `Order ${order.orderNumber} will be cancelled. If it was paid, a refund will be issued and reserved stock released.`,
        confirmLabel: 'Cancel order',
        danger: true,
      });

      if (!confirmed) {
        return;
      }
    }

    this.savingStatus.set(true);
    this.actionError.set('');

    try {
      const updated = await firstValueFrom(this.orderApi.updateStatus(order.id, target));
      this.viewing.set(updated);
      this.resetSelections();
      this.notify.showSuccess(
        `Order ${updated.orderNumber} is now ${orderStatusLabel(updated.status).toLowerCase()}.`,
      );
      await this.load();
    } catch (error) {
      const message = this.errorMessage(error);
      this.actionError.set(message);
      this.notify.showError(message);
    } finally {
      this.savingStatus.set(false);
    }
  }

  async updateDeliveryStatus(): Promise<void> {
    const order = this.viewing();
    const target = this.selectedDelivery();

    if (!order || !target || this.savingDelivery()) {
      return;
    }

    this.savingDelivery.set(true);
    this.actionError.set('');

    try {
      const updated = await firstValueFrom(this.orderApi.updateDeliveryStatus(order.id, target));
      this.viewing.set(updated);
      this.resetSelections();
      this.notify.showSuccess(
        `Delivery status updated to ${deliveryStatusLabel(updated.deliveryStatus).toLowerCase()}.`,
      );
      await this.load();
    } catch (error) {
      const message = this.errorMessage(error);
      this.actionError.set(message);
      this.notify.showError(message);
    } finally {
      this.savingDelivery.set(false);
    }
  }

  private resetSelections(): void {
    this.selectedStatus.set('');
    this.selectedDelivery.set('');
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      return extractErrorMessage(error.error);
    }

    return 'Something went wrong. Please try again.';
  }
}
