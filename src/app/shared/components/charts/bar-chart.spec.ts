import { BarChart } from './bar-chart';

describe('BarChart', () => {
  it('reports no data for empty input', () => {
    const chart = new BarChart();
    expect(chart.hasData()).toBe(false);
    expect(chart.bars()).toEqual([]);
  });

  it('creates bars with slot hit areas and tooltips', () => {
    const chart = new BarChart();
    chart.items = [
      { label: 'Wireless mouse', value: 1200 },
      { label: 'Keyboard', value: 800 },
    ];

    expect(chart.gridTicks()).toHaveLength(5);
    expect(chart.bars()).toHaveLength(2);
    expect(chart.bars()[0].label).toBe('Wireless mo…');

    chart.hoverIndex.set(0);
    expect(chart.tooltipView()).toMatchObject({
      label: 'Wireless mouse',
    });

    const event = { key: 'End', preventDefault: vi.fn() } as unknown as KeyboardEvent;
    chart.onKeydown(event);
    expect(chart.hoverIndex()).toBe(1);
  });
});
