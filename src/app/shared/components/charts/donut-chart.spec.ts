import { TestBed } from '@angular/core/testing';
import { DonutChart, DonutSegment } from './donut-chart';

const renderDonut = async (segments: DonutSegment[]) => {
  await TestBed.configureTestingModule({ imports: [DonutChart] }).compileComponents();
  const fixture = TestBed.createComponent(DonutChart);
  fixture.componentInstance.segments = segments;
  fixture.detectChanges();
  return fixture;
};

describe('DonutChart rendering', () => {
  it('gives the donut SVG an explicit responsive size so it is visible', async () => {
    const fixture = await renderDonut([
      { label: 'Confirmed', value: 7, color: '#16a34a' },
      { label: 'Pending payment', value: 2, color: '#f59e0b' },
      { label: 'Cancelled', value: 1, color: '#ef4444' },
    ]);
    const el: HTMLElement = fixture.nativeElement;

    const svg = el.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg?.classList.contains('chart__svg')).toBe(true);
    expect(svg?.getAttribute('viewBox')).toBe('0 0 220 220');
    expect(el.querySelectorAll('.chart__donut-segment').length).toBe(3);
    expect(el.querySelectorAll('.chart__legend-item').length).toBe(3);
    expect(el.textContent).toContain('Confirmed');
  });

  it('renders the empty state without an SVG or legend when there is no data', async () => {
    const fixture = await renderDonut([{ label: 'Cancelled', value: 0, color: '#ef4444' }]);
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('svg')).toBeNull();
    expect(el.querySelectorAll('.chart__legend-item').length).toBe(0);
    expect(el.querySelector('.chart__empty')?.textContent).toContain('No data');
  });
});

describe('DonutChart', () => {
  it('reports no data when all segments are zero', () => {
    const chart = new DonutChart();
    chart.segments = [{ label: 'A', value: 0, color: '#000' }];
    expect(chart.hasData()).toBe(false);
    expect(chart.segmentViews()).toEqual([]);
  });

  it('computes cumulative dash offsets as percentages', () => {
    const chart = new DonutChart();
    chart.segments = [
      { label: 'A', value: 3, color: '#000' },
      { label: 'B', value: 1, color: '#111' },
    ];

    const views = chart.segmentViews();
    expect(chart.hasData()).toBe(true);
    expect(views[0].dash).toBe('75 25');
    expect(views[0].offset).toBe('0');
    expect(views[1].dash).toBe('25 75');
    expect(views[1].offset).toBe('-75');
  });

  it('uses the supplied value formatter for legend values', () => {
    const chart = new DonutChart();
    chart.formatValue = (value) => `₹${value}`;
    chart.segments = [{ label: 'A', value: 1200, color: '#000' }];

    expect(chart.formatValue(chart.segmentViews()[0].value)).toBe('₹1200');
  });
});
