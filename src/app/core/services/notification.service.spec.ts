import { TestBed } from '@angular/core/testing';
import { NotificationService, SESSION_EXPIRED_MESSAGE } from './notification.service';

describe('NotificationService', () => {
  let service: NotificationService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    TestBed.configureTestingModule({});
    service = TestBed.inject(NotificationService);
  });

  afterEach(() => {
    service.ngOnDestroy();
    vi.useRealTimers();
  });

  it('shows only one of several simultaneous errors and queues the rest sequentially', () => {
    service.showError('Could not load orders.');
    service.showError('Could not load payments.');

    expect(service.toasts().map((toast) => toast.message)).toEqual(['Could not load orders.']);

    vi.advanceTimersByTime(6000);
    expect(service.toasts()).toEqual([]);

    vi.advanceTimersByTime(250);
    expect(service.toasts().map((toast) => toast.message)).toEqual(['Could not load payments.']);
  });

  it('deduplicates repeated identical errors', () => {
    service.showError('Internal server error.');
    service.showError('Internal server error.');

    expect(service.toasts()).toHaveLength(1);

    vi.advanceTimersByTime(6250);
    expect(service.toasts()).toEqual([]);

    service.showError('Internal server error.');
    expect(service.toasts()).toEqual([]);

    vi.advanceTimersByTime(8000);
    service.showError('Internal server error.');
    expect(service.toasts().map((toast) => toast.message)).toEqual(['Internal server error.']);
  });

  it('does not duplicate session-expiry toasts or let background errors flood them', () => {
    service.showError(SESSION_EXPIRED_MESSAGE);
    service.showError(SESSION_EXPIRED_MESSAGE);
    service.showError('Internal server error.');
    service.showWarning('Could not load the order summary.');

    expect(service.toasts().map((toast) => toast.message)).toEqual([SESSION_EXPIRED_MESSAGE]);

    vi.advanceTimersByTime(6250);
    expect(service.toasts()).toEqual([]);

    service.showError('Internal server error.');
    expect(service.toasts()).toEqual([]);
  });

  it('preserves success notifications and shows queued errors after them', () => {
    service.showSuccess('Profile updated');
    service.showError('Could not save changes.');

    expect(service.toasts().map((toast) => toast.message)).toEqual(['Profile updated']);

    vi.advanceTimersByTime(4250);
    expect(service.toasts().map((toast) => toast.message)).toEqual(['Could not save changes.']);
  });
});
