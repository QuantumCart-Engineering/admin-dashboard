import { presetRange } from '../../../core/utils/report-range';
import { RangeBar } from './range-bar';

describe('RangeBar', () => {
  it('detects a preset range and marks it active', () => {
    const bar = new RangeBar();
    const range = presetRange('30d');
    bar.value = range;

    expect(bar.activePreset).toBe('30d');
    expect(bar.draftFrom).toBe(range.from);
  });

  it('marks a custom range when it does not match a preset', () => {
    const bar = new RangeBar();
    bar.value = { from: '2026-01-05', to: '2026-01-09' };

    expect(bar.activePreset).toBe('custom');
  });
});
