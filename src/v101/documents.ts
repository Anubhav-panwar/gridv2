import { strToU8, zipSync } from 'fflate';

export type Table = { title: string; columns: string[]; rows: (string | number | null)[][] };
export const escapeMarkup = (v: string | number | null) => String(v ?? '')
  .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;')
  .replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function csvEscapeCell(v: string | number | null | undefined): string {
  const s = String(v ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function csvDocument(tables: Table[]): string {
  const sections = tables.map((t, index) => {
    const header = t.columns.map(csvEscapeCell).join(',');
    const body = t.rows.map(r => r.map(csvEscapeCell).join(','));
    if (tables.length > 1) {
      return [csvEscapeCell(t.title || `Sheet ${index + 1}`), header, ...body].join('\r\n');
    }
    return [header, ...body].join('\r\n');
  });
  return '\ufeff' + sections.join('\r\n\r\n');
}

export function printDocument(tables: Table[]) {
  const row = (cells: Table['rows'][number], tag: 'td' | 'th') =>
    '<tr>' + cells.map(c => '<' + tag + '>' + escapeMarkup(c) + '</' + tag + '>').join('') + '</tr>';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  @page{margin:24pt}body{color:#14201b;font:12px sans-serif}h2,h3{color:#0f4a3a}
  table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{padding:6px;text-align:left;
  overflow-wrap:anywhere;border-bottom:1px solid #d9e2dc}tr{break-inside:avoid}th{background:#e8f3ed}
  </style></head><body><h3>CLEAR ENERGY · GRID</h3>${tables.map(t =>
    '<h2>' + escapeMarkup(t.title) + '</h2><table><thead>' + row(t.columns,'th') +
    '</thead><tbody>' + t.rows.map(r => row(r,'td')).join('') + '</tbody></table>'
  ).join('')}</body></html>`;
}

// A separate worksheet for each data series. Inline strings keep cell values literal.
export function workbook(tables: Table[]) {
  const ns = 'http://schemas.openxmlformats.org/';
  const main = ns + 'spreadsheetml/2006/main';
  const rel = ns + 'officeDocument/2006/relationships';
  const types = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const relations = (body: string) => `<Relationships xmlns="${ns}package/2006/relationships">${body}</Relationships>`;
  const files: Record<string, Uint8Array> = {};
  const put = (name: string, data: string) => { files[name] = strToU8(data); };
  let sheets = '', links = '', content = '';
  tables.forEach((table, index) => {
    const i = index + 1;
    const name = (i + ' ' + table.title.replace(/[\\/?*:\[\]']/g, ' ')).slice(0,31);
    sheets += `<sheet name="${escapeMarkup(name)}" sheetId="${i}" r:id="r${i}"/>`;
    links += `<Relationship Id="r${i}" Type="${rel}/worksheet" Target="worksheets/sheet${i}.xml"/>`;
    content += `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="${types}worksheet+xml"/>`;
    const rows = [table.columns, ...table.rows].map(values => '<row>' + values.map(v =>
      typeof v === 'number' && Number.isFinite(v) ? `<c><v>${v}</v></c>` :
      `<c t="inlineStr"><is><t xml:space="preserve">${escapeMarkup(v)}</t></is></c>`
    ).join('') + '</row>').join('');
    put(`xl/worksheets/sheet${i}.xml`, `<worksheet xmlns="${main}"><cols><col min="1" max="${table.columns.length}" width="24" customWidth="1"/></cols><sheetData>${rows}</sheetData></worksheet>`);
  });
  put('_rels/.rels', relations(`<Relationship Id="r1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/>`));
  put('xl/_rels/workbook.xml.rels',relations(links));
  put('xl/workbook.xml', `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${sheets}</sheets></workbook>`);
  put('[Content_Types].xml', `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${types}sheet.main+xml"/>${content}</Types>`);
  return zipSync(files);
}
