import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AnalyticsApi } from '../../../core/api/analytics-api';
import { NotificationService } from '../../../core/services/notification.service';
import { metricTrend, percentChange, pointChange } from '../../../core/utils/analytics';
import { formatCompactCurrency, formatCurrency } from '../../../core/utils/money';
import {
  formatIsoDate,
  formatPeriodLabel,
  presetRange,
  previousRange,
} from '../../../core/utils/report-range';
import { CHART_COLORS } from '../../../core/utils/chart-palette';
import type {
  CustomerReportSummary,
  OrderReportPoint,
  OrderReportSummary,
  PaymentReportPoint,
  PaymentReportSummary,
  ProductReportSummary,
  ReportBucket,
  ReportRange,
  TopProduct,
} from '../../../core/models/analytics';
import type { LineSeries } from '../../../shared/components/charts/line-chart';
import type { BarItem } from '../../../shared/components/charts/bar-chart';
import type { DonutSegment } from '../../../shared/components/charts/donut-chart';
import { LineChart } from '../../../shared/components/charts/line-chart';
import { BarChart } from '../../../shared/components/charts/bar-chart';
import { DonutChart } from '../../../shared/components/charts/donut-chart';
import { RangeBar } from '../../../shared/components/range-bar/range-bar';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { Skeleton } from '../../../shared/components/skeleton/skeleton';

interface ComparisonSnapshot {
  order: OrderReportSummary | null;
  payment: PaymentReportSummary | null;
  customer: CustomerReportSummary | null;
}

type PaymentView = 'outcomes' | 'amount';

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [RouterLink, LineChart, BarChart, DonutChart, RangeBar, EmptyState, Skeleton],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.css',
})
export class DashboardPage implements OnInit {
  private readonly analytics = inject(AnalyticsApi);
  private readonly notify = inject(NotificationService);
  private loadToken = 0;
  private productLoadToken = 0;

  readonly range = signal<ReportRange>(presetRange('30d'));
  readonly bucket = signal<ReportBucket>('day');
  readonly loading = signal(true);
  readonly productLoading = signal(true);
  readonly lowStockThreshold = signal(10);
  readonly paymentView = signal<PaymentView>('outcomes');

  readonly orderSummary = signal<OrderReportSummary | null>(null);
  readonly paymentSummary = signal<PaymentReportSummary | null>(null);
  readonly customerSummary = signal<CustomerReportSummary | null>(null);
  readonly orderPoints = signal<OrderReportPoint[]>([]);
  readonly paymentPoints = signal<PaymentReportPoint[]>([]);
  readonly topProducts = signal<TopProduct[]>([]);
  readonly productSummary = signal<ProductReportSummary | null>(null);
  readonly comparison = signal<ComparisonSnapshot | null>(null);

  readonly thresholdOptions = [5, 10, 25, 50];

  readonly money = formatCurrency;
  readonly compactMoney = formatCompactCurrency;
  readonly moneyFormatter = (value: number) => formatCompactCurrency(value);
  readonly countFormatter = (value: number) =>
    new Intl.NumberFormat('en-IN').format(Math.round(value));

  readonly rangeLabel = computed(() => {
    const range = this.range();
    return `${formatIsoDate(range.from)} – ${formatIsoDate(range.to)}`;
  });

  readonly comparisonRange = computed(() => previousRange(this.range()));

  readonly comparisonLabel = computed(() => {
    const range = this.comparisonRange();
    return `vs ${formatIsoDate(range.from)} – ${formatIsoDate(range.to)}`;
  });

  readonly grossSalesTrend = computed(() =>
    metricTrend(
      percentChange(this.orderSummary()?.grossSales, this.comparison()?.order?.grossSales),
    ),
  );

  readonly confirmedOrdersTrend = computed(() =>
    metricTrend(
      percentChange(
        this.orderSummary()?.confirmedOrders,
        this.comparison()?.order?.confirmedOrders,
      ),
    ),
  );

  readonly averageOrderTrend = computed(() =>
    metricTrend(
      percentChange(
        this.orderSummary()?.averageOrderValue,
        this.comparison()?.order?.averageOrderValue,
      ),
    ),
  );

  readonly successRateTrend = computed(() =>
    metricTrend(
      pointChange(this.paymentSummary()?.successRate, this.comparison()?.payment?.successRate),
      ' pts',
    ),
  );

  readonly newCustomersTrend = computed(() =>
    metricTrend(
      percentChange(
        this.customerSummary()?.newCustomers,
        this.comparison()?.customer?.newCustomers,
      ),
    ),
  );

  readonly inventoryAlerts = computed(() => {
    const summary = this.productSummary();
    return (summary?.activeLowStock ?? 0) + (summary?.activeOutOfStock ?? 0);
  });

  readonly stockAvailability = computed(() => {
    const summary = this.productSummary();
    if (!summary || summary.activeProducts === 0) {
      return 0;
    }
    return (summary.activeInStock / summary.activeProducts) * 100;
  });

  readonly stockHealthSegments = computed<DonutSegment[]>(() => {
    const summary = this.productSummary();
    if (!summary) {
      return [];
    }
    return [
      { label: 'In stock', value: summary.activeInStock, color: CHART_COLORS.success },
      { label: 'Low stock', value: summary.activeLowStock, color: CHART_COLORS.warning },
      { label: 'Out of stock', value: summary.activeOutOfStock, color: CHART_COLORS.error },
    ];
  });

  readonly orderValueSegments = computed<DonutSegment[]>(() => {
    const summary = this.orderSummary();
    if (!summary) {
      return [];
    }
    return [
      { label: 'Confirmed value', value: summary.grossSales, color: CHART_COLORS.success },
      { label: 'Pending value', value: summary.pendingValue, color: CHART_COLORS.warning },
      { label: 'Cancelled value', value: summary.cancelledValue, color: CHART_COLORS.neutral },
    ];
  });

  readonly orderValueTotal = computed(() => {
    const summary = this.orderSummary();
    if (!summary) {
      return 0;
    }
    return summary.grossSales + summary.pendingValue + summary.cancelledValue;
  });

  readonly orderValueTotalLabel = computed(() => formatCompactCurrency(this.orderValueTotal()));

  ngOnInit(): void {
    void this.loadProductSummary();
    void this.load();
  }

  onRangeChange(next: ReportRange) {
    this.range.set(next);
    void this.load();
  }

  setBucket(bucket: ReportBucket) {
    if (this.bucket() === bucket) {
      return;
    }
    this.bucket.set(bucket);
    void this.load();
  }

  setPaymentView(view: PaymentView) {
    if (this.paymentView() === view) {
      return;
    }
    this.paymentView.set(view);
  }

  onThresholdChange(event: Event) {
    const value = Number((event.target as HTMLSelectElement).value);
    if (!Number.isFinite(value) || value < 0) {
      return;
    }
    this.lowStockThreshold.set(value);
    void this.loadProductSummary();
  }

  refresh() {
    void this.load();
    void this.loadProductSummary();
  }

  async load() {
    const token = ++this.loadToken;
    this.loading.set(true);
    const range = this.range();
    const bucket = this.bucket();
    const previous = previousRange(range);

    const [
      orderSummary,
      orderTimeseries,
      topProducts,
      paymentSummary,
      paymentTimeseries,
      customerSummary,
      previousOrder,
      previousPayment,
      previousCustomer,
    ] = await Promise.allSettled([
      firstValueFrom(this.analytics.getOrderSummary(range)),
      firstValueFrom(this.analytics.getOrderTimeseries(range, bucket)),
      firstValueFrom(this.analytics.getTopProducts(range, 10)),
      firstValueFrom(this.analytics.getPaymentSummary(range)),
      firstValueFrom(this.analytics.getPaymentTimeseries(range, bucket)),
      firstValueFrom(this.analytics.getCustomerSummary(range)),
      firstValueFrom(this.analytics.getOrderSummary(previous)),
      firstValueFrom(this.analytics.getPaymentSummary(previous)),
      firstValueFrom(this.analytics.getCustomerSummary(previous)),
    ]);

    if (token !== this.loadToken) {
      return;
    }

    this.orderSummary.set(orderSummary.status === 'fulfilled' ? orderSummary.value : null);
    this.orderPoints.set(
      orderTimeseries.status === 'fulfilled' ? orderTimeseries.value.points : [],
    );
    this.topProducts.set(topProducts.status === 'fulfilled' ? topProducts.value.products : []);
    this.paymentSummary.set(paymentSummary.status === 'fulfilled' ? paymentSummary.value : null);
    this.paymentPoints.set(
      paymentTimeseries.status === 'fulfilled' ? paymentTimeseries.value.points : [],
    );
    this.customerSummary.set(customerSummary.status === 'fulfilled' ? customerSummary.value : null);
    this.comparison.set({
      order: previousOrder.status === 'fulfilled' ? previousOrder.value : null,
      payment: previousPayment.status === 'fulfilled' ? previousPayment.value : null,
      customer: previousCustomer.status === 'fulfilled' ? previousCustomer.value : null,
    });

    const rejected = [
      [orderSummary, 'order summary'],
      [orderTimeseries, 'order trend'],
      [topProducts, 'top products'],
      [paymentSummary, 'payment summary'],
      [paymentTimeseries, 'payment trend'],
      [customerSummary, 'customer summary'],
    ] as const;

    for (const [result, label] of rejected) {
      if (result.status === 'rejected') {
        this.notify.showWarning(`Could not load the ${label}.`);
      }
    }

    if (
      [previousOrder, previousPayment, previousCustomer].some(
        (result) => result.status === 'rejected',
      )
    ) {
      this.notify.showWarning('Could not load the previous-period comparison.');
    }

    this.loading.set(false);
  }

  async loadProductSummary() {
    const token = ++this.productLoadToken;
    this.productLoading.set(true);
    try {
      const summary = await firstValueFrom(
        this.analytics.getProductSummary(this.lowStockThreshold()),
      );
      if (token === this.productLoadToken) {
        this.productSummary.set(summary);
      }
    } catch {
      if (token === this.productLoadToken) {
        this.productSummary.set(null);
        this.notify.showWarning('Could not load the catalogue summary.');
      }
    } finally {
      if (token === this.productLoadToken) {
        this.productLoading.set(false);
      }
    }
  }

  get periodLabels(): string[] {
    return this.orderPoints().map((point) => formatPeriodLabel(point.period));
  }

  get paymentPeriodLabels(): string[] {
    return this.paymentPoints().map((point) => formatPeriodLabel(point.period));
  }

  get grossSalesSeries(): LineSeries[] {
    return [
      {
        name: 'Gross sales',
        color: CHART_COLORS.primary,
        values: this.orderPoints().map((point) => point.grossSales),
      },
    ];
  }

  get orderSeries(): LineSeries[] {
    const points = this.orderPoints();
    return [
      { name: 'Orders', color: CHART_COLORS.violet, values: points.map((p) => p.orders) },
      {
        name: 'Confirmed',
        color: CHART_COLORS.success,
        values: points.map((p) => p.confirmedOrders),
      },
    ];
  }

  get paymentSeries(): LineSeries[] {
    const points = this.paymentPoints();
    if (this.paymentView() === 'amount') {
      return [
        {
          name: 'Successful amount',
          color: CHART_COLORS.cyan,
          values: points.map((point) => point.amount),
        },
      ];
    }
    return [
      {
        name: 'Successful',
        color: CHART_COLORS.success,
        values: points.map((point) => point.success),
      },
      { name: 'Failed', color: CHART_COLORS.error, values: points.map((point) => point.failed) },
    ];
  }

  get paymentValueFormatter(): (value: number) => string {
    return this.paymentView() === 'amount' ? this.moneyFormatter : this.countFormatter;
  }

  get orderStatusSegments(): DonutSegment[] {
    const summary = this.orderSummary();
    if (!summary) {
      return [];
    }
    return [
      { label: 'Confirmed', value: summary.confirmedOrders, color: CHART_COLORS.success },
      {
        label: 'Pending payment',
        value: summary.pendingPaymentOrders,
        color: CHART_COLORS.warning,
      },
      { label: 'Cancelled', value: summary.cancelledOrders, color: CHART_COLORS.error },
    ];
  }

  get paymentStatusSegments(): DonutSegment[] {
    const summary = this.paymentSummary();
    if (!summary) {
      return [];
    }
    return [
      { label: 'Success', value: summary.success, color: CHART_COLORS.success },
      { label: 'Failed', value: summary.failed, color: CHART_COLORS.error },
      { label: 'Refunded', value: summary.refunded, color: CHART_COLORS.cyan },
      { label: 'Refund pending', value: summary.refundPending, color: CHART_COLORS.warning },
      { label: 'Processing', value: summary.processing, color: CHART_COLORS.primary },
      { label: 'Initiated', value: summary.initiated, color: CHART_COLORS.neutral },
    ];
  }

  get topProductBars(): BarItem[] {
    return this.topProducts().map((product) => ({
      label: product.productName,
      value: product.revenue,
    }));
  }

  get totalOrdersLabel(): string {
    return String(this.orderSummary()?.totalOrders ?? 0);
  }

  get paymentTotalLabel(): string {
    return String(this.paymentSummary()?.totalPayments ?? 0);
  }
}
