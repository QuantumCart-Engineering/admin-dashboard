export type TrendDirection = 'up' | 'down' | 'flat';

export interface MetricTrend {
  direction: TrendDirection;
  directionLabel: string;
  text: string;
  positive: boolean | null;
}

export function percentChange(
  current: number | null | undefined,
  previous: number | null | undefined,
): number | null {
  const now = current ?? 0;
  const before = previous ?? 0;

  if (before === 0) {
    return now === 0 ? 0 : null;
  }

  return ((now - before) / Math.abs(before)) * 100;
}

export function pointChange(
  current: number | null | undefined,
  previous: number | null | undefined,
): number | null {
  if (current == null || previous == null) {
    return null;
  }
  return current - previous;
}

export function metricTrend(
  value: number | null,
  suffix = '%',
  positiveWhenUp = true,
): MetricTrend | null {
  if (value == null || !Number.isFinite(value)) {
    return null;
  }

  const rounded = Math.abs(value) < 0.05 ? 0 : value;
  const direction: TrendDirection = rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'flat';
  const positive =
    direction === 'flat' ? null : positiveWhenUp ? direction === 'up' : direction === 'down';

  return {
    direction,
    directionLabel:
      direction === 'up' ? 'increased' : direction === 'down' ? 'decreased' : 'unchanged',
    text: `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}${suffix}`,
    positive,
  };
}
