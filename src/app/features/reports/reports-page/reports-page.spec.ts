import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ReportsPage } from './reports-page';
import { AnalyticsApi } from '../../../core/api/analytics-api';
import { NotificationService } from '../../../core/services/notification.service';
import { toCsv } from '../../../core/utils/csv';

const orderSummary = { totalOrders: 10, confirmedOrders: 7, pendingPaymentOrders: 2, cancelledOrders: 1, grossSales: 5000, pendingValue: 700, cancelledValue: 100, averageOrderValue: 714.29 };
const paymentSummary = { totalPayments: 12, success: 9, failed: 2, processing: 1, initiated: 0, refundPending: 0, refunded: 0, successfulAmount: 4500, successRate: 75 };
const customerSummary = { totalCustomers: 20, activeCustomers: 18, blockedCustomers: 1, deletedCustomers: 1, newCustomers: 3 };
const productSummary = { totalProducts: 30, activeProducts: 25, inactiveProducts: 3, outOfStockStatusProducts: 2, archivedProducts: 0, activeOutOfStock: 1, activeLowStock: 4, activeInStock: 20, lowStockThreshold: 10, totalCategories: 5, activeCategories: 4 };
const orderTimeseries = { bucket: 'day', from: '2026-01-01', to: '2026-01-31', points: [{ period: '2026-01-01', orders: 2, confirmedOrders: 1, grossSales: 100 }] };
const paymentTimeseries = { bucket: 'day', from: '2026-01-01', to: '2026-01-31', points: [{ period: '2026-01-01', success: 1, failed: 0, amount: 100 }] };
const topProducts = { from: '2026-01-01', to: '2026-01-31', limit: 10, products: [{ productId: 'p1', productName: 'Widget', sku: 'W-1', unitsSold: 3, revenue: 300 }] };

class MockAnalyticsApi {
  getOrderSummary = vi.fn(() => of(orderSummary));
  getOrderTimeseries = vi.fn(() => of(orderTimeseries));
  getTopProducts = vi.fn(() => of(topProducts));
  getPaymentSummary = vi.fn(() => of(paymentSummary));
  getPaymentTimeseries = vi.fn(() => of(paymentTimeseries));
  getCustomerSummary = vi.fn(() => of(customerSummary));
  getProductSummary = vi.fn(() => of(productSummary));
}

class MockNotify { showSuccess = vi.fn(); showWarning = vi.fn(); showError = vi.fn(); }

describe('ReportsPage', () => {
  async function setup() {
    await TestBed.configureTestingModule({
      imports: [ReportsPage],
      providers: [
        { provide: AnalyticsApi, useClass: MockAnalyticsApi },
        { provide: NotificationService, useClass: MockNotify },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ReportsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('renders report tiles on dashboard view', async () => {
    const fixture = await setup();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.report-tile').length).toBe(5);
    expect(el.textContent).toContain('Orders');
    expect(el.textContent).toContain('Payments');
  });

  it('opens detail view and shows back/download actions', async () => {
    const fixture = await setup();
    const el: HTMLElement = fixture.nativeElement;
    (el.querySelector('.report-tile') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedReport()).toBe('orders');
    expect(el.textContent).toContain('All reports');
    expect(el.textContent).toContain('Download PDF');
    expect(el.textContent).toContain('Export CSV');
  });

  it('exports CSV for selected report table', async () => {
    const fixture = await setup();
    const comp = fixture.componentInstance;
    const spy = vi.spyOn(comp as any, 'download').mockImplementation(() => {});
    comp.exportOrderSummary();
    expect(spy).toHaveBeenCalled();
  });

  it('formats CSV rows with the same labels and values shown on screen', async () => {
    const fixture = await setup();
    const comp = fixture.componentInstance;
    const spy = vi.spyOn(comp as any, 'download').mockImplementation(() => {});

    comp.exportOrderTimeseries();
    const [, orderRows, orderColumns] = spy.mock.calls[0] as unknown as [string, unknown[], any[]];
    const orderCsv = toCsv(orderRows, orderColumns);
    expect(orderCsv.split('\r\n')[0]).toBe('Period,Orders,Confirmed,Gross sales');
    expect(orderCsv).toContain('01 Jan,2,1,₹100.00');

    spy.mockClear();
    comp.exportTopProducts();
    const [, productRows, productColumns] = spy.mock.calls[0] as unknown as [string, unknown[], any[]];
    const productCsv = toCsv(productRows, productColumns);
    expect(productCsv.split('\r\n')[0]).toBe('Product,SKU,Units sold,Revenue');
    expect(productCsv).toContain('Widget,W-1,3,₹300.00');
  });

  it('builds PDF metrics that mirror the on-screen KPI cards', async () => {
    const fixture = await setup();
    const comp = fixture.componentInstance;

    expect((comp as any).pdfMetrics('orders')).toEqual([
      { label: 'Total orders', value: '10' },
      { label: 'Confirmed orders', value: '7' },
      { label: 'Pending payment orders', value: '2' },
      { label: 'Cancelled orders', value: '1' },
    ]);

    const catalogue = (comp as any).pdfMetrics('catalogue');
    expect(catalogue).toHaveLength(4);
    expect(catalogue[0]).toEqual({ label: 'Total products', value: '30' });

    const products = (comp as any).pdfMetrics('products');
    expect(products.map((metric: { label: string }) => metric.label)).toEqual([
      'Products listed',
      'Range',
    ]);
  });

  it('builds PDF tables with the same headings shown in the report', async () => {
    const fixture = await setup();
    const comp = fixture.componentInstance;

    expect((comp as any).pdfTables('orders').map((table: { title: string }) => table.title)).toEqual([
      'Order summary',
      'Orders over time',
    ]);
    expect(
      (comp as any).pdfTables('catalogue').map((table: { title: string }) => table.title),
    ).toEqual(['Catalogue & inventory summary']);
  });

  it('collects chart titles from on-screen headings and legends', async () => {
    const fixture = await setup();
    const comp = fixture.componentInstance;
    comp.openReport('orders');
    fixture.detectChanges();

    const charts = (comp as any).collectCharts();
    expect(charts.map((chart: { title: string }) => chart.title)).toEqual([
      'Gross sales trend',
      'Order status',
      'Orders over time',
    ]);
    expect(charts[1].legend.map((item: { label: string }) => item.label)).toEqual([
      'Confirmed',
      'Pending payment',
      'Cancelled',
    ]);
  });
});
