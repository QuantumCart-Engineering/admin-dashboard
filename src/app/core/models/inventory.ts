export type ReservationStatus = 'RESERVED' | 'CONFIRMED' | 'RELEASED';

export interface Inventory {
  id: string;
  product_id: string;
  available_quantity: number;
  reserved_quantity: number;
  created_at?: string;
  updated_at?: string;
}

export interface InventoryResponse {
  success: true;
  message?: string;
  data: Inventory;
}

export interface InventoryAdjustment {
  id: string;
  product_id: string;
  delta_quantity: number;
  previous_available_quantity: number;
  new_available_quantity: number;
  reserved_quantity: number;
  reason: string;
  created_at: string;
}

export interface InventoryAdjustmentsResponse {
  success: true;
  data: {
    adjustments: InventoryAdjustment[];
    total: number;
    limit: number;
    offset: number;
  };
}

export interface AdjustInventoryRequest {
  delta: number;
  reason: string;
}

export interface AdjustInventoryResponse {
  success: true;
  message?: string;
  data: {
    inventory: Inventory;
    adjustment: InventoryAdjustment;
  };
}
