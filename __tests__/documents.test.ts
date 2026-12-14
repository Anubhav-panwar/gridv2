import { strFromU8, unzipSync } from 'fflate';
import { workbook, printDocument } from '../src/v101/documents';
const table = { title:'A & B', columns:['Item', 'Rate'], rows:[['=A1<script>', 42]] };
test('writes one sheet per series and treats input as literal text', () => {
  const files = unzipSync(workbook([table,table]));
  const sheet = strFromU8(files['xl/worksheets/sheet2.xml']);
  expect(sheet).toContain('=A1&lt;script&gt;');
  expect(sheet).toContain('<v>42</v>');
  expect(sheet).not.toContain('<f>');
});
test('escapes print content', () => {
  expect(printDocument([table])).not.toContain('<script>');
  expect(printDocument([table])).toContain('A &amp; B');
});
