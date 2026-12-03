import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { OrdersPage } from './orders-page';

describe('OrdersPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OrdersPage],
      providers: [provideHttpClient()],
    }).compileComponents();
  });

  it('derives the customer name and delivery address lines', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    const page = fixture.componentInstance;
    const order = {
      id: 'order-1',
      orderNumber: 'QC-001',
      userId: 'user-1',
      status: 'CONFIRMED' as const,
      deliveryStatus: 'NOT_SHIPPED' as const,
      receiverName: 'Asha Rao',
      deliveryMobile: '9876543210',
      addressLine1: '12 MG Road',
      addressLine2: 'Near Trinity Circle',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560001',
      country: 'India',
      subtotal: 100,
      total: 100,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    expect(page.customerName(order)).toBe('Asha Rao');
    expect(page.deliveryLines(order)).toEqual([
      '12 MG Road',
      'Near Trinity Circle',
      'Bengaluru, Karnataka, 560001',
      'India',
    ]);
  });

  it('offers only valid next statuses', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    const page = fixture.componentInstance;

    expect(
      page.orderStatusOptions({
        id: 'order-1',
        orderNumber: 'QC-001',
        userId: 'user-1',
        status: 'PENDING_PAYMENT',
        subtotal: 100,
        total: 100,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }),
    ).toEqual(['CONFIRMED', 'CANCELLED']);

    expect(
      page.deliveryStatusOptions({
        id: 'order-1',
        orderNumber: 'QC-001',
        userId: 'user-1',
        status: 'CONFIRMED',
        deliveryStatus: 'SHIPPED',
        subtotal: 100,
        total: 100,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }),
    ).toEqual(['DELIVERED']);
  });

  it('builds dropdown options and hints from the backend lifecycle', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    const page = fixture.componentInstance;
    const pendingOrder = {
      id: 'order-1',
      orderNumber: 'QC-001',
      userId: 'user-1',
      status: 'PENDING_PAYMENT' as const,
      deliveryStatus: 'NOT_SHIPPED' as const,
      subtotal: 100,
      total: 100,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const confirmedOrder = { ...pendingOrder, status: 'CONFIRMED' as const };

    expect(page.orderStatusMenuOptions(pendingOrder).map((option) => option.value)).toEqual([
      'CONFIRMED',
      'CANCELLED',
    ]);
    expect(page.orderStatusMenuOptions(pendingOrder)[1].danger).toBe(true);
    expect(page.orderStatusHint(pendingOrder)).toContain('Confirm only after payment succeeds');

    expect(page.deliveryStatusOptions(pendingOrder)).toEqual([]);
    expect(page.deliveryStatusHint(pendingOrder)).toContain('once the order is confirmed');
    expect(page.deliveryStatusMenuOptions(confirmedOrder).map((option) => option.value)).toEqual([
      'SHIPPED',
    ]);
    expect(
      page
        .deliveryStatusMenuOptions({ ...confirmedOrder, deliveryStatus: 'SHIPPED' })
        .map((option) => option.value),
    ).toEqual(['DELIVERED']);
  });
});
