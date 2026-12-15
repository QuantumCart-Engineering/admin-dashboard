import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, interval } from 'rxjs';
import { SystemHealthApi } from '../../../core/api/system-health-api';
import { NotificationService } from '../../../core/services/notification.service';
import { extractErrorMessage } from '../../../core/utils/errors';
import { environment } from '../../../../environments/environment';
import type { MonitoredService, SystemHealthReport } from '../../../core/models/system-health';

type StatusTone = 'healthy' | 'unhealthy' | 'inactive' | 'unknown';

@Component({
  selector: 'app-system-admin-page',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './system-admin-page.html',
  styleUrl: './system-admin-page.css',
})
export class SystemAdminPage {
  private readonly api = inject(SystemHealthApi);
  private readonly notify = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly error = signal<string | null>(null);
  readonly report = signal<SystemHealthReport | null>(null);
  readonly pollSeconds = 30;
  readonly secondsUntilRefresh = signal(this.pollSeconds);
  readonly gatewayUrl = environment.apiBaseUrl;

  readonly services = computed(() => this.report()?.services ?? []);
  readonly overview = computed(() => this.report()?.overview ?? null);
  readonly lastChecked = computed(() => this.report()?.checkedAt ?? this.report()?.gateway.lastCheckedAt ?? null);

  constructor() {
    this.load(false);
    interval(1000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.tickCountdown());
  }

  private tickCountdown(): void {
    if (this.loading() || this.refreshing()) return;

    const next = this.secondsUntilRefresh() - 1;
    if (next > 0) {
      this.secondsUntilRefresh.set(next);
      return;
    }

    this.secondsUntilRefresh.set(this.pollSeconds);
    this.load(false, true);
  }

  load(manual = false, silent = false): void {
    this.secondsUntilRefresh.set(this.pollSeconds);
    if (manual) this.refreshing.set(true);
    if (!silent && !this.report()) this.loading.set(true);

    this.api
      .getHealth()
      .pipe(
        finalize(() => {
          this.loading.set(false);
          this.refreshing.set(false);
        }),
      )
      .subscribe({
        next: (report) => {
          this.error.set(null);
          this.report.set(report);
        },
        error: (err) => {
          const fallback = 'Unable to load system health.';
          const extracted = extractErrorMessage((err as { error?: unknown })?.error ?? err);
          const message =
            extracted === 'Unexpected error. Please try again later.' ? fallback : extracted;
          const current = this.report();
          if (current) {
            this.report.set(this.markGatewayUnreachable(current, message));
            this.error.set(null);
          } else {
            this.error.set(message);
          }
          if (manual) this.notify.showError(message);
        },
      });
  }

  private markGatewayUnreachable(report: SystemHealthReport, message: string): SystemHealthReport {
    const checkedAt = new Date().toISOString();
    const previous = report.gateway.recentError;
    const since = previous?.message === message ? previous.since : checkedAt;
    const gateway = {
      ...report.gateway,
      status: 'unhealthy' as const,
      availability: 'inactive' as const,
      uptimeSeconds: null,
      uptimeAvailable: false,
      lastCheckedAt: checkedAt,
      responseTimeMs: null,
      recentError: {
        message,
        since,
        durationMs: Math.max(0, Date.parse(checkedAt) - Date.parse(since)),
      },
      errorHistoryAvailable: true,
    };

    const services = report.services.map((svc) => ({
      ...svc,
      status: 'unknown' as const,
      availability: 'unknown' as const,
      lastCheckedAt: null,
      responseTimeMs: null,
      statusCode: null,
      recentError: null,
    }));

    return {
      ...report,
      gateway,
      overview: {
        totalServices: services.length,
        healthyServices: 0,
        unhealthyServices: 0,
        inactiveServices: 0,
        unknownServices: services.length,
        gatewayStatus: 'unhealthy',
      },
      services,
      downstreamChecksPerformed: false,
      checkedAt,
    };
  }

  statusLabel(status: string): string {
    if (status === 'healthy') return 'Healthy';
    if (status === 'unhealthy') return 'Unhealthy';
    if (status === 'active') return 'Active';
    if (status === 'inactive') return 'Inactive';
    return 'Unknown';
  }

  availabilityLabel(availability: string): string {
    if (availability === 'active') return 'Active';
    if (availability === 'inactive') return 'Inactive';
    return 'Unavailable';
  }

  healthStatusLabel(status: string, gatewayDown = false): string {
    if (status === 'healthy') return 'Healthy';
    if (status === 'unhealthy') return 'Unhealthy';
    return gatewayDown ? 'Not verifiable' : 'Unknown';
  }

  statusTone(service: Pick<MonitoredService, 'status' | 'availability'>): StatusTone {
    // Tone follows the health status. Availability is a separate fact and only
    // acts as a fallback when the health status itself is unknown.
    if (service.status === 'healthy') return 'healthy';
    if (service.status === 'unhealthy') return 'unhealthy';
    if (service.availability === 'inactive') return 'inactive';
    return 'unknown';
  }

  isGatewayUnreachable(report: SystemHealthReport | null = this.report()): boolean {
    return report?.gateway.status === 'unhealthy' && report.gateway.availability === 'inactive';
  }

  hasUptime(service: MonitoredService | SystemHealthReport['gateway']): boolean {
    return service.uptimeAvailable === true && typeof service.uptimeSeconds === 'number';
  }

  uptimeLabel(service: MonitoredService | SystemHealthReport['gateway']): string | null {
    if (!this.hasUptime(service) || service.uptimeSeconds == null) return null;
    const total = Math.max(0, Math.floor(service.uptimeSeconds));
    const d = Math.floor(total / 86400);
    const h = Math.floor((total % 86400) / 3600);
    const m = Math.floor((total % 3600) / 60);
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  }

  hasResponseTime(service: MonitoredService): boolean {
    // Response metrics are only meaningful for a successful health check.
    return (
      service.status === 'healthy' &&
      typeof service.responseTimeMs === 'number' &&
      Number.isFinite(service.responseTimeMs)
    );
  }

  responseTimeLabel(service: MonitoredService): string | null {
    return this.hasResponseTime(service) ? `${service.responseTimeMs} ms` : null;
  }

  hasStatusCode(service: MonitoredService): boolean {
    return (
      service.status === 'healthy' &&
      typeof service.statusCode === 'number' &&
      Number.isFinite(service.statusCode)
    );
  }

  hasRecentError(service: MonitoredService): boolean {
    return !!service.recentError?.message;
  }

  errorDurationLabel(service: MonitoredService): string | null {
    if (!service.recentError || typeof service.recentError.durationMs !== 'number') return null;
    const ms = Math.max(0, service.recentError.durationMs);
    const sec = Math.floor(ms / 1000);
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m ${sec % 60}s`;
    const hr = Math.floor(min / 60);
    return `${hr}h ${min % 60}m`;
  }

  trackByName(_: number, item: MonitoredService): string {
    return item.name;
  }
}
