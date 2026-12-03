import { Component, Input, OnChanges, SimpleChanges, signal } from '@angular/core';
import { CHART_COLORS } from '../../../core/utils/chart-palette';

export interface BarItem {
  label: string;
  value: number;
  color?: string;
}

interface Bar {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  slotX: number;
  slotWidth: number;
  color: string;
  valueLabel: string;
  valueY: number;
  labelX: number;
  label: string;
  fullLabel: string;
}

interface TooltipView {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  value: string;
}

const VIEW_WIDTH = 680;
const PAD_LEFT = 58;
const PAD_RIGHT = 20;
const PAD_TOP = 26;
const PAD_BOTTOM = 46;
const MAX_LABEL_LENGTH = 12;
const TOOLTIP_WIDTH = 196;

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

@Component({
  selector: 'app-bar-chart',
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

          @for (bar of bars(); track bar.index) {
            <rect
              class="chart__bar"
              [class.chart__bar--muted]="hoverIndex() !== null && hoverIndex() !== bar.index"
              [attr.x]="bar.x"
              [attr.y]="bar.y"
              [attr.width]="bar.width"
              [attr.height]="bar.height"
              rx="4"
              [attr.fill]="bar.color"
            />
            <text
              class="chart__bar-value"
              [attr.x]="bar.x + bar.width / 2"
              [attr.y]="bar.valueY"
              text-anchor="middle"
            >
              {{ bar.valueLabel }}
            </text>
            <text
              class="chart__axis-text"
              [attr.x]="bar.labelX"
              [attr.y]="height - 12"
              text-anchor="end"
              [attr.transform]="'rotate(-28 ' + bar.labelX + ' ' + (height - 12) + ')'"
            >
              {{ bar.label }}
            </text>
          }

          @for (bar of bars(); track bar.index) {
            <rect
              class="chart__hit"
              [attr.x]="bar.slotX"
              [attr.y]="plotTop"
              [attr.width]="bar.slotWidth"
              [attr.height]="plotHeight"
              [attr.aria-label]="bar.fullLabel + ': ' + bar.valueLabel"
              (pointerenter)="hoverIndex.set(bar.index)"
              (pointerdown)="hoverIndex.set(bar.index)"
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
              <text class="chart__tooltip-title" x="12" y="20">{{ tooltip.label }}</text>
              <text class="chart__tooltip-value" x="12" y="42">{{ tooltip.value }}</text>
            </g>
          }
        </svg>
      }

      @if (hasData()) {
        <p class="chart__hint">Hover a bar or use the arrow keys to inspect values.</p>
      }
    </figure>
  `,
})
export class BarChart implements OnChanges {
  @Input() items: BarItem[] = [];
  @Input() height = 260;
  @Input() ariaLabel = 'Bar chart';
  @Input() emptyMessage = 'No data for the selected period.';
  @Input() formatValue: (value: number) => string = (value) =>
    new Intl.NumberFormat('en-IN').format(value);
  @Input() defaultColor: string = CHART_COLORS.primary;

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
    if (changes['items']) {
      this.hoverIndex.set(null);
    }
  }

  hasData(): boolean {
    return this.items.length > 0;
  }

  private scaleMax(): number {
    const max = this.items.reduce((acc, item) => Math.max(acc, item.value || 0), 0);
    return niceCeil(max || 1);
  }

  gridTicks(): { value: number; y: number; label: string }[] {
    const max = this.scaleMax();
    const divisions = 4;
    const ticks: { value: number; y: number; label: string }[] = [];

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

  bars(): Bar[] {
    const count = this.items.length;
    if (count === 0) {
      return [];
    }

    const max = this.scaleMax();
    const slot = this.plotWidth / count;
    const width = Math.min(slot * 0.6, 64);

    return this.items.map((item, index) => {
      const ratio = Math.max(0, item.value) / max;
      const barHeight = ratio * this.plotHeight;
      const slotX = this.plotLeft + slot * index;
      const x = slotX + (slot - width) / 2;
      const y = this.plotBottom - barHeight;

      return {
        index,
        x,
        y,
        width,
        height: barHeight,
        slotX,
        slotWidth: slot,
        color: item.color ?? this.defaultColor,
        valueLabel: this.formatValue(item.value),
        valueY: Math.max(y - 6, this.plotTop + 4),
        labelX: x + width / 2,
        label: this.truncate(item.label),
        fullLabel: item.label,
      } satisfies Bar;
    });
  }

  tooltipView(): TooltipView | null {
    const index = this.hoverIndex();
    if (index == null) {
      return null;
    }
    const bar = this.bars()[index];
    if (!bar) {
      return null;
    }

    const width = TOOLTIP_WIDTH;
    const height = 58;
    const x = Math.min(
      Math.max(bar.x + bar.width / 2 - width / 2, this.plotLeft),
      this.plotRight - width,
    );
    const y = Math.max(this.plotTop + 2, bar.y - height - 8);

    return {
      x,
      y,
      width,
      height,
      label: bar.fullLabel,
      value: bar.valueLabel,
    };
  }

  onFocus(): void {
    if (this.hoverIndex() == null && this.items.length > 0) {
      this.hoverIndex.set(0);
    }
  }

  onKeydown(event: KeyboardEvent): void {
    if (!this.items.length) {
      return;
    }
    const last = this.items.length - 1;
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

  private truncate(label: string): string {
    return label.length > MAX_LABEL_LENGTH ? `${label.slice(0, MAX_LABEL_LENGTH - 1)}…` : label;
  }
}
