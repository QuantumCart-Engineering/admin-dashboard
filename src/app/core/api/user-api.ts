import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { API_BASE_URL } from '../config/app-config';
import type {
  AdminUser,
  AdminUserPage,
  AdminUserQuery,
  UpdateAdminUserPayload,
} from '../models/user';

@Injectable({ providedIn: 'root' })
export class UserApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  list(query: AdminUserQuery): Observable<AdminUserPage> {
    let params = new HttpParams()
      .set('page', String(query.page))
      .set('limit', String(query.limit));

    if (query.search) {
      params = params.set('search', query.search);
    }
    if (query.status) {
      params = params.set('status', query.status);
    }

    return this.http.get<{
      success: true;
      data: AdminUser[];
      pagination: AdminUserPage['pagination'];
    }>(`${this.baseUrl}/api/v1/admin/users`, { params }).pipe(
      map((res) => ({
        data: res.data,
        pagination: res.pagination,
      })),
    );
  }

  get(id: string): Observable<AdminUser> {
    return this.http
      .get<{ success: true; data: AdminUser }>(`${this.baseUrl}/api/v1/admin/users/${id}`)
      .pipe(map((res) => res.data));
  }

  update(id: string, payload: UpdateAdminUserPayload): Observable<AdminUser> {
    return this.http
      .patch<{ success: true; data: AdminUser }>(
        `${this.baseUrl}/api/v1/admin/users/${id}`,
        payload,
      )
      .pipe(map((res) => res.data));
  }

  updateStatus(id: string, status: AdminUser['status']): Observable<AdminUser> {
    return this.http
      .patch<{ success: true; data: AdminUser }>(
        `${this.baseUrl}/api/v1/admin/users/${id}/status`,
        { status },
      )
      .pipe(map((res) => res.data));
  }

  remove(id: string): Observable<void> {
    return this.http
      .delete<{ success: true }>(`${this.baseUrl}/api/v1/admin/users/${id}`)
      .pipe(map(() => undefined));
  }
}
