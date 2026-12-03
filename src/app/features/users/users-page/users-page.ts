import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime, distinctUntilChanged, firstValueFrom } from 'rxjs';
import { UserApi } from '../../../core/api/user-api';
import type { AdminUser, AdminUserStatus } from '../../../core/models/user';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { Skeleton } from '../../../shared/components/skeleton/skeleton';
import { toneClass, type Tone } from '../../../core/utils/status';

const PAGE_SIZE = 10;
const MOBILE_PATTERN = /^[6-9]\d{9}$/;

@Component({
  selector: 'app-users-page',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule, EmptyState, ErrorState, Skeleton],
  templateUrl: './users-page.html',
  styleUrl: './users-page.css',
})
export class UsersPage implements OnInit {
  private readonly userApi = inject(UserApi);
  private readonly notify = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly destroyRef = inject(DestroyRef);

  readonly searchControl = new FormControl('', { nonNullable: true });

  readonly users = signal<AdminUser[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly pageIndex = signal(1);
  readonly totalPages = signal(0);
  readonly total = signal(0);

  readonly editing = signal<AdminUser | null>(null);
  readonly viewing = signal<AdminUser | null>(null);
  readonly saving = signal(false);
  readonly deletingId = signal<string | null>(null);
  readonly statusFilter = signal<AdminUserStatus | ''>('');

  readonly toneClass = toneClass;
  readonly statusOptions: AdminUserStatus[] = ['ACTIVE', 'INACTIVE', 'BLOCKED'];

  readonly form = new FormGroup({
    firstName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    lastName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    phone: new FormControl('', {
      nonNullable: true,
      validators: [Validators.pattern(MOBILE_PATTERN)],
    }),
    status: new FormControl<AdminUserStatus>('ACTIVE', { nonNullable: true }),
  });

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
        this.userApi.list({
          search: this.searchControl.value.trim() || undefined,
          status: this.statusFilter() || undefined,
          page: this.pageIndex(),
          limit: PAGE_SIZE,
        }),
      );

      this.users.set(page.data);
      this.total.set(page.pagination.total);
      this.totalPages.set(page.pagination.totalPages);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  onStatusChange(value: string): void {
    this.statusFilter.set(value as AdminUserStatus | '');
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

  fullName(user: AdminUser): string {
    return `${user.firstName} ${user.lastName}`.trim() || user.email;
  }

  statusLabel(status: AdminUserStatus | string): string {
    const labels: Record<string, string> = {
      ACTIVE: 'Active',
      INACTIVE: 'Inactive',
      BLOCKED: 'Blocked',
    };
    return labels[status] ?? status;
  }

  statusTone(status: AdminUserStatus | string): Tone {
    if (status === 'ACTIVE') {
      return 'success';
    }
    if (status === 'BLOCKED') {
      return 'error';
    }
    return 'neutral';
  }

  openDetails(user: AdminUser): void {
    this.viewing.set(user);
  }

  closeDetails(): void {
    this.viewing.set(null);
  }

  openEdit(user: AdminUser): void {
    this.editing.set(user);
    this.form.reset({
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone ?? '',
      status: user.status,
    });
  }

  closeEdit(): void {
    this.editing.set(null);
    this.saving.set(false);
  }

  phoneError(): boolean {
    const control = this.form.controls.phone;
    return control.invalid && (control.touched || control.dirty);
  }

  async saveEdit(): Promise<void> {
    const user = this.editing();
    if (!user || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    const value = this.form.getRawValue();

    try {
      await firstValueFrom(
        this.userApi.update(user.id, {
          firstName: value.firstName.trim(),
          lastName: value.lastName.trim(),
          phone: value.phone.trim() || null,
          status: value.status,
        }),
      );
      this.notify.showSuccess('User updated');
      this.closeEdit();
      await this.load();
    } catch {
    } finally {
      this.saving.set(false);
    }
  }

  async toggleStatus(user: AdminUser): Promise<void> {
    const nextStatus: AdminUserStatus = user.status === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE';
    const label = this.statusLabel(nextStatus).toLowerCase();

    const confirmed = await this.confirmDialog.confirm({
      title: `${this.statusLabel(nextStatus)} user`,
      message: `${this.fullName(user)} will be ${label}. They will ${
        nextStatus === 'ACTIVE' ? 'be able to sign in again.' : 'no longer be able to sign in.'
      }`,
      confirmLabel: this.statusLabel(nextStatus),
      danger: nextStatus === 'BLOCKED',
    });

    if (!confirmed) {
      return;
    }

    try {
      await firstValueFrom(this.userApi.updateStatus(user.id, nextStatus));
      this.notify.showSuccess(`User ${label}`);
      await this.load();
    } catch {
    }
  }

  async remove(user: AdminUser): Promise<void> {
    const confirmed = await this.confirmDialog.confirm({
      title: 'Delete user permanently',
      message: `${this.fullName(user)} and their linked customer profile, cart and order ownership will be permanently removed. This cannot be undone.`,
      confirmLabel: 'Delete permanently',
      danger: true,
    });

    if (!confirmed) {
      return;
    }

    this.deletingId.set(user.id);

    try {
      await firstValueFrom(this.userApi.remove(user.id));
      this.notify.showSuccess('User deleted permanently');
      await this.load();
    } catch {
    } finally {
      this.deletingId.set(null);
    }
  }
}
