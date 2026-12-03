import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { TitleCasePipe } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { AnalyticsApi } from '../../../core/api/analytics-api';
import { NotificationService } from '../../../core/services/notification.service';
import { toCsv, downloadCsv, CsvColumn } from '../../../core/utils/csv';
import {
  downloadReportPdf,
  PdfChart,
  PdfLegendItem,
  PdfMetric,
  PdfTable,
} from '../../../core/utils/report-pdf';
import { formatCurrency, formatCompactCurrency } from '../../../core/utils/money';
import { formatIsoDate, formatPeriodLabel, presetRange } from '../../../core/utils/report-range';
import { CHART_COLORS } from '../../../core/utils/chart-palette';
import type {
  CustomerReportSummary,
  OrderReportSummary,
  OrderReportTimeseries,
  OrderTopProducts,
  PaymentReportSummary,
  PaymentReportTimeseries,
  ProductReportSummary,
  ReportBucket,
  ReportRange,
} from '../../../core/models/analytics';
import type { LineSeries } from '../../../shared/components/charts/line-chart';
import type { DonutSegment } from '../../../shared/components/charts/donut-chart';
import type { BarItem } from '../../../shared/components/charts/bar-chart';
import { RangeBar } from '../../../shared/components/range-bar/range-bar';
import { Skeleton } from '../../../shared/components/skeleton/skeleton';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { LineChart } from '../../../shared/components/charts/line-chart';
import { DonutChart } from '../../../shared/components/charts/donut-chart';
import { BarChart } from '../../../shared/components/charts/bar-chart';

interface KeyValue { label: string; value: string; }
type ReportId = 'orders' | 'payments' | 'customers' | 'products' | 'catalogue';
interface ReportTile {
  id: ReportId;
  title: string;
  description: string;
  icon: string;
  metric: () => string;
  hint: () => string;
}

@Component({
  selector: 'app-reports-page',
  standalone: true,
  imports: [RangeBar, Skeleton, EmptyState, LineChart, DonutChart, BarChart, TitleCasePipe],
  templateUrl: './reports-page.html',
  styleUrl: './reports-page.css',
})
export class ReportsPage implements OnInit {
  private readonly analytics = inject(AnalyticsApi);
  private readonly notify = inject(NotificationService);
  readonly reportContent = viewChild<ElementRef<HTMLElement>>('reportContent');

  readonly range = signal<ReportRange>(presetRange('30d'));
  readonly bucket = signal<ReportBucket>('day');
  readonly loading = signal(true);
  readonly exportingPdf = signal(false);
  readonly selectedReport = signal<ReportId | null>(null);

  readonly orderSummary = signal<OrderReportSummary | null>(null);
  readonly orderTimeseries = signal<OrderReportTimeseries | null>(null);
  readonly topProducts = signal<OrderTopProducts | null>(null);
  readonly paymentSummary = signal<PaymentReportSummary | null>(null);
  readonly paymentTimeseries = signal<PaymentReportTimeseries | null>(null);
  readonly customerSummary = signal<CustomerReportSummary | null>(null);
  readonly productSummary = signal<ProductReportSummary | null>(null);

  readonly money = formatCurrency;
  readonly compactMoney = formatCompactCurrency;
  readonly moneyFormatter = (v: number) => formatCompactCurrency(v);
  readonly countFormatter = (v: number) => new Intl.NumberFormat('en-IN').format(Math.round(v));

  readonly rangeLabel = computed(() => {
    const r = this.range();
    return `${formatIsoDate(r.from)} – ${formatIsoDate(r.to)}`;
  });

  readonly tiles: ReportTile[] = [
    { id: 'orders', title: 'Orders', description: 'Order volume, revenue and status trends.', icon: 'orders', metric: () => this.countFormatter(this.orderSummary()?.totalOrders ?? 0), hint: () => `${this.money(this.orderSummary()?.grossSales ?? 0)} gross sales` },
    { id: 'payments', title: 'Payments', description: 'Gateway outcomes, success rate and value.', icon: 'payments', metric: () => `${(this.paymentSummary()?.successRate ?? 0).toFixed(1)}%`, hint: () => `${this.countFormatter(this.paymentSummary()?.totalPayments ?? 0)} payments` },
    { id: 'customers', title: 'Customers', description: 'Customer base, status and new registrations.', icon: 'customers', metric: () => this.countFormatter(this.customerSummary()?.totalCustomers ?? 0), hint: () => `${this.countFormatter(this.customerSummary()?.newCustomers ?? 0)} new in range` },
    { id: 'products', title: 'Top Products', description: 'Best sellers by units and revenue.', icon: 'products', metric: () => this.countFormatter(this.topProducts()?.products.length ?? 0), hint: () => 'Top sellers in range' },
    { id: 'catalogue', title: 'Catalogue & Inventory', description: 'Product status and stock health.', icon: 'catalogue', metric: () => this.countFormatter(this.productSummary()?.totalProducts ?? 0), hint: () => `${this.countFormatter(this.productSummary()?.activeLowStock ?? 0)} low / ${this.countFormatter(this.productSummary()?.activeOutOfStock ?? 0)} out` },
  ];

  ngOnInit(): void { void this.load(); }

  onRangeChange(next: ReportRange) { this.range.set(next); void this.load(); }
  setBucket(bucket: ReportBucket) { if (this.bucket() === bucket) return; this.bucket.set(bucket); void this.load(); }
  refresh() { void this.load(); }
  openReport(id: ReportId) { this.selectedReport.set(id); }
  backToDashboard() { this.selectedReport.set(null); }

  async load() {
    this.loading.set(true);
    const range = this.range();
    const bucket = this.bucket();
    const [orderSummary, orderTimeseries, topProducts, paymentSummary, paymentTimeseries, customerSummary, productSummary] = await Promise.allSettled([
      firstValueFrom(this.analytics.getOrderSummary(range)),
      firstValueFrom(this.analytics.getOrderTimeseries(range, bucket)),
      firstValueFrom(this.analytics.getTopProducts(range, 10)),
      firstValueFrom(this.analytics.getPaymentSummary(range)),
      firstValueFrom(this.analytics.getPaymentTimeseries(range, bucket)),
      firstValueFrom(this.analytics.getCustomerSummary(range)),
      firstValueFrom(this.analytics.getProductSummary(10)),
    ]);

    this.orderSummary.set(orderSummary.status === 'fulfilled' ? orderSummary.value : null);
    this.orderTimeseries.set(orderTimeseries.status === 'fulfilled' ? orderTimeseries.value : null);
    this.topProducts.set(topProducts.status === 'fulfilled' ? topProducts.value : null);
    this.paymentSummary.set(paymentSummary.status === 'fulfilled' ? paymentSummary.value : null);
    this.paymentTimeseries.set(paymentTimeseries.status === 'fulfilled' ? paymentTimeseries.value : null);
    this.customerSummary.set(customerSummary.status === 'fulfilled' ? customerSummary.value : null);
    this.productSummary.set(productSummary.status === 'fulfilled' ? productSummary.value : null);

    const rejected = [
      [orderSummary, 'order summary'], [orderTimeseries, 'order timeseries'], [topProducts, 'top products'],
      [paymentSummary, 'payment summary'], [paymentTimeseries, 'payment timeseries'], [customerSummary, 'customer summary'], [productSummary, 'product summary'],
    ] as const;
    for (const [result, label] of rejected) if (result.status === 'rejected') this.notify.showWarning(`Could not load the ${label}.`);
    this.loading.set(false);
  }

  periodLabel(period: string): string { return formatPeriodLabel(period); }

  orderSummaryRows(): KeyValue[] {
    const s = this.orderSummary(); if (!s) return [];
    return [
      { label: 'Total orders', value: String(s.totalOrders) }, { label: 'Confirmed orders', value: String(s.confirmedOrders) },
      { label: 'Pending payment orders', value: String(s.pendingPaymentOrders) }, { label: 'Cancelled orders', value: String(s.cancelledOrders) },
      { label: 'Gross sales', value: this.money(s.grossSales) }, { label: 'Pending value', value: this.money(s.pendingValue) },
      { label: 'Cancelled value', value: this.money(s.cancelledValue) }, { label: 'Average order value', value: this.money(s.averageOrderValue) },
    ];
  }
  paymentSummaryRows(): KeyValue[] {
    const s = this.paymentSummary(); if (!s) return [];
    return [
      { label: 'Total payments', value: String(s.totalPayments) }, { label: 'Successful', value: String(s.success) },
      { label: 'Failed', value: String(s.failed) }, { label: 'Processing', value: String(s.processing) },
      { label: 'Initiated', value: String(s.initiated) }, { label: 'Refund pending', value: String(s.refundPending) },
      { label: 'Refunded', value: String(s.refunded) }, { label: 'Successful amount', value: this.money(s.successfulAmount) },
      { label: 'Success rate', value: `${s.successRate.toFixed(2)}%` },
    ];
  }
  customerSummaryRows(): KeyValue[] {
    const s = this.customerSummary(); if (!s) return [];
    return [
      { label: 'Total customers', value: String(s.totalCustomers) }, { label: 'Active', value: String(s.activeCustomers) },
      { label: 'Blocked', value: String(s.blockedCustomers) }, { label: 'Deleted', value: String(s.deletedCustomers) },
      { label: 'New in range', value: String(s.newCustomers) },
    ];
  }
  productSummaryRows(): KeyValue[] {
    const s = this.productSummary(); if (!s) return [];
    return [
      { label: 'Total products', value: String(s.totalProducts) }, { label: 'Active', value: String(s.activeProducts) },
      { label: 'Inactive', value: String(s.inactiveProducts) }, { label: 'Out of stock (status)', value: String(s.outOfStockStatusProducts) },
      { label: 'Archived', value: String(s.archivedProducts) }, { label: 'Active out of stock', value: String(s.activeOutOfStock) },
      { label: 'Active low stock', value: String(s.activeLowStock) }, { label: 'Active in stock', value: String(s.activeInStock) },
      { label: 'Low stock threshold', value: String(s.lowStockThreshold) }, { label: 'Total categories', value: String(s.totalCategories) },
      { label: 'Active categories', value: String(s.activeCategories) },
    ];
  }

  get orderLabels(): string[] { return (this.orderTimeseries()?.points ?? []).map(p => formatPeriodLabel(p.period)); }
  get paymentLabels(): string[] { return (this.paymentTimeseries()?.points ?? []).map(p => formatPeriodLabel(p.period)); }
  get orderSalesSeries(): LineSeries[] { return [{ name: 'Gross sales', color: CHART_COLORS.primary, values: (this.orderTimeseries()?.points ?? []).map(p => p.grossSales) }]; }
  get orderCountSeries(): LineSeries[] { const pts = this.orderTimeseries()?.points ?? []; return [{ name: 'Orders', color: CHART_COLORS.violet, values: pts.map(p => p.orders) }, { name: 'Confirmed', color: CHART_COLORS.success, values: pts.map(p => p.confirmedOrders) }]; }
  get paymentSeries(): LineSeries[] { const pts = this.paymentTimeseries()?.points ?? []; return [{ name: 'Successful', color: CHART_COLORS.success, values: pts.map(p => p.success) }, { name: 'Failed', color: CHART_COLORS.error, values: pts.map(p => p.failed) }]; }
  get paymentAmountSeries(): LineSeries[] { return [{ name: 'Successful amount', color: CHART_COLORS.cyan, values: (this.paymentTimeseries()?.points ?? []).map(p => p.amount) }]; }
  get orderStatusSegments(): DonutSegment[] { const s = this.orderSummary(); if (!s) return []; return [{ label: 'Confirmed', value: s.confirmedOrders, color: CHART_COLORS.success }, { label: 'Pending payment', value: s.pendingPaymentOrders, color: CHART_COLORS.warning }, { label: 'Cancelled', value: s.cancelledOrders, color: CHART_COLORS.error }]; }
  get paymentStatusSegments(): DonutSegment[] { const s = this.paymentSummary(); if (!s) return []; return [{ label: 'Success', value: s.success, color: CHART_COLORS.success }, { label: 'Failed', value: s.failed, color: CHART_COLORS.error }, { label: 'Refunded', value: s.refunded, color: CHART_COLORS.cyan }, { label: 'Refund pending', value: s.refundPending, color: CHART_COLORS.warning }, { label: 'Processing', value: s.processing, color: CHART_COLORS.primary }, { label: 'Initiated', value: s.initiated, color: CHART_COLORS.neutral }]; }
  get customerSegments(): DonutSegment[] { const s = this.customerSummary(); if (!s) return []; return [{ label: 'Active', value: s.activeCustomers, color: CHART_COLORS.success }, { label: 'Blocked', value: s.blockedCustomers, color: CHART_COLORS.warning }, { label: 'Deleted', value: s.deletedCustomers, color: CHART_COLORS.error }]; }
  get stockSegments(): DonutSegment[] { const s = this.productSummary(); if (!s) return []; return [{ label: 'In stock', value: s.activeInStock, color: CHART_COLORS.success }, { label: 'Low stock', value: s.activeLowStock, color: CHART_COLORS.warning }, { label: 'Out of stock', value: s.activeOutOfStock, color: CHART_COLORS.error }]; }
  get catalogueSegments(): DonutSegment[] { const s = this.productSummary(); if (!s) return []; return [{ label: 'Active', value: s.activeProducts, color: CHART_COLORS.primary }, { label: 'Inactive', value: s.inactiveProducts, color: CHART_COLORS.neutral }, { label: 'Out of stock status', value: s.outOfStockStatusProducts, color: CHART_COLORS.warning }, { label: 'Archived', value: s.archivedProducts, color: CHART_COLORS.error }]; }
  get topProductBars(): BarItem[] { return (this.topProducts()?.products ?? []).map(p => ({ label: p.productName, value: p.revenue })); }
  get topProductUnitsBars(): BarItem[] { return (this.topProducts()?.products ?? []).map(p => ({ label: p.productName, value: p.unitsSold, color: CHART_COLORS.violet })); }

  exportOrderSummary() { this.exportKeyValues('order-summary', this.orderSummaryRows()); }
  exportPaymentSummary() { this.exportKeyValues('payment-summary', this.paymentSummaryRows()); }
  exportCustomerSummary() { this.exportKeyValues('customer-summary', this.customerSummaryRows()); }
  exportProductSummary() { this.exportKeyValues('catalogue-inventory-summary', this.productSummaryRows()); }
  exportOrderTimeseries() { const d = this.orderTimeseries(); if (!d) return; this.download('order-timeseries', d.points, [{ header: 'Period', value: r => this.periodLabel(r.period) }, { header: 'Orders', value: r => r.orders }, { header: 'Confirmed', value: r => r.confirmedOrders }, { header: 'Gross sales', value: r => this.money(r.grossSales) }]); }
  exportPaymentTimeseries() { const d = this.paymentTimeseries(); if (!d) return; this.download('payment-timeseries', d.points, [{ header: 'Period', value: r => this.periodLabel(r.period) }, { header: 'Successful', value: r => r.success }, { header: 'Failed', value: r => r.failed }, { header: 'Successful amount', value: r => this.money(r.amount) }]); }
  exportTopProducts() { const d = this.topProducts(); if (!d) return; this.download('top-products', d.products, [{ header: 'Product', value: r => r.productName }, { header: 'SKU', value: r => r.sku }, { header: 'Units sold', value: r => r.unitsSold }, { header: 'Revenue', value: r => this.money(r.revenue) }]); }

  private exportKeyValues(name: string, rows: KeyValue[]) { this.download(name, rows, [{ header: 'Metric', value: r => r.label }, { header: 'Value', value: r => r.value }]); }
  private download<T>(name: string, rows: T[], columns: CsvColumn<T>[]) {
    const range = this.range(); downloadCsv(`${name}_${range.from}_${range.to}.csv`, toCsv(rows, columns)); this.notify.showSuccess('CSV export started.');
  }

  private chartFromElement(element: HTMLElement, index: number): PdfChart {
    const title =
      element.querySelector('h2')?.textContent?.trim() ||
      element.dataset['pdfChart'] ||
      `Chart ${index + 1}`;
    const description =
      element.querySelector('.chart-card__head p')?.textContent?.trim() || undefined;

    const legend: PdfLegendItem[] = Array.from(
      element.querySelectorAll<HTMLElement>('.chart__legend-item'),
    )
      .map((item) => {
        const swatch = item.querySelector<HTMLElement>('.chart__swatch');
        const color = swatch
          ? swatch.style.background || getComputedStyle(swatch).backgroundColor
          : '';
        const labelEl = item.querySelector<HTMLElement>('.chart__legend-label');
        const valueEl = item.querySelector<HTMLElement>('.chart__legend-value');
        const label = (labelEl?.textContent ?? item.textContent ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        const value = valueEl?.textContent?.replace(/\s+/g, ' ').trim();
        return { label, color, ...(value ? { value } : {}) };
      })
      .filter((item) => item.label);

    return {
      title,
      description,
      element,
      ...(legend.length ? { legend } : {}),
    };
  }

  private collectCharts(): PdfChart[] {
    const container = this.reportContent()?.nativeElement;
    return Array.from(container?.querySelectorAll<HTMLElement>('[data-pdf-chart]') ?? []).map(
      (element, index) => this.chartFromElement(element, index),
    );
  }

  private pdfMetrics(id: ReportId): PdfMetric[] {
    switch (id) {
      case 'orders':
        return this.orderSummaryRows().slice(0, 4);
      case 'payments':
        return this.paymentSummaryRows().slice(0, 4);
      case 'customers':
        return this.customerSummaryRows();
      case 'products':
        return [
          {
            label: 'Products listed',
            value: this.countFormatter(this.topProducts()?.products.length ?? 0),
          },
          { label: 'Range', value: this.rangeLabel() },
        ];
      case 'catalogue':
        return this.productSummaryRows().slice(0, 4);
    }
  }

  private pdfTables(id: ReportId): PdfTable[] {
    switch (id) {
      case 'orders':
        return [
          {
            title: 'Order summary',
            columns: ['Metric', 'Value'],
            widths: [3, 1],
            rows: this.orderSummaryRows().map((row) => [row.label, row.value]),
          },
          {
            title: 'Orders over time',
            columns: ['Period', 'Orders', 'Confirmed', 'Gross sales'],
            widths: [2, 1, 1, 2],
            rows: (this.orderTimeseries()?.points ?? []).map((point) => [
              this.periodLabel(point.period),
              String(point.orders),
              String(point.confirmedOrders),
              this.money(point.grossSales),
            ]),
          },
        ];
      case 'payments':
        return [
          {
            title: 'Payment summary',
            columns: ['Metric', 'Value'],
            widths: [3, 1],
            rows: this.paymentSummaryRows().map((row) => [row.label, row.value]),
          },
          {
            title: 'Payments over time',
            columns: ['Period', 'Successful', 'Failed', 'Successful amount'],
            widths: [2, 1, 1, 2],
            rows: (this.paymentTimeseries()?.points ?? []).map((point) => [
              this.periodLabel(point.period),
              String(point.success),
              String(point.failed),
              this.money(point.amount),
            ]),
          },
        ];
      case 'customers':
        return [
          {
            title: 'Customer summary',
            columns: ['Metric', 'Value'],
            widths: [3, 1],
            rows: this.customerSummaryRows().map((row) => [row.label, row.value]),
          },
        ];
      case 'products':
        return [
          {
            title: 'Top products',
            columns: ['Product', 'SKU', 'Units sold', 'Revenue'],
            widths: [3, 1, 1, 1.6],
            rows: (this.topProducts()?.products ?? []).map((product) => [
              product.productName,
              product.sku,
              String(product.unitsSold),
              this.money(product.revenue),
            ]),
          },
        ];
      case 'catalogue':
        return [
          {
            title: 'Catalogue & inventory summary',
            columns: ['Metric', 'Value'],
            widths: [3, 1],
            rows: this.productSummaryRows().map((row) => [row.label, row.value]),
          },
        ];
    }
  }

  async downloadPdf() {
    const id = this.selectedReport(); if (!id || this.exportingPdf()) return;
    this.exportingPdf.set(true);
    try {
      const title = `${id === 'products' ? 'Top Products' : id === 'catalogue' ? 'Catalogue & Inventory' : id.charAt(0).toUpperCase() + id.slice(1)} Report`;
      await downloadReportPdf({
        title,
        subtitle: `${this.rangeLabel()} · Grouped by ${this.bucket()}`,
        generatedAt: new Date().toLocaleString('en-IN'),
        filename: `${id}-report_${this.range().from}_${this.range().to}.pdf`,
        metrics: this.pdfMetrics(id),
        charts: this.collectCharts(),
        tables: this.pdfTables(id),
      });
      this.notify.showSuccess('PDF export started.');
    } catch {
      this.notify.showError('Could not generate the PDF report.');
    } finally {
      this.exportingPdf.set(false);
    }
  }
}
