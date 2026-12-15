export type ServiceHealthStatus = 'healthy' | 'unhealthy' | 'unknown';
export type AvailabilityStatus = 'active' | 'inactive' | 'unknown';

export interface ObservedErrorState {
  message: string;
  since: string;
  durationMs: number;
}

export interface MonitoredService {
  name: string;
  displayName: string;
  status: ServiceHealthStatus;
  availability: AvailabilityStatus;
  configured: boolean;
  healthPath: string;
  baseUrlConfigured: boolean;
  uptimeSeconds: number | null;
  uptimeAvailable: boolean;
  lastCheckedAt: string | null;
  responseTimeMs: number | null;
  statusCode: number | null;
  recentError: ObservedErrorState | null;
  errorHistoryAvailable: boolean;
}

export interface SystemHealthOverview {
  totalServices: number;
  healthyServices: number;
  unhealthyServices: number;
  inactiveServices: number;
  unknownServices: number;
  gatewayStatus: ServiceHealthStatus;
}

export interface GatewayHealth {
  name: 'api-gateway';
  displayName: string;
  status: ServiceHealthStatus;
  availability: AvailabilityStatus;
  uptimeSeconds: number | null;
  uptimeAvailable: boolean;
  lastCheckedAt: string;
  responseTimeMs: number | null;
  recentError: ObservedErrorState | null;
  errorHistoryAvailable: boolean;
}

export interface SystemHealthReport {
  gateway: GatewayHealth;
  overview: SystemHealthOverview;
  services: MonitoredService[];
  downstreamChecksPerformed: boolean;
  checkedAt: string;
}
