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
} from './order-status';

describe('order status helpers', () => {
  it('maps order statuses to labels and tones', () => {
    expect(orderStatusLabel('PENDING_PAYMENT')).toBe('Pending payment');
    expect(orderStatusLabel('CONFIRMED')).toBe('Confirmed');
    expect(orderStatusLabel('CANCELLED')).toBe('Cancelled');
    expect(orderStatusTone('PENDING_PAYMENT')).toBe('warning');
    expect(orderStatusTone('CONFIRMED')).toBe('success');
    expect(orderStatusTone('CANCELLED')).toBe('neutral');
  });

  it('maps delivery statuses to labels and tones', () => {
    expect(deliveryStatusLabel('NOT_SHIPPED')).toBe('Not shipped');
    expect(deliveryStatusLabel('SHIPPED')).toBe('Shipped');
    expect(deliveryStatusLabel('DELIVERED')).toBe('Delivered');
    expect(deliveryStatusLabel(null)).toBe('Not shipped');
    expect(deliveryStatusTone('SHIPPED')).toBe('primary');
    expect(deliveryStatusTone('DELIVERED')).toBe('success');
  });

  it('only offers valid order lifecycle transitions', () => {
    expect(nextOrderStatuses('PENDING_PAYMENT')).toEqual(['CONFIRMED', 'CANCELLED']);
    expect(nextOrderStatuses('CONFIRMED')).toEqual(['CANCELLED']);
    expect(nextOrderStatuses('CANCELLED')).toEqual([]);
  });

  it('only offers sequential delivery transitions for confirmed orders', () => {
    expect(nextDeliveryStatuses('CONFIRMED', 'NOT_SHIPPED')).toEqual(['SHIPPED']);
    expect(nextDeliveryStatuses('CONFIRMED', 'SHIPPED')).toEqual(['DELIVERED']);
    expect(nextDeliveryStatuses('CONFIRMED', 'DELIVERED')).toEqual([]);
    expect(nextDeliveryStatuses('PENDING_PAYMENT', 'NOT_SHIPPED')).toEqual([]);
    expect(nextDeliveryStatuses('CANCELLED', 'NOT_SHIPPED')).toEqual([]);
  });

  it('maps payment and refund statuses', () => {
    expect(paymentStatusLabel('SUCCESS')).toBe('Successful');
    expect(paymentStatusTone('SUCCESS')).toBe('success');
    expect(paymentStatusTone('FAILED')).toBe('error');
    expect(paymentStatusTone('REFUND_PENDING')).toBe('warning');
    expect(refundStatusLabel('COMPLETED')).toBe('Completed');
    expect(refundStatusTone('FAILED')).toBe('error');
    expect(refundStatusTone('PENDING')).toBe('warning');
  });
});
