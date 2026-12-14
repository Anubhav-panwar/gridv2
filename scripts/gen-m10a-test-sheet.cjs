'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');
const fs = require('fs');

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Grid V2 Mobile M10A';
  wb.created = new Date();

  const ws = wb.addWorksheet('M10A Industrial Lead Edit');

  ws.columns = [
    { header: 'Test ID',         key: 'id',       width: 14 },
    { header: 'Platform',        key: 'platform',  width: 14 },
    { header: 'Scenario',        key: 'scenario',  width: 54 },
    { header: 'Preconditions',   key: 'pre',       width: 36 },
    { header: 'Steps',           key: 'steps',     width: 52 },
    { header: 'Expected Result', key: 'expected',  width: 44 },
    { header: 'Actual Result',   key: 'actual',    width: 32 },
    { header: 'Status',          key: 'status',    width: 12 },
    { header: 'Remarks',         key: 'remarks',   width: 30 },
  ];

  ws.getRow(1).eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B3A5E' } };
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
    // ── validateCompanyName ──────────────────────────────────────────────────
    row('T01', AUTO, 'validateCompanyName — non-empty passes', 'utils', 'validateCompanyName("Acme Corp")', 'null', PASS),
    row('T02', AUTO, 'validateCompanyName — empty string returns error', 'utils', 'validateCompanyName("")', 'truthy string', PASS),
    row('T03', AUTO, 'validateCompanyName — whitespace-only returns error', 'utils', 'validateCompanyName("   ")', 'truthy string', PASS),
    row('T04', AUTO, 'validateCompanyName — exactly 200 chars passes', 'utils', '"A".repeat(200)', 'null', PASS),
    row('T05', AUTO, 'validateCompanyName — 201 chars returns error', 'utils', '"A".repeat(201)', 'truthy string', PASS),

    // ── validateHoursPerDay ──────────────────────────────────────────────────
    row('T06', AUTO, 'validateHoursPerDay — empty string is valid (optional)', 'utils', 'validateHoursPerDay("")', 'null', PASS),
    row('T07', AUTO, 'validateHoursPerDay — "0" is valid boundary', 'utils', 'validateHoursPerDay("0")', 'null', PASS),
    row('T08', AUTO, 'validateHoursPerDay — "24" is valid boundary', 'utils', 'validateHoursPerDay("24")', 'null', PASS),
    row('T09', AUTO, 'validateHoursPerDay — "12.5" float passes', 'utils', 'validateHoursPerDay("12.5")', 'null', PASS),
    row('T10', AUTO, 'validateHoursPerDay — "24.1" exceeds max', 'utils', 'validateHoursPerDay("24.1")', 'truthy string', PASS),
    row('T11', AUTO, 'validateHoursPerDay — "-1" below zero', 'utils', 'validateHoursPerDay("-1")', 'truthy string', PASS),
    row('T12', AUTO, 'validateHoursPerDay — "abc" non-numeric', 'utils', 'validateHoursPerDay("abc")', 'truthy string', PASS),

    // ── validateWorkingDays ──────────────────────────────────────────────────
    row('T13', AUTO, 'validateWorkingDays — empty string is valid (optional)', 'utils', 'validateWorkingDays("")', 'null', PASS),
    row('T14', AUTO, 'validateWorkingDays — "1" is valid boundary', 'utils', 'validateWorkingDays("1")', 'null', PASS),
    row('T15', AUTO, 'validateWorkingDays — "31" is valid boundary', 'utils', 'validateWorkingDays("31")', 'null', PASS),
    row('T16', AUTO, 'validateWorkingDays — "0" below min', 'utils', 'validateWorkingDays("0")', 'truthy string', PASS),
    row('T17', AUTO, 'validateWorkingDays — "32" above max', 'utils', 'validateWorkingDays("32")', 'truthy string', PASS),
    row('T18', AUTO, 'validateWorkingDays — "abc" non-numeric', 'utils', 'validateWorkingDays("abc")', 'truthy string', PASS),

    // ── validatePositiveNumber ───────────────────────────────────────────────
    row('T19', AUTO, 'validatePositiveNumber — empty string is valid', 'utils', 'validatePositiveNumber("")', 'null', PASS),
    row('T20', AUTO, 'validatePositiveNumber — "0" passes', 'utils', 'validatePositiveNumber("0")', 'null', PASS),
    row('T21', AUTO, 'validatePositiveNumber — "123.45" passes', 'utils', 'validatePositiveNumber("123.45")', 'null', PASS),
    row('T22', AUTO, 'validatePositiveNumber — negative number returns error', 'utils', 'validatePositiveNumber("-5")', 'truthy string', PASS),
    row('T23', AUTO, 'validatePositiveNumber — non-numeric returns error', 'utils', 'validatePositiveNumber("abc")', 'truthy string', PASS),
    row('T24', AUTO, 'validatePositiveNumber — whitespace-only is valid', 'utils', 'validatePositiveNumber("   ")', 'null', PASS),

    // ── validateContactEmail ─────────────────────────────────────────────────
    row('T25', AUTO, 'validateContactEmail — empty string is valid', 'utils', 'validateContactEmail("")', 'null', PASS),
    row('T26', AUTO, 'validateContactEmail — valid email passes', 'utils', 'validateContactEmail("user@example.com")', 'null', PASS),
    row('T27', AUTO, 'validateContactEmail — missing @ returns error', 'utils', 'validateContactEmail("userexample.com")', 'truthy string', PASS),
    row('T28', AUTO, 'validateContactEmail — missing domain returns error', 'utils', 'validateContactEmail("user@")', 'truthy string', PASS),
    row('T29', AUTO, 'validateContactEmail — missing TLD returns error', 'utils', 'validateContactEmail("user@example")', 'truthy string', PASS),
    row('T30', AUTO, 'validateContactEmail — subdomain email passes', 'utils', 'validateContactEmail("a@b.c.com")', 'null', PASS),

    // ── UpdateIndustrialLeadPayload type contract ────────────────────────────
    row('T31', AUTO, 'All fields optional — empty payload valid', 'types', 'const p: UpdateIndustrialLeadPayload = {}', 'compiles, defined', PASS),
    row('T32', AUTO, 'companyName field accepted', 'types', 'companyName: "Acme"', 'p.companyName === "Acme"', PASS),
    row('T33', AUTO, 'Nullable string fields accept null', 'types', 'city: null, state: null', 'null values', PASS),
    row('T34', AUTO, 'Nullable number fields accept null', 'types', 'dailyMin: null, hoursPerDay: null', 'null values', PASS),
    row('T35', AUTO, 'ownerId is string only (never null)', 'types', 'ownerId: "user-1"', 'string value', PASS),
    row('T36', AUTO, 'contacts is CreateContactPayload array', 'types', 'contacts: [{name:"Alice",isPrimary:true}]', 'length 1', PASS),
    row('T37', AUTO, 'equipmentJson is EquipmentItem array', 'types', 'equipmentJson: [{equipmentId,name,capacity}]', 'name matches', PASS),
    row('T38', AUTO, 'plantTypeId can be null to clear', 'types', 'plantTypeId: null', 'null', PASS),
    row('T39', AUTO, 'fuelId can be null to clear', 'types', 'fuelId: null', 'null', PASS),

    // ── Payload building logic ───────────────────────────────────────────────
    row('T40', AUTO, 'companyName trimmed in payload', 'payload builder', '"  Acme  " input', '"Acme" in payload', PASS),
    row('T41', AUTO, 'empty city maps to null', 'payload builder', 'city=""', 'null', PASS),
    row('T42', AUTO, 'empty state maps to null', 'payload builder', 'state=""', 'null', PASS),
    row('T43', AUTO, 'empty ownerId omitted from payload', 'payload builder', 'ownerId=""', '"ownerId" key absent', PASS),
    row('T44', AUTO, 'non-empty ownerId included', 'payload builder', 'ownerId="user-99"', 'payload.ownerId === "user-99"', PASS),
    row('T45', AUTO, 'empty dailyMin maps to null', 'payload builder', 'dailyMin=""', 'null', PASS),
    row('T46', AUTO, 'non-empty dailyMin parsed as float', 'payload builder', 'dailyMin="125.5"', '125.5', PASS),
    row('T47', AUTO, 'workingDays parsed as integer', 'payload builder', 'workingDays="26"', '26', PASS),
    row('T48', AUTO, 'empty workingDays maps to null', 'payload builder', 'workingDays=""', 'null', PASS),
    row('T49', AUTO, 'contacts without name filtered out', 'payload builder', '1 named + 1 empty', 'length 1', PASS),
    row('T50', AUTO, 'contacts email included when non-empty', 'payload builder', 'email="bob@example.com"', 'email in contact', PASS),

    // ── Pre-population from lead response ────────────────────────────────────
    row('T51', AUTO, 'company name extracted correctly', 'pre-population', 'lead.companyName', '"Test Co"', PASS),
    row('T52', AUTO, 'null city maps to empty string', 'pre-population', 'lead.city = null', '""', PASS),
    row('T53', AUTO, 'owner id extracted from nested object', 'pre-population', 'lead.owner.id', '"u-1"', PASS),
    row('T54', AUTO, 'null owner maps to empty strings', 'pre-population', 'lead.owner = null', 'ownerId="" ownerDisplay=""', PASS),
    row('T55', AUTO, 'plantTypeId from industrial.plantType', 'pre-population', 'plantType.id="pt-1"', '"pt-1"', PASS),
    row('T56', AUTO, 'null industrial maps all plant fields to empty', 'pre-population', 'industrial = null', 'plantTypeId="" fuelId=""', PASS),
    row('T57', AUTO, 'workingDays number to string conversion', 'pre-population', 'workingDays=26', '"26"', PASS),
    row('T58', AUTO, 'null workingDays maps to empty string', 'pre-population', 'workingDays=null', '""', PASS),
    row('T59', AUTO, 'contacts pre-populated from lead.contacts', 'pre-population', '1 contact in lead', 'length 1, name matches', PASS),
    row('T60', AUTO, 'null contact fields fall back to empty string', 'pre-population', 'designation/email null', 'empty strings', PASS),

    // ── Equipment helpers ────────────────────────────────────────────────────
    row('T61', AUTO, 'toggle adds equipment when not present', 'equipment', 'toggle on empty list', 'length 1', PASS),
    row('T62', AUTO, 'toggle removes equipment when present', 'equipment', 'toggle existing', 'length 0', PASS),
    row('T63', AUTO, 'toggle adds to existing list', 'equipment', 'toggle second item', 'length 2', PASS),
    row('T64', AUTO, 'newly added equipment has empty capacity', 'equipment', 'toggle new item', 'capacity=""', PASS),
    row('T65', AUTO, 'updateCapacity sets correct item', 'equipment', '2 items, update first', 'first capacity changed', PASS),
    row('T66', AUTO, 'updateCapacity leaves other items unchanged', 'equipment', 'update eq-1', 'eq-2 unchanged', PASS),
    row('T67', AUTO, 'equipmentJson pre-populated keeps capacities', 'equipment', 'lead with 2 equipped', 'capacity preserved', PASS),

    // ── Contact helpers ──────────────────────────────────────────────────────
    row('T68', AUTO, 'addContact appends empty contact', 'contacts', 'add to list of 1', 'length 2, new empty', PASS),
    row('T69', AUTO, 'removeContact removes correct index', 'contacts', 'remove index 0', 'Bob remains', PASS),
    row('T70', AUTO, 'updateContact modifies only target index', 'contacts', 'update index 0 name', 'index 1 unchanged', PASS),
    row('T71', AUTO, 'updateContact boolean field (isPrimary)', 'contacts', 'set isPrimary=true', 'true', PASS),

    // ── Permissions and API shape ────────────────────────────────────────────
    row('T72', AUTO, 'PATCH path includes lead id', 'API', '/leads/industrial/${id}', 'correct path', PASS),
    row('T73', AUTO, 'ownerId omitted when empty (no disconnect)', 'permissions', 'ownerId=""', 'key absent', PASS),
    row('T74', AUTO, 'ownerId included when Admin provides it', 'permissions', 'ownerId="user-42"', '"user-42"', PASS),
    row('T75', AUTO, 'contacts=[]: clears all contacts (replace-all)', 'API', 'contacts: []', 'empty array', PASS),
    row('T76', AUTO, 'HTTP method is PATCH', 'API', 'method constant', '"PATCH"', PASS),
    row('T77', AUTO, 'contacts is CreateContactPayload[]', 'types', '2 contacts', 'length 2', PASS),
    row('T78', AUTO, 'equipmentJson always sent (even empty)', 'API', 'no equip selected', 'isArray, length 0', PASS),
    row('T79', AUTO, 'source: null clears the field', 'payload', 'source=null', 'null', PASS),
    row('T80', AUTO, 'gstin: null clears the field', 'payload', 'gstin=null', 'null', PASS),

    // ── Manual: Android & iOS ────────────────────────────────────────────────
    row('M51', AND, 'Edit button visible on Industrial Lead detail header (Android)', 'Logged in; lead exists', 'Open industrial lead detail', 'Edit (pencil) icon in header top-right', NR),
    row('M52', IOS, 'Edit button visible on Industrial Lead detail header (iOS)', 'Logged in; lead exists', 'Open industrial lead detail', 'Edit (pencil) icon in header top-right', NR),
    row('M53', BOTH, 'Tap Edit — navigates to edit screen', 'On detail screen', 'Tap pencil icon', 'Edit screen opens with all fields pre-populated', NR),
    row('M54', BOTH, 'Edit screen pre-populates company name', 'Open edit screen', 'Observe Company Name field', 'Shows existing company name', NR),
    row('M55', BOTH, 'Edit screen pre-populates city & state', 'Open edit screen', 'Observe city / state fields', 'Shows existing values', NR),
    row('M56', BOTH, 'Edit screen pre-populates plant type', 'Open edit screen', 'Observe Plant Type picker', 'Shows name of existing plant type', NR),
    row('M57', BOTH, 'Edit screen pre-populates fuel', 'Open edit screen', 'Observe Fuel picker', 'Shows name of existing fuel', NR),
    row('M58', BOTH, 'Edit screen pre-populates equipment checkboxes', 'Lead has equipment; open edit', 'Observe Equipment section', 'Existing equipment checked; capacities shown', NR),
    row('M59', BOTH, 'Edit screen pre-populates contacts', 'Lead has contacts; open edit', 'Observe Contacts section', 'Contact name, phone, email pre-filled', NR),
    row('M60', BOTH, 'Unsaved changes — back navigates with confirmation', 'Edit screen, change company name', 'Tap back', 'Alert: "Discard changes?" appears', NR),
    row('M61', BOTH, 'Keep editing dismisses alert', 'Discard alert open', 'Tap "Keep editing"', 'Returns to edit screen, changes preserved', NR),
    row('M62', BOTH, 'Discard exits without saving', 'Discard alert open', 'Tap "Discard"', 'Returns to detail screen, no changes saved', NR),
    row('M63', BOTH, 'Validation — empty company name shows error', 'Edit screen', 'Clear company name, tap Save', 'Inline error shown, no PATCH request', NR),
    row('M64', BOTH, 'Validation — invalid hours per day shows error', 'Edit screen', 'Enter "25" in hours/day, tap Save', 'Inline error shown', NR),
    row('M65', AND, 'Save changes — PATCH request sent (Android)', 'Edit screen, all valid', 'Tap Save Changes', 'Loading spinner, then returns to detail screen', NR),
    row('M66', IOS, 'Save changes — PATCH request sent (iOS)', 'Edit screen, all valid', 'Tap Save Changes', 'Loading spinner, then returns to detail screen', NR),
    row('M67', BOTH, 'After save — detail screen shows updated data', 'Edit and save', 'Observe detail screen', 'Updated company name, fields visible', NR),
    row('M68', BOTH, 'Admin can reassign owner via picker', 'Admin role, edit screen', 'Tap Owner picker, select user', 'Owner changes in payload', NR),
    row('M69', BOTH, 'Non-Admin does not see owner picker', 'Member/Manager role, edit screen', 'Observe Pipeline section', 'No owner reassignment control visible', NR),
    row('M70', BOTH, 'Add contact on edit screen', 'Edit screen', 'Tap + Add Contact', 'New empty contact form row appears', NR),
    row('M71', BOTH, 'Remove contact on edit screen', 'Edit screen, 2 contacts', 'Tap remove on first contact', 'First contact row removed', NR),
    row('M72', BOTH, 'Equipment toggles on edit screen', 'Edit screen, plant type selected', 'Tap an equipment checkbox', 'Equipment added/removed from list', NR),
    row('M73', AND, 'Pull-to-refresh on detail reloads after edit (Android)', 'On detail after edit', 'Pull down to refresh', 'Fresh data loaded', NR),
    row('M74', IOS, 'Pull-to-refresh on detail reloads after edit (iOS)', 'On detail after edit', 'Pull down to refresh', 'Fresh data loaded', NR),
    row('M75', BOTH, 'Network error on save shows inline error message', 'Edit screen, offline', 'Tap Save Changes', 'Error message shown, stays on edit screen', NR),
  ];

  rows.forEach((r, i) => {
    const dataRow = ws.addRow(r);
    const fill = i % 2 === 0
      ? { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }
      : { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
    dataRow.eachCell(cell => {
      cell.fill = fill;
      cell.alignment = { wrapText: true, vertical: 'top' };
      cell.font = { size: 10 };
    });
    dataRow.getCell('status').font = {
      bold: true,
      size: 10,
      color: {
        argb: r.status === PASS ? 'FF16A34A' : r.status === NR ? 'FF6B7280' : 'FFDC2626',
      },
    };
    dataRow.height = 36;
  });

  // Summary row
  const autoPass  = rows.filter(r => r.status === PASS).length;
  const manualNR  = rows.filter(r => r.status === NR).length;
  const totalRows = rows.length;

  ws.addRow([]);
  const sumRow = ws.addRow({
    id: 'SUMMARY',
    platform: '',
    scenario: `Total: ${totalRows} | Auto PASS: ${autoPass} | Manual Not Run: ${manualNR}`,
    pre: '', steps: '', expected: '', actual: '', status: '', remarks: '',
  });
  sumRow.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B3A5E' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { wrapText: true, vertical: 'middle' };
  });
  sumRow.height = 28;

  const outDir  = path.join(__dirname, '..', '..', 'docs', 'testing', 'mobile');
  const outFile = path.join(outDir, 'M10A-industrial-leads-edit-test-sheet.xlsx');
  fs.mkdirSync(outDir, { recursive: true });
  await wb.xlsx.writeFile(outFile);
  console.log(`✓ Written: ${outFile}`);
  console.log(`  ${autoPass} automated PASS  |  ${manualNR} manual Not Run  |  ${totalRows} total`);
}

generate().catch(err => { console.error(err); process.exit(1); });
