import writeXlsxFile from 'write-excel-file/node';

export interface Table {
  name: string;
  columns: string[];
  rows: (string | number | boolean | Date | null | undefined)[][];
}

const DATE = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Karachi' });
const text = (value: unknown) => (value instanceof Date ? DATE.format(value) : value == null ? '' : String(value));

/** Spreadsheets run cells that start with these characters as formulas, and names come from the public. */
const harmless = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);

export function toCsv(table: Table): Buffer {
  const cell = (value: unknown) => {
    const content = typeof value === 'number' ? String(value) : harmless(text(value));
    return /[",\n\r]/.test(content) ? `"${content.replace(/"/g, '""')}"` : content;
  };
  // The mark at the start makes Excel read Urdu names correctly
  return Buffer.from('\uFEFF' + [table.columns, ...table.rows].map((row) => row.map(cell).join(',')).join('\r\n'));
}

export function toXlsx(table: Table): Promise<Buffer> {
  const rows = table.rows.map((row) =>
    row.map((value) => (typeof value === 'number' ? { value, type: Number } : { value: text(value), type: String }))
  );
  return writeXlsxFile([table.columns.map((value) => ({ value, fontWeight: 'bold' as const })), ...rows], {
    sheet: table.name.slice(0, 31),
    columns: table.columns.map(() => ({ width: 20 })),
    stickyRowsCount: 1,
  }).toBuffer();
}
