'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');
const fs = require('fs');

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Grid V2 Mobile M09B';
  wb.created = new Date();

  const ws = wb.addWorksheet('M09B Retail Lead Create');

  ws.columns = [
    { header: 'Test ID',         key: 'id',       width: 14 },
    { header: 'Platform',        key: 'platform',  width: 14 },
    { header: 'Scenario',        key: 'scenario',  width: 52 },
    { header: 'Preconditions',   key: 'pre',       width: 36 },
    { header: 'Steps',           key: 'steps',     width: 52 },
    { header: 'Expected Result', key: 'expected',  width: 44 },
    { header: 'Actual Result',   key: 'actual',    width: 32 },
    { header: 'Status',          key: 'status',    width: 12 },
    { header: 'Remarks',         key: 'remarks',   width: 30 },
  ];

  ws.getRow(1).eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B5E3F' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { wrapText: true, vertical: 'middle' };
  });
  ws.getRow(1).height = 32;

  const PASS = 'PASS';
  const NR   = 'Not Run';
  const AUTO = 'Automated';
  const AND  = 'Android';
  const IOS  = 'iOS';
  const BOTH = 'Android/iOS';

  function row(id, platform, scenario, pre, steps, expected, status, remarks = '') {
    return { id, platform, scenario, pre, steps, expected, actual: status === PASS ? 'As expected' : '', status, remarks };
  }

  const rows = [
    // ── validateCompanyName ─────────────────────────────────────────────────
    row('T01', AUTO, 'validateCompanyName — valid returns null', 'utils imported', 'Call validateCompanyName("Hotel Sunrise")', 'Returns null', PASS),
    row('T02', AUTO, 'validateCompanyName — empty returns error', 'utils imported', 'Call validateCompanyName("")', 'Returns non-null error', PASS),
    row('T03', AUTO, 'validateCompanyName — whitespace returns error', 'utils imported', 'Call validateCompanyName("   ")', 'Returns error', PASS),
    row('T04', AUTO, 'validateCompanyName — required message on empty', 'utils imported', 'Check error contains "required"', 'Error mentions "required"', PASS),
    row('T05', AUTO, 'validateCompanyName — >200 chars returns error', 'utils imported', 'Pass 201-char string', 'Returns error', PASS),
    row('T06', AUTO, 'validateCompanyName — exactly 200 chars passes', 'utils imported', 'Pass 200-char string', 'Returns null', PASS),
    row('T07', AUTO, 'validateCompanyName — single char valid', 'utils imported', 'Pass "A"', 'Returns null', PASS),
    row('T08', AUTO, 'validateCompanyName — >200 error mentions 200', 'utils imported', 'Check error contains "200"', 'Error mentions "200"', PASS),

    // ── validatePositiveNumber for cylinder fields ───────────────────────────
    row('T09', AUTO, 'validatePositiveNumber — empty optional', 'utils imported', 'Pass ""', 'Returns null', PASS),
    row('T10', AUTO, 'validatePositiveNumber — 0 valid', 'utils imported', 'Pass "0"', 'Returns null', PASS),
    row('T11', AUTO, 'validatePositiveNumber — 1250.50 valid', 'utils imported', 'Pass "1250.50"', 'Returns null', PASS),
    row('T12', AUTO, 'validatePositiveNumber — negative returns error', 'utils imported', 'Pass "-50"', 'Returns error', PASS),
    row('T13', AUTO, 'validatePositiveNumber — non-numeric returns error', 'utils imported', 'Pass "abc"', 'Returns error', PASS),

    // ── validateContactEmail ─────────────────────────────────────────────────
    row('T14', AUTO, 'validateContactEmail — empty optional', 'utils imported', 'Pass ""', 'Returns null', PASS),
    row('T15', AUTO, 'validateContactEmail — valid email', 'utils imported', 'Pass "owner@hotel.com"', 'Returns null', PASS),
    row('T16', AUTO, 'validateContactEmail — missing @ returns error', 'utils imported', 'Pass "notanemail"', 'Returns error', PASS),
    row('T17', AUTO, 'validateContactEmail — missing TLD returns error', 'utils imported', 'Pass "user@domain"', 'Returns error', PASS),
    row('T18', AUTO, 'validateContactEmail — error message content', 'utils imported', 'Check error message', 'Mentions "invalid" or "email"', PASS),

    // ── Cylinder line filtering ───────────────────────────────────────────────
    row('T19', AUTO, 'Line with qty > 0 included in payload', 'cylinder logic', 'qty="50"', 'line included, quantityPerMonth=50', PASS),
    row('T20', AUTO, 'Line with qty=0 excluded', 'cylinder logic', 'qty="0"', 'result empty', PASS),
    row('T21', AUTO, 'Line with empty qty excluded', 'cylinder logic', 'qty=""', 'result empty', PASS),
    row('T22', AUTO, 'Line with invalid qty excluded', 'cylinder logic', 'qty="abc"', 'result empty', PASS),
    row('T23', AUTO, 'Line with no cylinderType excluded', 'cylinder logic', 'cylinderType=""', 'result empty', PASS),
    row('T24', AUTO, 'Brand omitted from payload when empty', 'cylinder logic', 'brand=""', 'brand undefined', PASS),
    row('T25', AUTO, 'Brand included when set', 'cylinder logic', 'brand="HP"', 'brand="HP"', PASS),
    row('T26', AUTO, 'Optional price fields omitted when empty', 'cylinder logic', 'all price fields=""', 'all undefined in payload', PASS),
    row('T27', AUTO, 'All price fields included when provided', 'cylinder logic', 'Set all 4 price fields', 'All parsed as numbers', PASS),
    row('T28', AUTO, 'Multiple lines — only valid ones pass filter', 'cylinder logic', '3 lines: qty 50, 0, 10', '2 lines returned', PASS),

    // ── CreateRetailLeadPayload type contracts ───────────────────────────────
    row('T29', AUTO, 'Minimal payload requires only companyName', 'types imported', 'Create {companyName:"Hotel Sunrise"}', 'city/cylinders/contacts undefined', PASS),
    row('T30', AUTO, 'Empty optional fields excluded from payload', 'types imported', 'Build spread with empty city/state', 'Only companyName in keys', PASS),
    row('T31', AUTO, 'businessType field accepted', 'types imported', 'Set businessType="Restaurant"', 'matches', PASS),
    row('T32', AUTO, 'vendorName field accepted', 'types imported', 'Set vendorName="HP Gas"', 'matches', PASS),
    row('T33', AUTO, 'ownerId field accepted', 'types imported', 'Set ownerId="user-1"', 'matches', PASS),
    row('T34', AUTO, 'cylinders array field accepted', 'types imported', 'Set cylinders=[{19kg, qty:50}]', 'length 1, cylinderType/qty match', PASS),
    row('T35', AUTO, 'contacts array field accepted', 'types imported', 'Set contacts=[{name, isPrimary}]', 'length 1, name matches', PASS),
    row('T36', AUTO, 'CreateRetailCylinderLineForm has 7 fields', 'types imported', 'Count Object.keys', '=== 7', PASS),
    row('T37', AUTO, 'emptyCylLine defaults cylinderType to "19 kg"', 'types imported', 'Create empty line', 'cylinderType === "19 kg"', PASS),
    row('T38', AUTO, 'CreateRetailCylinderLinePayload brand is optional', 'types imported', 'Create {cylinderType, qty} only', 'brand undefined', PASS),
    row('T39', AUTO, 'Contact isPrimary set to true', 'types imported', 'Create contact with isPrimary', 'isPrimary === true', PASS),
    row('T40', AUTO, 'remarks trimmed before inclusion', 'types imported', 'Trim "  Some notes  "', 'remarks === "Some notes"', PASS),

    // ── API shapes + permissions ─────────────────────────────────────────────
    row('T41', AUTO, 'Create endpoint is POST /leads/retail', 'contracts', 'Assert path', 'Matches', PASS),
    row('T42', AUTO, 'Users endpoint is Admin-only', 'contracts', 'Assert /admin/users contains /admin/', 'Contains /admin/', PASS),
    row('T43', AUTO, 'POST /leads/retail available to all roles', 'contracts', 'Check ADMIN/MANAGER/MEMBER', 'All in allowed set', PASS),
    row('T44', AUTO, 'Non-Admin owner pre-filled, no picker', 'logic', 'isAdmin=false, userOptions=[]', 'showOwnerPicker = false', PASS),
    row('T45', AUTO, 'Admin sees owner picker when users loaded', 'logic', 'isAdmin=true, userOptions=[1]', 'showOwnerPicker = true', PASS),
    row('T46', AUTO, 'Owner pre-filled with current user id', 'logic', 'ownerId = user.id', 'matches', PASS),
    row('T47', AUTO, 'POST response carries id field', 'contracts', 'Mock {id:"retail-lead-001"}', 'typeof id === string', PASS),
    row('T48', AUTO, 'Navigation goes to retail detail screen', 'contracts', 'Assert path contains [id]', 'Contains [id]', PASS),
    row('T49', AUTO, 'Duplicate submit prevented by submittingRef', 'logic', 'Call twice', 'callCount === 1', PASS),
    row('T50', AUTO, 'Form data preserved after API failure', 'logic', 'Simulate error reset', 'companyName unchanged', PASS),

    // ── Static option lists ──────────────────────────────────────────────────
    row('T51', AUTO, 'CYLINDER_TYPES has 6 entries', 'utils', 'Check length', '=== 6', PASS),
    row('T52', AUTO, '"19 kg" in CYLINDER_TYPES (default)', 'utils', 'Find "19 kg"', 'Defined', PASS),
    row('T53', AUTO, '"47.5 kg" in CYLINDER_TYPES', 'utils', 'Find "47.5 kg"', 'Defined', PASS),
    row('T54', AUTO, 'BRANDS has 8 entries', 'utils', 'Check length', '=== 8', PASS),
    row('T55', AUTO, '"HP" in BRANDS', 'utils', 'Find "HP"', 'Defined', PASS),
    row('T56', AUTO, '"Indane" in BRANDS', 'utils', 'Find "Indane"', 'Defined', PASS),
    row('T57', AUTO, 'BUSINESS_TYPES has 11 entries', 'utils', 'Check length', '=== 11', PASS),
    row('T58', AUTO, '"Restaurant" in BUSINESS_TYPES', 'utils', 'Find "Restaurant"', 'Defined', PASS),
    row('T59', AUTO, '"Hotel" in BUSINESS_TYPES', 'utils', 'Find "Hotel"', 'Defined', PASS),
    row('T60', AUTO, 'SOURCE_OPTIONS includes "Referral"', 'utils', 'Find "Referral"', 'Defined', PASS),

    // ── Retail utils smoke tests ─────────────────────────────────────────────
    row('T61', AUTO, 'formatCylinders null returns "—"', 'utils', 'Call formatCylinders(null)', '"—"', PASS),
    row('T62', AUTO, 'formatCylinders 50 returns "50 cyl/mo"', 'utils', 'Call formatCylinders(50)', '"50 cyl/mo"', PASS),
    row('T63', AUTO, 'formatDealValueYear null returns "—"', 'utils', 'Call formatDealValueYear(null)', '"—"', PASS),
    row('T64', AUTO, 'formatDealValueYear large value uses L/yr format', 'utils', 'Call with "200000"', 'Contains "L/yr"', PASS),
    row('T65', AUTO, 'retailStageLabel WON returns "Supplying"', 'utils', 'Call retailStageLabel("WON")', '"Supplying"', PASS),
    row('T66', AUTO, 'retailStageLabel NEW returns "New"', 'utils', 'Call retailStageLabel("NEW")', '"New"', PASS),
    row('T67', AUTO, 'retailStageLabel LOST returns "Lost"', 'utils', 'Call retailStageLabel("LOST")', '"Lost"', PASS),
    row('T68', AUTO, 'canEditMasters true for ADMIN only', 'roles', 'Check ADMIN/MANAGER/MEMBER', 'Only ADMIN → true', PASS),

    // ── safeNum NaN guard (D02) ──────────────────────────────────────────────
    row('T69', AUTO, 'safeNum — empty string returns undefined', 'utils', 'safeNum("")', 'undefined', PASS),
    row('T70', AUTO, 'safeNum — whitespace-only returns undefined', 'utils', 'safeNum("   ")', 'undefined', PASS),
    row('T71', AUTO, 'safeNum — non-numeric returns undefined', 'utils', 'safeNum("abc")', 'undefined', PASS),
    row('T72', AUTO, 'safeNum — negative returns undefined', 'utils', 'safeNum("-50")', 'undefined', PASS),
    row('T73', AUTO, 'safeNum — zero returns 0', 'utils', 'safeNum("0")', '0', PASS),
    row('T74', AUTO, 'safeNum — valid price returns parsed number', 'utils', 'safeNum("1250.50")', '1250.5', PASS),
    row('T75', AUTO, 'safeNum — integer string returns number', 'utils', 'safeNum("980")', '980', PASS),
    row('T76', AUTO, 'safeNum — partial-numeric preserves parseFloat result', 'utils', 'safeNum("1.5abc")', '1.5 (parseFloat behaviour)', PASS),
    row('T77', AUTO, 'safeNum prevents NaN/negative in cylinder price build', 'utils', 'Build with "abc"/"-10"/"1050"/""', 'NaN/negative excluded, valid included', PASS),

    // ── Multi-contact payload building (D01) ─────────────────────────────────
    row('T78', AUTO, 'Contact with name included in payload', 'multi-contact', 'name="Ramesh"', 'length=1, name matches', PASS),
    row('T79', AUTO, 'Contact with empty name excluded', 'multi-contact', 'name=""', 'length=0', PASS),
    row('T80', AUTO, 'Contact with whitespace-only name excluded', 'multi-contact', 'name="   "', 'length=0', PASS),
    row('T81', AUTO, 'Two named contacts — both included', 'multi-contact', 'Two contacts with names', 'length=2', PASS),
    row('T82', AUTO, 'Mixed: named included, unnamed excluded', 'multi-contact', 'One named, one empty', 'length=1', PASS),
    row('T83', AUTO, 'isPrimary flag passed through per contact', 'multi-contact', 'First isPrimary=true, second false', 'Flags match', PASS),
    row('T84', AUTO, 'Optional contact fields omitted when empty', 'multi-contact', 'Only name provided', 'designation/phone/email undefined', PASS),
    row('T85', AUTO, 'Optional contact fields included when provided', 'multi-contact', 'All fields provided', 'All fields in result', PASS),

    // ── Manual: FAB and navigation ───────────────────────────────────────────
    row('M01', AND,  'FAB visible on Retail Leads list screen', 'Logged in, any role', 'Open Retail Leads', 'Green + FAB visible bottom-right', NR),
    row('M02', IOS,  'FAB visible on Retail Leads list screen', 'Logged in, any role', 'Open Retail Leads', 'Green + FAB visible bottom-right', NR),
    row('M03', AND,  'Tapping FAB opens New Retail Lead screen', 'Retail Leads open', 'Tap FAB', 'New Retail Lead screen opens', NR),
    row('M04', IOS,  'Tapping FAB opens New Retail Lead screen', 'Retail Leads open', 'Tap FAB', 'New Retail Lead screen opens', NR),
    row('M05', AND,  'Back navigation from create returns to list', 'On create screen', 'Tap back', 'Returns to Retail Leads list', NR),
    row('M06', IOS,  'Back navigation (swipe) from create returns to list', 'On create screen', 'Edge swipe back', 'Returns to Retail Leads list', NR),

    // ── Manual: Customer section ─────────────────────────────────────────────
    row('M07', BOTH, 'Customer section visible with Company Name field', 'On create screen', 'Open screen', 'Company Name, Business Type, City, etc. visible', NR),
    row('M08', BOTH, 'Company Name field marked as required (*)', 'On create screen', 'Inspect label', 'Shows red *', NR),
    row('M09', BOTH, 'Business Type picker shows 11 options', 'On create screen', 'Tap Business Type', 'Hotel, Restaurant, Dhaba, etc.', NR),
    row('M10', BOTH, 'State picker shows India states', 'On create screen', 'Tap State', 'State list modal opens', NR),
    row('M11', BOTH, 'Source picker opens modal', 'On create screen', 'Tap Source', 'Source options listed', NR),
    row('M12', BOTH, 'Owner field pre-filled with current user', 'Logged in as any role', 'Open screen', 'Shows current user display name', NR),
    row('M13', AND,  'Admin sees owner picker with user list', 'Logged in as ADMIN, users loaded', 'Tap Assigned To', 'User list in picker', NR),
    row('M14', IOS,  'Admin sees owner picker with user list', 'Logged in as ADMIN', 'Tap Assigned To', 'User list in picker', NR),
    row('M15', BOTH, 'Non-Admin sees read-only owner field', 'Logged in as MEMBER', 'Inspect Assigned To', 'Read-only display (no tap)', NR),

    // ── Manual: Cylinder Lines section ───────────────────────────────────────
    row('M16', BOTH, 'Cylinder Lines section visible with 1 default line', 'On create screen', 'Scroll to Cylinder Lines', '1 cylinder card with 19 kg default', NR),
    row('M17', BOTH, 'Cylinder type picker shows 6 options', 'On create screen', 'Tap cylinder type picker', '17 kg, 19 kg, 21 kg, 33 kg, 35 kg, 47.5 kg', NR),
    row('M18', BOTH, 'Brand picker shows 8 options + None', 'On create screen', 'Tap brand picker', 'HP, Indane, Bharat, etc.', NR),
    row('M19', BOTH, 'Qty/month accepts numeric input', 'On create screen', 'Enter 50 in Qty/month', 'Value accepted', NR),
    row('M20', BOTH, '"+ Add cylinder type" button adds a new line', 'On create screen', 'Tap Add cylinder type', '2nd cylinder card appears', NR),
    row('M21', BOTH, 'Remove button removes cylinder line', 'On create screen, 2 lines', 'Tap ✕ on first line', '1 line remains', NR),
    row('M22', BOTH, 'Remove button not shown when only 1 line', 'On create screen, 1 line', 'Inspect first line', 'No ✕ button', NR),
    row('M23', BOTH, 'Line with qty 0 excluded from payload', 'On create screen', 'Set qty=0, submit', 'No cylinder in payload', NR),
    row('M24', BOTH, 'Their price and Our price fields accept decimals', 'On create screen', 'Enter 1050.50', 'Value accepted', NR),
    row('M25', BOTH, 'Our price blank uses Admin price list (hint text)', 'On create screen', 'Inspect Our price field', 'Placeholder says "admin list"', NR),

    // ── Manual: Contacts section ─────────────────────────────────────────────
    row('M26', BOTH, 'Contacts section visible with one empty contact', 'On create screen', 'Scroll to Contacts section', 'Name, Designation, Phone, Email fields visible', NR),
    row('M27', BOTH, 'Phone field uses phone keyboard', 'On create screen', 'Tap Phone field', 'Numeric/phone keyboard shown', NR),
    row('M28', BOTH, 'Invalid email shows inline error per contact', 'On create screen', 'Enter "notanemail" in Email, tap Save', 'Error shown below that contact\'s email field', NR),
    row('M29a', BOTH, '"+ Add contact" button adds a second contact card', 'On create screen', 'Tap Add contact', 'Second contact form appears with Contact 2 header', NR),
    row('M29b', BOTH, 'Remove button on second contact removes it', 'On create screen, 2 contacts', 'Tap ✕ on Contact 2', 'Second card removed', NR),
    row('M29c', BOTH, 'Primary contact checkbox visible and toggleable', 'On create screen', 'Tap "Primary contact" checkbox', 'Check-square/square toggles', NR),

    // ── Manual: Submit ───────────────────────────────────────────────────────
    row('M30', BOTH, 'Submit without Company Name shows error', 'Empty form', 'Tap Save/Create Lead', 'Error: "Company name is required"', NR),
    row('M31', AND,  'Valid form creates lead and navigates to detail', 'Backend running', 'Fill Company Name, tap Create Lead', 'Navigates to new retail lead detail screen', NR),
    row('M32', IOS,  'Valid form creates lead and navigates to detail', 'Backend running', 'Fill Company Name, tap Create Lead', 'Navigates to new retail lead detail screen', NR),
    row('M33', BOTH, 'Save button in header also submits', 'Company Name filled', 'Tap Save in header', 'Same as Create Lead button', NR),
    row('M34', BOTH, 'API error shown, form preserved', 'Backend returns 4xx/5xx', 'Fill form, tap Create Lead', 'Error shown, company name still visible', NR),
    row('M35', BOTH, 'Second tap during submit has no effect', 'Submitting in progress', 'Tap Create Lead twice rapidly', 'Only one API call made', NR),
    row('M36', BOTH, 'Created lead appears in Retail Leads list', 'After creation, back to list', 'Navigate back', 'New lead visible in list', NR),

    // ── Manual: Layout + keyboard ────────────────────────────────────────────
    row('M37', AND,  'Keyboard avoidance — fields not obscured (Android)', 'On create screen', 'Focus text input', 'Form scrolls so field visible', NR),
    row('M38', IOS,  'Keyboard avoidance via padding (iOS)', 'On create screen', 'Focus text input', 'Form shifts up, field visible', NR),
    row('M39', BOTH, 'All sections reachable by scrolling', 'On create screen', 'Scroll to bottom', 'Create Lead button visible', NR),
  ];

  let pass = 0, notRun = 0;

  rows.forEach((r, i) => {
    const wsRow = ws.addRow(r);
    wsRow.height = 20;

    const bg = r.status === PASS ? 'FFD1FAE5' : 'FFF3F4F6';
    wsRow.eachCell(cell => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { wrapText: true, vertical: 'middle' };
      cell.font = { size: 10 };
    });
    const statusCell = wsRow.getCell('status');
    if (r.status === PASS) {
      statusCell.font = { bold: true, color: { argb: 'FF059669' }, size: 10 };
      pass++;
    } else {
      statusCell.font = { bold: true, color: { argb: 'FF6B7280' }, size: 10 };
      notRun++;
    }
  });

  // Summary row
  const sumRow = ws.addRow({
    id: 'TOTAL', platform: '', scenario: `${pass} automated PASS · ${notRun} manual Not Run`,
    pre: '', steps: '', expected: '', actual: '', status: '', remarks: '',
  });
  sumRow.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B5E3F' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  });

  const outDir = path.join(__dirname, '..', 'docs', 'testing', 'mobile');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'M09B_Retail_Lead_Create_Testing.xlsx');
  await wb.xlsx.writeFile(outPath);
  console.log(`Generated: ${outPath}`);
  console.log(`Total: ${rows.length} rows (${pass} automated PASS, ${notRun} manual Not Run)`);
}

generate().catch(err => { console.error(err); process.exit(1); });
