import { jsPDF } from 'jspdf';

export interface PdfMetric {
  label: string;
  value: string;
}

export interface PdfLegendItem {
  label: string;
  color: string;
  value?: string;
}

export interface PdfChart {
  title: string;
  description?: string;
  element: HTMLElement;
  legend?: PdfLegendItem[];
}

export interface PdfTable {
  title: string;
  columns: string[];
  rows: string[][];
  /** Relative column widths. Defaults to equal widths. */
  widths?: number[];
}

export interface PdfReportOptions {
  title: string;
  subtitle: string;
  generatedAt: string;
  filename?: string;
  metrics?: PdfMetric[];
  tables?: PdfTable[];
  charts?: PdfChart[];
}

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 14;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const FOOTER_HEIGHT = 10;
const BOTTOM_LIMIT = PAGE_HEIGHT - MARGIN - FOOTER_HEIGHT;

const SVG_STYLE_PROPERTIES = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-opacity',
  'stroke-width',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-anchor',
  'dominant-baseline',
  'letter-spacing',
  'paint-order',
];

const safeText = (value: unknown): string =>
  String(value ?? '')
    .replace(/₹/g, 'Rs ')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, '...');

const newPage = (doc: jsPDF): number => {
  doc.addPage();
  return MARGIN;
};

const ensureSpace = (doc: jsPDF, y: number, needed: number): number => {
  if (y + needed > BOTTOM_LIMIT) {
    return newPage(doc);
  }
  return y;
};

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'report';

const colorToRgb = (value: string): [number, number, number] => {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const int = parseInt(hex[1], 16);
    return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
  }

  const rgb = value.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }

  return [148, 163, 184];
};

const copyChartStyles = (source: SVGSVGElement, clone: SVGSVGElement): void => {
  const sourceNodes = [source, ...Array.from(source.querySelectorAll('*'))];
  const cloneNodes = [clone, ...Array.from(clone.querySelectorAll('*'))];

  sourceNodes.forEach((node, index) => {
    const target = cloneNodes[index];
    if (!(target instanceof Element) || typeof getComputedStyle !== 'function') {
      return;
    }

    const computed = getComputedStyle(node);
    for (const property of SVG_STYLE_PROPERTIES) {
      const value = computed.getPropertyValue(property);
      if (value) {
        target.setAttribute(
          'style',
          `${target.getAttribute('style') ?? ''}${property}:${value};`,
        );
      }
    }
  });
};

interface ChartImage {
  dataUrl: string;
  width: number;
  height: number;
}

const elementToImage = async (element: HTMLElement): Promise<ChartImage | null> => {
  const svg = element.querySelector('svg');
  if (!(svg instanceof SVGSVGElement)) return null;

  const clone = svg.cloneNode(true) as SVGSVGElement;
  const bbox = svg.getBoundingClientRect();
  const viewBox = svg.viewBox?.baseVal;
  const viewX = viewBox && viewBox.width > 0 ? viewBox.x : 0;
  const viewY = viewBox && viewBox.height > 0 ? viewBox.y : 0;
  const viewWidth = viewBox && viewBox.width > 0 ? viewBox.width : Math.max(320, bbox.width || 680);
  const viewHeight =
    viewBox && viewBox.height > 0 ? viewBox.height : Math.max(180, bbox.height || 260);

  if (!clone.getAttribute('xmlns')) {
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }
  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `${viewX} ${viewY} ${viewWidth} ${viewHeight}`);
  }

  // Serialising an SVG drops the document stylesheet, which turns chart text
  // black and hides grid lines. Copy the resolved styles onto the clone so the
  // exported chart matches the on-screen chart.
  copyChartStyles(svg, clone);

  // Always paint an explicit white chart background. Without it transparent
  // SVG pixels can be rendered as solid black by PDF viewers.
  const background = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  background.setAttribute('x', String(viewX));
  background.setAttribute('y', String(viewY));
  background.setAttribute('width', String(viewWidth));
  background.setAttribute('height', String(viewHeight));
  background.setAttribute('fill', '#ffffff');
  clone.insertBefore(background, clone.firstChild);

  const rasterWidth = Math.max(320, Math.round(viewWidth * 2));
  const rasterHeight = Math.max(180, Math.round((rasterWidth * viewHeight) / viewWidth));
  clone.setAttribute('width', String(rasterWidth));
  clone.setAttribute('height', String(rasterHeight));
  clone.setAttribute('preserveAspectRatio', 'xMidYMid meet');

  const xml = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('svg-load-failed'));
      img.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = rasterWidth;
    canvas.height = rasterHeight;
    const context = canvas.getContext('2d');
    if (!context) return null;

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: viewWidth,
      height: viewHeight,
    };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
};

const drawMetrics = (doc: jsPDF, startY: number, metrics: PdfMetric[]): number => {
  let y = ensureSpace(doc, startY, 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(20);
  doc.text('Summary', MARGIN, y);
  y += 6;

  const columnWidth = CONTENT_WIDTH / 2;
  const labelWidth = columnWidth - 44;
  const valueWidth = 38;
  const lineHeight = 4;

  for (let index = 0; index < metrics.length; index += 2) {
    const rowMetrics = metrics.slice(index, index + 2);
    const labelLines = rowMetrics.map(
      (metric) => doc.splitTextToSize(safeText(metric.label), labelWidth) as string[],
    );
    const valueLines = rowMetrics.map(
      (metric) => doc.splitTextToSize(safeText(metric.value), valueWidth) as string[],
    );
    const lineCount = Math.max(
      1,
      ...rowMetrics.map((_, rowIndex) =>
        Math.max(labelLines[rowIndex].length, valueLines[rowIndex].length),
      ),
    );
    const rowHeight = lineCount * lineHeight + 2;
    y = ensureSpace(doc, y, rowHeight);

    rowMetrics.forEach((_, rowIndex) => {
      const x = MARGIN + rowIndex * columnWidth;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100);
      doc.text(labelLines[rowIndex], x, y);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(20);
      doc.text(valueLines[rowIndex], x + columnWidth - 4, y, { align: 'right' });
    });

    y += rowHeight;
  }

  return y + 3;
};

const drawLegend = (
  doc: jsPDF,
  startY: number,
  legend: PdfLegendItem[],
): number => {
  let y = startY;
  const lineHeight = 4.6;
  const valueWidth = 70;
  const labelWidth = CONTENT_WIDTH - valueWidth - 10;

  for (const item of legend) {
    y = ensureSpace(doc, y, lineHeight);
    const [red, green, blue] = colorToRgb(item.color);
    doc.setFillColor(red, green, blue);
    doc.roundedRect(MARGIN, y - 2.6, 3, 3, 0.6, 0.6, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(70);
    const labelLines = doc.splitTextToSize(safeText(item.label), labelWidth) as string[];
    doc.text(labelLines[0] ?? '', MARGIN + 6, y);

    if (item.value) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30);
      const valueLines = doc.splitTextToSize(safeText(item.value), valueWidth) as string[];
      doc.text(valueLines[0] ?? '', PAGE_WIDTH - MARGIN, y, { align: 'right' });
    }

    y += lineHeight;
  }

  return y + 1;
};

const drawChart = async (doc: jsPDF, startY: number, chart: PdfChart): Promise<number> => {
  const titleLines = doc.splitTextToSize(safeText(chart.title), CONTENT_WIDTH) as string[];
  const descriptionLines = chart.description
    ? (doc.splitTextToSize(safeText(chart.description), CONTENT_WIDTH) as string[])
    : [];
  const image = await elementToImage(chart.element);

  let imageWidth = CONTENT_WIDTH;
  let imageHeight = 70;
  if (image) {
    imageHeight = (image.height * imageWidth) / image.width;
    if (imageHeight > 95) {
      imageHeight = 95;
      imageWidth = (image.width * imageHeight) / image.height;
    }
  }

  const titleHeight = titleLines.length * 5 + descriptionLines.length * 4;
  const legendHeight = (chart.legend?.length ?? 0) * 4.6;
  const fullHeight = titleHeight + imageHeight + legendHeight + 6;
  let y =
    fullHeight <= BOTTOM_LIMIT - MARGIN
      ? ensureSpace(doc, startY, fullHeight)
      : ensureSpace(doc, startY, titleHeight + imageHeight + 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(20);
  doc.text(titleLines, MARGIN, y);
  y += titleLines.length * 5;

  if (descriptionLines.length) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100);
    doc.text(descriptionLines, MARGIN, y);
    y += descriptionLines.length * 4;
  }

  y += 1;

  if (image) {
    const x = MARGIN + (CONTENT_WIDTH - imageWidth) / 2;
    doc.addImage(image.dataUrl, 'PNG', x, y, imageWidth, imageHeight, undefined, 'FAST');
  } else {
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 16, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(120);
    doc.text('Chart could not be rendered in PDF.', MARGIN + 3, y + 9);
  }

  y += imageHeight + 3;

  if (chart.legend?.length) {
    y = drawLegend(doc, y, chart.legend);
  }

  return y + 4;
};

const drawTable = (doc: jsPDF, startY: number, table: PdfTable): number => {
  const fontSize = 8.5;
  const lineHeight = 3.9;
  const paddingX = 1.6;
  const paddingY = 1.4;
  const weights =
    table.widths?.length === table.columns.length
      ? table.widths
      : table.columns.map(() => 1);
  const weightTotal = weights.reduce((total, value) => total + value, 0) || 1;
  const columnWidths = weights.map((weight) => (CONTENT_WIDTH * weight) / weightTotal);

  const rowLines = (cells: string[]): string[][] =>
    columnWidths.map(
      (width, index) =>
        doc.splitTextToSize(
          safeText(cells[index] ?? ''),
          Math.max(4, width - paddingX * 2),
        ) as string[],
    );

  const rowHeight = (lines: string[][]): number =>
    Math.max(1, ...lines.map((line) => line.length)) * lineHeight + paddingY * 2;

  const drawRow = (
    lines: string[][],
    y: number,
    header = false,
    striped = false,
  ): number => {
    const height = rowHeight(lines);

    if (header) {
      doc.setFillColor(237, 242, 249);
      doc.rect(MARGIN, y, CONTENT_WIDTH, height, 'F');
    } else if (striped) {
      doc.setFillColor(248, 250, 252);
      doc.rect(MARGIN, y, CONTENT_WIDTH, height, 'F');
    }

    doc.setFont('helvetica', header ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(header ? 50 : 30);

    lines.forEach((cellLines, columnIndex) => {
      const x = MARGIN + columnWidths.slice(0, columnIndex).reduce((a, b) => a + b, 0);
      cellLines.forEach((line, lineIndex) => {
        doc.text(
          line,
          x + paddingX,
          y + paddingY + lineHeight * (lineIndex + 0.8),
        );
      });
    });

    doc.setDrawColor(226, 232, 240);
    doc.line(MARGIN, y + height, PAGE_WIDTH - MARGIN, y + height);

    return y + height;
  };

  const headerLines = rowLines(table.columns);
  const firstRowHeight = table.rows.length ? rowHeight(rowLines(table.rows[0])) : 0;
  let y = ensureSpace(doc, startY, 7 + rowHeight(headerLines) + firstRowHeight + 2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(20);
  doc.text(safeText(table.title), MARGIN, y);
  y += 5;

  y = drawRow(headerLines, y, true);

  table.rows.forEach((row, rowIndex) => {
    const lines = rowLines(row);
    const height = rowHeight(lines);
    if (y + height > BOTTOM_LIMIT) {
      y = newPage(doc);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(60);
      doc.text(`${safeText(table.title)} (continued)`, MARGIN, y);
      y += 5;
      y = drawRow(headerLines, y, true);
    }
    y = drawRow(lines, y, false, rowIndex % 2 === 1);
  });

  return y + 5;
};

const addFooters = (doc: jsPDF, title: string): void => {
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(140);
    doc.text(safeText(title), MARGIN, PAGE_HEIGHT - 8);
    doc.text(`Page ${page} of ${pageCount}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 8, {
      align: 'right',
    });
  }
};

export async function downloadReportPdf(options: PdfReportOptions): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = MARGIN;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(20);
  doc.text(safeText(options.title), MARGIN, y);
  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(90);
  const subtitleLines = doc.splitTextToSize(safeText(options.subtitle), CONTENT_WIDTH) as string[];
  doc.text(subtitleLines, MARGIN, y);
  y += subtitleLines.length * 4.6;
  doc.text(`Generated: ${safeText(options.generatedAt)}`, MARGIN, y);
  doc.setTextColor(20);
  y += 8;

  if (options.metrics?.length) {
    y = drawMetrics(doc, y, options.metrics);
  }

  for (const chart of options.charts ?? []) {
    y = await drawChart(doc, y, chart);
  }

  for (const table of options.tables ?? []) {
    y = drawTable(doc, y, table);
  }

  addFooters(doc, options.title);

  const filename = options.filename ?? `${slugify(options.title)}.pdf`;
  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
