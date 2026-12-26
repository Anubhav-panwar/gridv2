import { strFromU8, unzipSync } from 'fflate';
import { csvDocument, printDocument, workbook } from '../src/v101/documents';

const table = { title: 'A & B', columns: ['Item', 'Rate'], rows: [['=A1<script>', 42], ['Pipe, "2"', 100]] };

test('writes one sheet per series and treats input as literal text', () => {
  const files = unzipSync(workbook([table, table]));
  const sheet = strFromU8(files['xl/worksheets/sheet2.xml']);
  expect(sheet).toContain('=A1&lt;script&gt;');
  expect(sheet).toContain('<v>42</v>');
  expect(sheet).not.toContain('<f>');
});

test('escapes print content', () => {
  expect(printDocument([table])).not.toContain('<script>');
  expect(printDocument([table])).toContain('A &amp; B');
});

test('writes UTF-8 BOM and RFC-4180 escaped CSV cells', () => {
  const single = csvDocument([table]);
  expect(single.startsWith('\ufeff')).toBe(true);
  expect(single).toContain('Item,Rate');
  expect(single).toContain('=A1<script>,42');
  expect(single).toContain('"Pipe, ""2""",100');

  const multi = csvDocument([table, { title: 'Summary', columns: ['Metric', 'Val'], rows: [['Leads', 53]] }]);
  expect(multi).toContain('A & B\r\nItem,Rate');
  expect(multi).toContain('Summary\r\nMetric,Val\r\nLeads,53');
});
