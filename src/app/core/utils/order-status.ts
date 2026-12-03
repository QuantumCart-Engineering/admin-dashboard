import type { DeliveryStatus, OrderStatus, PaymentStatus, RefundStatus } from '../models/order';
import type { Tone } from './status';

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'Pending payment',
  CONFIRMED: 'Confirmed',
  CANCELLED: 'Cancelled',
};

const ORDER_STATUS_TONES: Record<OrderStatus, Tone> = {
  PENDING_PAYMENT: 'warning',
  CONFIRMED: 'success',
  CANCELLED: 'neutral',
};

const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  NOT_SHIPPED: 'Not shipped',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
};

const DELIVERY_STATUS_TONES: Record<DeliveryStatus, Tone> = {
  NOT_SHIPPED: 'neutral',
  SHIPPED: 'primary',
  DELIVERED: 'success',
};

const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['CANCELLED'],
  CANCELLED: [],
};

const DELIVERY_STATUS_TRANSITIONS: Record<DeliveryStatus, DeliveryStatus[]> = {
  NOT_SHIPPED: ['SHIPPED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
};

export const orderStatusLabel = (status: OrderStatus | string): string =>
  ORDER_STATUS_LABELS[status as OrderStatus] ?? String(status).replace(/_/g, ' ').toLowerCase();

export const orderStatusTone = (status: OrderStatus | string): Tone =>
  ORDER_STATUS_TONES[status as OrderStatus] ?? 'neutral';

export const deliveryStatusLabel = (status?: DeliveryStatus | string | null): string =>
  status
    ? (DELIVERY_STATUS_LABELS[status as DeliveryStatus] ??
      String(status).replace(/_/g, ' ').toLowerCase())
    : DELIVERY_STATUS_LABELS.NOT_SHIPPED;

export const deliveryStatusTone = (status?: DeliveryStatus | string | null): Tone =>
  status ? (DELIVERY_STATUS_TONES[status as DeliveryStatus] ?? 'neutral') : 'neutral';

export const nextOrderStatuses = (status: OrderStatus): OrderStatus[] =>
  ORDER_STATUS_TRANSITIONS[status] ?? [];

export const nextDeliveryStatuses = (
  orderStatus: OrderStatus,
  deliveryStatus?: DeliveryStatus | null,
): DeliveryStatus[] => {
  if (orderStatus !== 'CONFIRMED') {
    return [];
  }

  const current = deliveryStatus ?? 'NOT_SHIPPED';
  return DELIVERY_STATUS_TRANSITIONS[current] ?? [];
};

export const paymentStatusLabel = (status?: PaymentStatus | null): string => {
  if (!status) {
    return 'No payment';
  }

  const labels: Record<string, string> = {
    INITIATED: 'Initiated',
    PROCESSING: 'Processing',
    SUCCESS: 'Successful',
    FAILED: 'Failed',
    REFUND_PENDING: 'Refund pending',
    REFUNDED: 'Refunded',
  };

  return labels[status] ?? String(status).replace(/_/g, ' ').toLowerCase();
};

export const paymentStatusTone = (status?: PaymentStatus | null): Tone => {
  if (!status) {
    return 'neutral';
  }
  if (status === 'SUCCESS' || status === 'REFUNDED') {
    return 'success';
  }
  if (status === 'FAILED') {
    return 'error';
  }
  if (status === 'PROCESSING' || status === 'PENDING' || status === 'REFUND_PENDING') {
    return 'warning';
  }
  return 'neutral';
};

export const refundStatusLabel = (status?: RefundStatus | null): string => {
  if (!status) {
    return 'No refund';
  }

  const labels: Record<string, string> = {
    PENDING: 'Pending',
    COMPLETED: 'Completed',
    FAILED: 'Failed',
  };

  return labels[status] ?? String(status).replace(/_/g, ' ').toLowerCase();
};

export const refundStatusTone = (status?: RefundStatus | null): Tone => {
  if (!status) {
    return 'neutral';
  }
  if (status === 'COMPLETED') {
    return 'success';
  }
  if (status === 'FAILED') {
    return 'error';
  }
  if (status === 'PENDING') {
    return 'warning';
  }
  return 'neutral';
};
