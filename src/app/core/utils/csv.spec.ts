import { toCsv, downloadCsv, CsvColumn } from './csv';

interface Row {
  name: string;
  units: number;
  note?: string | null;
}

const columns: CsvColumn<Row>[] = [
  { header: 'Name', value: (row) => row.name },
  { header: 'Units', value: (row) => row.units },
  { header: 'Note', value: (row) => row.note },
];

describe('toCsv', () => {
  it('emits a header row even when there are no records', () => {
    expect(toCsv([], columns)).toBe('Name,Units,Note');
  });

  it('serialises rows with CRLF line endings', () => {
    const csv = toCsv([{ name: 'Widget', units: 3, note: 'ok' }], columns);
    expect(csv).toBe('Name,Units,Note\r\nWidget,3,ok');
  });

  it('escapes commas and quotes in values', () => {
    const csv = toCsv([{ name: 'A, "quoted" name', units: 1, note: null }], columns);
    expect(csv).toBe('Name,Units,Note\r\n"A, ""quoted"" name",1,');
  });

  it('renders null and undefined as empty fields', () => {
    const csv = toCsv([{ name: 'X', units: 0, note: undefined }], columns);
    expect(csv).toBe('Name,Units,Note\r\nX,0,');
  });

  it('preserves non-ASCII currency characters', () => {
    const csv = toCsv([{ name: '₹ 1,234.00', units: 1, note: 'café' }], columns);
    expect(csv).toBe('Name,Units,Note\r\n"₹ 1,234.00",1,café');
  });
});

describe('downloadCsv', () => {
  it('prepends a UTF-8 BOM so spreadsheet apps detect the encoding', async () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:mock');
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      downloadCsv('report.csv', toCsv([{ name: '₹ item', units: 1, note: 'ok' }], columns));

      expect(click).toHaveBeenCalled();
      const blob = createObjectURL.mock.calls[0]?.[0] as Blob;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
      expect(await blob.text()).toContain('₹ item');
    } finally {
      createObjectURL.mockRestore();
      revokeObjectURL.mockRestore();
      click.mockRestore();
    }
  });
});
