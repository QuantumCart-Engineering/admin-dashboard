import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE_URL } from '../config/app-config';
import type {
  AdminOrder,
  AdminOrderPage,
  AdminOrderQuery,
  DeliveryStatus,
  OrderStatus,
} from '../models/order';

@Injectable({ providedIn: 'root' })
export class OrderApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  list(query: AdminOrderQuery): Observable<AdminOrderPage> {
    let params = new HttpParams()
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    if (query.search) {
      params = params.set('search', query.search);
    }
    if (query.status) {
      params = params.set('status', query.status);
    }
    if (query.deliveryStatus) {
      params = params.set('deliveryStatus', query.deliveryStatus);
    }

    return this.http
      .get<{
        success: true;
        data: AdminOrder[];
        pagination: AdminOrderPage['pagination'];
      }>(`${this.baseUrl}/api/v1/orders/admin`, { params })
      .pipe(
        map((res) => ({
          data: res.data,
          pagination: res.pagination,
        })),
      );
  }

  get(id: string): Observable<AdminOrder> {
    return this.http
      .get<{ success: true; data: AdminOrder }>(`${this.baseUrl}/api/v1/orders/admin/${id}`)
      .pipe(map((res) => res.data));
  }

  updateStatus(id: string, status: OrderStatus): Observable<AdminOrder> {
    return this.http
      .patch<{ success: true; data: AdminOrder }>(
        `${this.baseUrl}/api/v1/orders/admin/${id}/status`,
        { status },
      )
      .pipe(map((res) => res.data));
  }

  updateDeliveryStatus(id: string, deliveryStatus: DeliveryStatus): Observable<AdminOrder> {
    return this.http
      .patch<{ success: true; data: AdminOrder }>(
        `${this.baseUrl}/api/v1/orders/admin/${id}/delivery-status`,
        { deliveryStatus },
      )
      .pipe(map((res) => res.data));
  }
}
