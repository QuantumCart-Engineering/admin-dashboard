import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { SystemAdminPage } from './system-admin-page';
import { SystemHealthApi } from '../../../core/api/system-health-api';
import { NotificationService } from '../../../core/services/notification.service';
import type { SystemHealthReport } from '../../../core/models/system-health';

const report: SystemHealthReport = {
  gateway: {
    name: 'api-gateway',
    displayName: 'API Gateway',
    status: 'healthy',
    availability: 'active',
    uptimeSeconds: 3660,
    uptimeAvailable: true,
    lastCheckedAt: '2026-12-01T10:00:00.000Z',
    responseTimeMs: null,
    recentError: null,
    errorHistoryAvailable: false,
  },
  overview: {
    totalServices: 2,
    healthyServices: 1,
    unhealthyServices: 1,
    inactiveServices: 0,
    unknownServices: 0,
    gatewayStatus: 'healthy',
  },
  services: [
    {
      name: 'identity',
      displayName: 'Identity Service',
      status: 'healthy',
      availability: 'active',
      configured: true,
      healthPath: '/health',
      baseUrlConfigured: true,
      uptimeSeconds: null,
      uptimeAvailable: false,
      lastCheckedAt: '2026-12-01T10:00:00.000Z',
      responseTimeMs: 42,
      statusCode: 200,
      recentError: null,
      errorHistoryAvailable: true,
    },
    {
      name: 'order',
      displayName: 'Order Service',
      status: 'unhealthy',
      availability: 'active',
      configured: true,
      healthPath: '/health',
      baseUrlConfigured: true,
      uptimeSeconds: null,
      uptimeAvailable: false,
      lastCheckedAt: '2026-12-01T10:00:00.000Z',
      responseTimeMs: 2000,
      statusCode: 503,
      recentError: { message: 'Downstream returned 503', since: '2026-12-01T09:59:00.000Z', durationMs: 60000 },
      errorHistoryAvailable: true,
    },
  ],
  downstreamChecksPerformed: true,
  checkedAt: '2026-12-01T10:00:00.000Z',
};

describe('SystemAdminPage', () => {
  it('renders only meaningful metrics and hides unavailable placeholders', async () => {
    const getHealth = vi.fn().mockReturnValue(of(report));

    await TestBed.configureTestingModule({
      imports: [SystemAdminPage],
      providers: [
        { provide: SystemHealthApi, useValue: { getHealth } },
        { provide: NotificationService, useValue: { showError: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SystemAdminPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(getHealth).toHaveBeenCalled();
    expect(text).toContain('API Gateway');
    expect(text).toContain('Identity Service');
    expect(text).toContain('Order Service');
    expect(text).toContain('42 ms');
    expect(text).toContain('Downstream returned 503');
    expect(text).toContain('Observed');
    expect(text).not.toContain('Not applicable');
    expect(text).not.toContain('Unavailable');
    expect(text).not.toContain('No recent error observed');
    // Availability is derived from actual check results (active), not "Unknown"
    expect(fixture.componentInstance.statusLabel('active')).toBe('Active');
    expect(fixture.componentInstance.statusLabel('inactive')).toBe('Inactive');
    expect(fixture.componentInstance.statusLabel('unknown')).toBe('Unknown');
    expect(text).not.toContain('>Unknown<');

    // Health status drives the tone; a stopped service can still be unhealthy
    // even though its availability is inactive.
    expect(
      fixture.componentInstance.statusTone({ status: 'healthy', availability: 'active' }),
    ).toBe('healthy');
    expect(
      fixture.componentInstance.statusTone({ status: 'unhealthy', availability: 'active' }),
    ).toBe('unhealthy');
    expect(
      fixture.componentInstance.statusTone({ status: 'unhealthy', availability: 'inactive' }),
    ).toBe('unhealthy');

    // A failed health check must not surface response time or status code even
    // if a stale payload still carries them.
    const cards = Array.from(
      fixture.nativeElement.querySelectorAll('.service-card'),
    ) as HTMLElement[];
    const orderCard = cards.find((card) => card.textContent?.includes('Order Service'));
    expect(orderCard).toBeDefined();
    expect(orderCard?.textContent).not.toContain('Response Time');
    expect(orderCard?.textContent).not.toContain('Status Code');
    expect(orderCard?.textContent).not.toContain('2000 ms');
  });

  it('shows Unhealthy for an unreachable service while availability stays Inactive', async () => {
    const unreachable: SystemHealthReport = {
      ...report,
      overview: {
        totalServices: 1,
        healthyServices: 0,
        unhealthyServices: 1,
        inactiveServices: 1,
        unknownServices: 0,
        gatewayStatus: 'healthy',
      },
      services: [
        {
          name: 'order',
          displayName: 'Order Service',
          status: 'unhealthy',
          availability: 'inactive',
          configured: true,
          healthPath: '/health',
          baseUrlConfigured: true,
          uptimeSeconds: null,
          uptimeAvailable: false,
          lastCheckedAt: '2026-12-01T10:00:00.000Z',
          responseTimeMs: null,
          statusCode: null,
          recentError: {
            message: 'connect ECONNREFUSED 127.0.0.1:18002',
            since: '2026-12-01T09:59:00.000Z',
            durationMs: 60000,
          },
          errorHistoryAvailable: true,
        },
      ],
    };
    const getHealth = vi.fn().mockReturnValue(of(unreachable));

    await TestBed.configureTestingModule({
      imports: [SystemAdminPage],
      providers: [
        { provide: SystemHealthApi, useValue: { getHealth } },
        { provide: NotificationService, useValue: { showError: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SystemAdminPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('.service-card') as HTMLElement;
    expect(card.dataset['status']).toBe('unhealthy');
    expect(card.textContent).toContain('Unhealthy');
    expect(card.textContent).toContain('Inactive');
    expect(card.textContent).not.toContain('Response Time');
    expect(card.textContent).not.toContain('Status Code');
    expect(card.textContent).toContain('connect ECONNREFUSED 127.0.0.1:18002');
    expect(card.textContent).toContain('Last Checked');
  });

  it('counts down the auto-refresh timer and refreshes at zero', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const getHealth = vi.fn().mockReturnValue(of(report));

      await TestBed.configureTestingModule({
        imports: [SystemAdminPage],
        providers: [
          { provide: SystemHealthApi, useValue: { getHealth } },
          { provide: NotificationService, useValue: { showError: vi.fn() } },
        ],
      }).compileComponents();

      const fixture = TestBed.createComponent(SystemAdminPage);
      fixture.detectChanges();
      await fixture.whenStable();

      const element = fixture.nativeElement as HTMLElement;
      expect(element.textContent).toContain('Auto refresh 30s');

      vi.advanceTimersByTime(1000);
      fixture.detectChanges();
      expect(element.textContent).toContain('Auto refresh 29s');

      vi.advanceTimersByTime(29000);
      fixture.detectChanges();
      expect(getHealth).toHaveBeenCalledTimes(2);
      expect(element.textContent).toContain('Auto refresh 30s');
    } finally {
      vi.useRealTimers();
    }
  });
});
