import { metricTrend, percentChange, pointChange } from './analytics';

describe('analytics utilities', () => {
  it('computes percentage change and handles a zero baseline', () => {
    expect(percentChange(120, 100)).toBeCloseTo(20);
    expect(percentChange(80, 100)).toBeCloseTo(-20);
    expect(percentChange(0, 0)).toBe(0);
    expect(percentChange(10, 0)).toBeNull();
  });

  it('computes percentage-point change for rates', () => {
    expect(pointChange(92.5, 88)).toBeCloseTo(4.5);
    expect(pointChange(null, 88)).toBeNull();
  });

  it('formats trends with direction and positivity', () => {
    expect(metricTrend(12.34)).toEqual({
      direction: 'up',
      directionLabel: 'increased',
      text: '+12.3%',
      positive: true,
    });
    expect(metricTrend(-4.2)).toMatchObject({
      direction: 'down',
      text: '-4.2%',
      positive: false,
    });
    expect(metricTrend(0)?.positive).toBeNull();
    expect(metricTrend(null)).toBeNull();
  });
});
