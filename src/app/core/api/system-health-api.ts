import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { API_BASE_URL } from '../config/app-config';
import { SILENT_ERROR } from '../interceptors/http-context';
import type { ApiSuccess } from '../models/api';
import type { SystemHealthReport } from '../models/system-health';

@Injectable({ providedIn: 'root' })
export class SystemHealthApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  getHealth(): Observable<SystemHealthReport> {
    return this.http
      .get<ApiSuccess<SystemHealthReport>>(`${this.baseUrl}/api/v1/admin/system/health`, {
        context: new HttpContext().set(SILENT_ERROR, true),
      })
      .pipe(map((res) => res.data));
  }
}
