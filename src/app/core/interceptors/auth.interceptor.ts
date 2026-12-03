import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthStore } from '../services/auth-store';
import { NotificationService, SESSION_EXPIRED_MESSAGE } from '../services/notification.service';

const AUTH_ENDPOINT = /\/api\/v1\/auth\/(login|register|refresh|logout)/;

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const store = inject(AuthStore);
  const router = inject(Router);
  const notify = inject(NotificationService);

  const token = store.accessToken();
  const authorized = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  const handleExpiredSession = (): void => {
    if (router.url.startsWith('/login')) {
      return;
    }
    notify.showError(SESSION_EXPIRED_MESSAGE);
    void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
  };

  return next(authorized).pipe(
    catchError((err: unknown) => {
      const isAuthEndpoint = AUTH_ENDPOINT.test(req.url);
      const canRefresh =
        err instanceof HttpErrorResponse &&
        err.status === 401 &&
        !isAuthEndpoint &&
        !!store.refreshToken();

      if (!canRefresh) {
        if (err instanceof HttpErrorResponse && err.status === 401 && !isAuthEndpoint) {
          store.clearSession();
          handleExpiredSession();
        }
        return throwError(() => err);
      }

      return from(store.refresh()).pipe(
        switchMap((newToken) => {
          if (!newToken) {
            handleExpiredSession();
            return throwError(() => err);
          }
          return next(req.clone({ setHeaders: { Authorization: `Bearer ${newToken}` } }));
        }),
      );
    }),
  );
};
