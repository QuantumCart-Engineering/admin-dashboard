import { Component, Input, OnChanges, SimpleChanges, signal } from '@angular/core';
import { CHART_COLORS } from '../../../core/utils/chart-palette';

export interface LineSeries {
  name: string;
  color: string;
  values: number[];
}

interface GridTick {
  value: number;
  y: number;
  label: string;
}

interface XLabel {
  index: number;
  x: number;
  label: string;
}

interface Dot {
  index: number;
  cx: number;
  cy: number;
}

interface HitArea {
  index: number;
  x: number;
  width: number;
}

interface HoverDot extends Dot {
  seriesName: string;
  color: string;
}

interface TooltipLine {
  name: string;
  color: string;
  value: string;
}

interface TooltipView {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  lines: TooltipLine[];
}

const VIEW_WIDTH = 680;
const PAD_LEFT = 58;
const PAD_RIGHT = 20;
const PAD_TOP = 18;
const PAD_BOTTOM = 34;
const MAX_X_LABELS = 6;
const TOOLTIP_WIDTH = 176;

const niceCeil = (value: number): number => {
  if (value <= 0) {
    return 1;
  }
  const exponent = Math.floor(Math.log10(value));
  const base = Math.pow(10, exponent);
  const fraction = value / base;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * base;
};

/**
 * Dependency-free multi-series line chart rendered with inline SVG. Hovering or
 * using the arrow keys on the chart exposes the exact values for each period.
 */
@Component({
  selector: 'app-line-chart',
  standalone: true,
  template: `
    <figure class="chart">
      @if (!hasData()) {
        <p class="chart__empty">{{ emptyMessage }}</p>
      } @else {
        <svg
          class="chart__svg chart__svg--interactive"
          [attr.viewBox]="viewBox"
          role="img"
          [attr.aria-label]="ariaLabel"
          preserveAspectRatio="xMidYMid meet"
          tabindex="0"
          (keydown)="onKeydown($event)"
          (focus)="onFocus()"
          (blur)="clearHover()"
          (pointerleave)="clearHover()"
        >
          @for (tick of gridTicks(); track tick.value) {
            <line
              class="chart__grid"
              [attr.x1]="plotLeft"
              [attr.x2]="plotRight"
              [attr.y1]="tick.y"
              [attr.y2]="tick.y"
            />
            <text
              class="chart__axis-text"
              [attr.x]="plotLeft - 10"
              [attr.y]="tick.y + 4"
              text-anchor="end"
            >
              {{ tick.label }}
            </text>
          }

          @for (label of xLabels(); track label.index) {
            <text
              class="chart__axis-text"
              [attr.x]="label.x"
              [attr.y]="height - 10"
              text-anchor="middle"
            >
              {{ label.label }}
            </text>
          }

          @if (hoverIndex() !== null) {
            <line
              class="chart__hover-line"
              [attr.x1]="hoverGuideX()"
              [attr.x2]="hoverGuideX()"
              [attr.y1]="plotTop"
              [attr.y2]="plotBottom"
            />
          }

          @for (series of series; track series.name) {
            <polyline
              class="chart__line"
              [attr.points]="polylinePoints(series)"
              [attr.stroke]="series.color"
              fill="none"
            />
            @if (showDots()) {
              @for (dot of dotsFor(series); track dot.index) {
                <circle [attr.cx]="dot.cx" [attr.cy]="dot.cy" r="2.6" [attr.fill]="series.color" />
              }
            }
          }

          @if (hoverIndex() !== null) {
            @for (dot of hoverDots(); track dot.seriesName) {
              <circle
                class="chart__hover-dot"
                [attr.cx]="dot.cx"
                [attr.cy]="dot.cy"
                r="4.8"
                [attr.fill]="dot.color"
              />
            }
          }

          @for (hit of hitAreas(); track hit.index) {
            <rect
              class="chart__hit"
              [attr.x]="hit.x"
              [attr.y]="plotTop"
              [attr.width]="hit.width"
              [attr.height]="plotHeight"
              [attr.aria-label]="labels[hit.index]"
              (pointerenter)="hoverIndex.set(hit.index)"
              (pointerdown)="hoverIndex.set(hit.index)"
            />
          }

          @if (tooltipView(); as tooltip) {
            <g
              class="chart__tooltip"
              [attr.transform]="'translate(' + tooltip.x + ',' + tooltip.y + ')'"
              aria-hidden="true"
            >
              <rect
                class="chart__tooltip-bg"
                rx="8"
                [attr.width]="tooltip.width"
                [attr.height]="tooltip.height"
              />
              <text class="chart__tooltip-title" x="12" y="19">{{ tooltip.label }}</text>
              @for (line of tooltip.lines; track line.name; let i = $index) {
                <circle cx="15" [attr.cy]="36 + i * 18" r="3.5" [attr.fill]="line.color" />
                <text class="chart__tooltip-label" x="25" [attr.y]="40 + i * 18">
                  {{ line.name }}
                </text>
                <text
                  class="chart__tooltip-value"
                  [attr.x]="tooltip.width - 12"
                  [attr.y]="40 + i * 18"
                  text-anchor="end"
                >
                  {{ line.value }}
                </text>
              }
            </g>
          }
        </svg>
      }

      @if (hasData() && series.length) {
        <figcaption class="chart__legend">
          @for (series of series; track series.name) {
            <span class="chart__legend-item">
              <span class="chart__swatch" [style.background]="series.color"></span>
              {{ series.name }}
            </span>
          }
        </figcaption>
        <p class="chart__hint">Hover a point or use the arrow keys to inspect values.</p>
      }
    </figure>
  `,
})
export class LineChart implements OnChanges {
  @Input() labels: string[] = [];
  @Input() series: LineSeries[] = [];
  @Input() height = 260;
  @Input() ariaLabel = 'Line chart';
  @Input() emptyMessage = 'No data for the selected period.';
  @Input() showLegend = true;
  @Input() formatValue: (value: number) => string = (value) =>
    new Intl.NumberFormat('en-IN').format(value);

  readonly gridColor = CHART_COLORS.grid;
  readonly hoverIndex = signal<number | null>(null);

  get viewBox(): string {
    return `0 0 ${VIEW_WIDTH} ${this.height}`;
  }

  get plotLeft(): number {
    return PAD_LEFT;
  }

  get plotRight(): number {
    return VIEW_WIDTH - PAD_RIGHT;
  }

  get plotTop(): number {
    return PAD_TOP;
  }

  get plotBottom(): number {
    return this.height - PAD_BOTTOM;
  }

  private get plotWidth(): number {
    return this.plotRight - this.plotLeft;
  }

  private get plotHeight(): number {
    return this.plotBottom - this.plotTop;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['labels']) {
      this.hoverIndex.set(null);
    }
  }

  hasData(): boolean {
    return this.labels.length > 0 && this.series.some((s) => s.values.length > 0);
  }

  showDots(): boolean {
    return this.labels.length > 1 && this.labels.length <= 40;
  }

  private maxValue(): number {
    let max = 0;
    for (const series of this.series) {
      for (const value of series.values) {
        if (Number.isFinite(value) && value > max) {
          max = value;
        }
      }
    }
    return max;
  }

  private scaleMax(): number {
    return niceCeil(this.maxValue() || 1);
  }

  gridTicks(): GridTick[] {
    const max = this.scaleMax();
    const divisions = 4;
    const ticks: GridTick[] = [];

    for (let i = 0; i <= divisions; i += 1) {
      const value = (max / divisions) * i;
      ticks.push({
        value,
        y: this.plotBottom - (value / max) * this.plotHeight,
        label: this.formatValue(value),
      });
    }

    return ticks;
  }

  private xFor(index: number): number {
    const count = this.labels.length;
    if (count <= 1) {
      return this.plotLeft + this.plotWidth / 2;
    }
    return this.plotLeft + (index / (count - 1)) * this.plotWidth;
  }

  private yFor(value: number): number {
    const max = this.scaleMax();
    return this.plotBottom - (value / max) * this.plotHeight;
  }

  xLabels(): XLabel[] {
    const count = this.labels.length;
    if (count === 0) {
      return [];
    }

    const step = Math.max(1, Math.ceil(count / MAX_X_LABELS));
    const result: XLabel[] = [];

    for (let i = 0; i < count; i += step) {
      result.push({ index: i, x: this.xFor(i), label: this.labels[i] });
    }

    const lastIndex = count - 1;
    if (result[result.length - 1]?.index !== lastIndex && count > 1) {
      result.push({ index: lastIndex, x: this.xFor(lastIndex), label: this.labels[lastIndex] });
    }

    return result;
  }

  polylinePoints(series: LineSeries): string {
    return series.values
      .map((value, index) => `${this.xFor(index).toFixed(1)},${this.yFor(value).toFixed(1)}`)
      .join(' ');
  }

  dotsFor(series: LineSeries): Dot[] {
    return series.values.map((value, index) => ({
      index,
      cx: this.xFor(index),
      cy: this.yFor(value),
    }));
  }

  hitAreas(): HitArea[] {
    const count = this.labels.length;
    if (count === 0) {
      return [];
    }
    if (count === 1) {
      return [{ index: 0, x: this.plotLeft, width: this.plotWidth }];
    }

    return this.labels.map((_, index) => {
      const center = this.xFor(index);
      const left = index === 0 ? this.plotLeft : (this.xFor(index - 1) + center) / 2;
      const right = index === count - 1 ? this.plotRight : (center + this.xFor(index + 1)) / 2;
      return { index, x: left, width: right - left };
    });
  }

  hoverGuideX(): number {
    const index = this.hoverIndex();
    return index == null ? this.plotLeft : this.xFor(index);
  }

  hoverDots(): HoverDot[] {
    const index = this.hoverIndex();
    if (index == null) {
      return [];
    }
    return this.series.flatMap((series) => {
      const value = series.values[index];
      if (value === undefined || !Number.isFinite(value)) {
        return [];
      }
      return [
        {
          index,
          cx: this.xFor(index),
          cy: this.yFor(value),
          seriesName: series.name,
          color: series.color,
        },
      ];
    });
  }

  tooltipView(): TooltipView | null {
    const index = this.hoverIndex();
    if (index == null || !this.labels[index]) {
      return null;
    }

    const lines = this.series
      .filter((series) => series.values[index] !== undefined)
      .map((series) => ({
        name: series.name,
        color: series.color,
        value: this.formatValue(series.values[index] ?? 0),
      }));
    if (lines.length === 0) {
      return null;
    }

    const width = TOOLTIP_WIDTH;
    const height = 30 + lines.length * 18;
    const anchor = this.xFor(index);
    const x = Math.min(Math.max(anchor - width / 2, this.plotLeft), this.plotRight - width);
    return {
      x,
      y: this.plotTop + 4,
      width,
      height,
      label: this.labels[index],
      lines,
    };
  }

  onFocus(): void {
    if (this.hoverIndex() == null && this.labels.length > 0) {
      this.hoverIndex.set(0);
    }
  }

  onKeydown(event: KeyboardEvent): void {
    if (!this.labels.length) {
      return;
    }
    const last = this.labels.length - 1;
    const current = this.hoverIndex() ?? 0;
    let next: number | null = current;

    switch (event.key) {
      case 'ArrowRight':
        next = Math.min(last, current + 1);
        break;
      case 'ArrowLeft':
        next = Math.max(0, current - 1);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      case 'Escape':
        next = null;
        break;
      default:
        return;
    }

    event.preventDefault();
    this.hoverIndex.set(next);
  }

  clearHover(): void {
    this.hoverIndex.set(null);
  }
}
