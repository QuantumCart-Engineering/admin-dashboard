export type OrderStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'CANCELLED';
export type DeliveryStatus = 'NOT_SHIPPED' | 'SHIPPED' | 'DELIVERED';
export type PaymentStatus =
  'INITIATED' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'REFUND_PENDING' | 'REFUNDED' | string;
export type RefundStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | string;

export interface AdminOrderItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface AdminOrderPayment {
  id: number;
  orderId: string;
  amount: number;
  currency: string;
  paymentMethod?: string;
  status: PaymentStatus;
  provider?: string;
  providerPaymentId?: string | null;
  failureCode?: string | null;
  failureReason?: string | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface AdminOrderRefund {
  id: string;
  paymentId: number;
  orderId: string;
  amount: number;
  currency: string;
  status: RefundStatus;
  reason?: string | null;
  providerRefundId?: string | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface AdminOrder {
  id: string;
  orderNumber: string;
  userId: string;
  status: OrderStatus;
  deliveryStatus?: DeliveryStatus;
  receiverName?: string | null;
  deliveryMobile?: string | null;
  deliveryAddress?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  subtotal: number;
  total: number;
  createdAt: string;
  updatedAt: string;
  items?: AdminOrderItem[];
  payment?: AdminOrderPayment | null;
  refund?: AdminOrderRefund | null;
}

export interface AdminOrderQuery {
  search?: string;
  status?: OrderStatus | '';
  deliveryStatus?: DeliveryStatus | '';
  page: number;
  pageSize: number;
}

export interface AdminOrderPage {
  data: AdminOrder[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface UpdateAdminOrderStatusPayload {
  status: OrderStatus;
}

export interface UpdateAdminOrderDeliveryStatusPayload {
  deliveryStatus: DeliveryStatus;
}
