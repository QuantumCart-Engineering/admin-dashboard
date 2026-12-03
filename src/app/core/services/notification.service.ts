import { Injectable, OnDestroy, signal } from '@angular/core';

export interface Toast {
  id: number;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

export const SESSION_EXPIRED_MESSAGE = 'Your session expired. Please sign in again.';

interface QueuedToast extends Toast {
  duration: number;
  key: string;
}

const DEDUP_WINDOW_MS = 8000;
const SESSION_NOISE_WINDOW_MS = 8000;
const TRANSITION_DELAY_MS = 250;

@Injectable({ providedIn: 'root' })
export class NotificationService implements OnDestroy {
  private readonly _toasts = signal<Toast[]>([]);
  readonly toasts = this._toasts.asReadonly();

  private queue: QueuedToast[] = [];
  private active: QueuedToast | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private nextTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly lastShown = new Map<string, number>();
  private backgroundErrorsSuppressedUntil = 0;
  private nextId = 1;

  show(message: string, type: Toast['type'] = 'info', duration = 4000): void {
    const text = message.trim();
    if (!text) {
      return;
    }

    const key = `${type}:${text.toLowerCase()}`;
    const now = Date.now();

    if (type === 'error' && text === SESSION_EXPIRED_MESSAGE) {
      this.backgroundErrorsSuppressedUntil = now + SESSION_NOISE_WINDOW_MS;
    }

    if (
      (type === 'error' || type === 'warning') &&
      text !== SESSION_EXPIRED_MESSAGE &&
      now < this.backgroundErrorsSuppressedUntil
    ) {
      return;
    }

    if (type === 'error' || type === 'warning') {
      const lastShownAt = this.lastShown.get(key);
      if (
        this.active?.key === key ||
        this.queue.some((toast) => toast.key === key) ||
        (lastShownAt !== undefined && now - lastShownAt < DEDUP_WINDOW_MS)
      ) {
        return;
      }
      this.lastShown.set(key, now);
    }

    this.queue.push({ id: this.nextId++, type, message: text, duration, key });
    this.pump();
  }

  showSuccess(message: string): void {
    this.show(message, 'success');
  }

  showError(message: string): void {
    this.show(message, 'error', 6000);
  }

  showWarning(message: string): void {
    this.show(message, 'warning', 6000);
  }

  dismiss(id: number): void {
    if (this.active?.id === id) {
      this.finishActive();
      return;
    }
    this.queue = this.queue.filter((toast) => toast.id !== id);
  }

  ngOnDestroy(): void {
    if (this.hideTimer !== null) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    if (this.nextTimer !== null) {
      clearTimeout(this.nextTimer);
      this.nextTimer = null;
    }
    this.active = null;
    this.queue = [];
    this._toasts.set([]);
  }

  private pump(): void {
    if (this.active || this.nextTimer || this.queue.length === 0) {
      return;
    }

    const next = this.queue.shift()!;
    this.active = next;
    this._toasts.set([next]);
    this.hideTimer = setTimeout(() => this.finishActive(), next.duration);
  }

  private finishActive(): void {
    if (this.hideTimer !== null) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }

    this.active = null;
    this._toasts.set([]);
    this.nextTimer = setTimeout(() => {
      this.nextTimer = null;
      this.pump();
    }, TRANSITION_DELAY_MS);
  }
}
