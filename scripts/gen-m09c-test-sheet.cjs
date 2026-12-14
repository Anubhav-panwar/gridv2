'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');
const fs = require('fs');

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Grid V2 Mobile M09C';
  wb.created = new Date();

  const ws = wb.addWorksheet('M09C TEaaS Lead Create');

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
    // ── Equipment line filtering ─────────────────────────────────────────────
    row('T01', AUTO, 'isEquipLineValid — valid hrs and dpm passes', 'utils', 'isEquipLineValid("16","26")', 'true', PASS),
    row('T02', AUTO, 'isEquipLineValid — empty hrsPerDay fails', 'utils', 'isEquipLineValid("","26")', 'false', PASS),
    row('T03', AUTO, 'isEquipLineValid — empty dpm fails', 'utils', 'isEquipLineValid("16","")', 'false', PASS),
    row('T04', AUTO, 'isEquipLineValid — both empty fails', 'utils', 'isEquipLineValid("","")', 'false', PASS),
    row('T05', AUTO, 'isEquipLineValid — non-numeric hrsPerDay fails', 'utils', 'isEquipLineValid("abc","26")', 'false', PASS),
    row('T06', AUTO, 'isEquipLineValid — hrsPerDay > 24 fails', 'utils', 'isEquipLineValid("25","26")', 'false', PASS),
    row('T07', AUTO, 'isEquipLineValid — hrsPerDay = 24 passes (boundary)', 'utils', 'isEquipLineValid("24","26")', 'true', PASS),
    row('T08', AUTO, 'isEquipLineValid — dpm < 1 fails', 'utils', 'isEquipLineValid("16","0")', 'false', PASS),
    row('T09', AUTO, 'isEquipLineValid — dpm > 31 fails', 'utils', 'isEquipLineValid("16","32")', 'false', PASS),
    row('T10', AUTO, 'isEquipLineValid — dpm = 31 passes (boundary)', 'utils', 'isEquipLineValid("16","31")', 'true', PASS),
    row('T11', AUTO, 'isEquipLineValid — hrsPerDay = 0 passes', 'utils', 'isEquipLineValid("0","26")', 'true', PASS),
    row('T12', AUTO, 'isEquipLineValid — dpm = 1 passes (boundary)', 'utils', 'isEquipLineValid("16","1")', 'true', PASS),

    // ── Equipment payload building ───────────────────────────────────────────
    row('T13', AUTO, 'Boiler row: steam field included', 'equipment logic', 'type=Boiler, steam=2000', 'steam=2000, kcal undefined', PASS),
    row('T14', AUTO, 'Non-Boiler row: kcal field included', 'equipment logic', 'type=Thermic, kcal=500000', 'kcal=500000, steam undefined', PASS),
    row('T15', AUTO, 'Boiler with empty steam: steam omitted', 'equipment logic', 'steam=""', 'steam undefined', PASS),
    row('T16', AUTO, 'Non-Boiler with empty kcal: kcal omitted', 'equipment logic', 'kcal=""', 'kcal undefined', PASS),
    row('T17', AUTO, 'hrsPerDay and dpm parsed as number/int', 'equipment logic', 'hrsPerDay="16", dpm="26"', '16 and 26', PASS),
    row('T18', AUTO, 'Row with invalid hrsPerDay excluded', 'equipment logic', 'hrsPerDay="abc"', 'result empty', PASS),
    row('T19', AUTO, 'Two valid rows — both included', 'equipment logic', '2 rows', 'length=2', PASS),
    row('T20', AUTO, 'Mixed: valid row included, invalid excluded', 'equipment logic', '1 valid + 1 empty', 'length=1', PASS),
    row('T21', AUTO, 'safeNum guards steam NaN', 'equipment logic', 'steam="abc"', 'steam undefined', PASS),
    row('T22', AUTO, 'safeNum guards kcal negative', 'equipment logic', 'kcal="-100"', 'kcal undefined', PASS),

    // ── Equipment form defaults ──────────────────────────────────────────────
    row('T23', AUTO, 'emptyEquipForm defaults type to "Boiler"', 'types', 'Create empty form', 'type === "Boiler"', PASS),
    row('T24', AUTO, 'emptyEquipForm defaults dpm to "26"', 'types', 'Create empty form', 'dpm === "26"', PASS),
    row('T25', AUTO, 'emptyEquipForm hrsPerDay starts empty', 'types', 'Create empty form', 'hrsPerDay === ""', PASS),
    row('T26', AUTO, 'emptyEquipForm steam and kcal start empty', 'types', 'Create empty form', 'steam === "", kcal === ""', PASS),
    row('T27', AUTO, 'BOILER_TYPE constant equals "Boiler"', 'utils', 'Assert constant', 'true', PASS),
    row('T28', AUTO, 'Boiler detection uses BOILER_TYPE constant', 'utils', 'Compare types', 'Boiler matches, non-Boiler does not', PASS),

    // ── Static option lists ──────────────────────────────────────────────────
    row('T29', AUTO, 'EQ_TYPES has 5 entries', 'utils', 'Check length', '=== 5', PASS),
    row('T30', AUTO, '"Boiler" is first in EQ_TYPES', 'utils', 'EQ_TYPES[0]', '"Boiler"', PASS),
    row('T31', AUTO, 'BIO_TYPES has 5 entries', 'utils', 'Check length', '=== 5', PASS),
    row('T32', AUTO, 'TENURE_OPTIONS has 4 entries (60/84/120/180 months)', 'utils', 'Check length and values', 'Contains 60 and 180', PASS),
    row('T33', AUTO, 'TEAAS_SOURCES has 5 entries', 'utils', 'Check length', '=== 5', PASS),
    row('T34', AUTO, 'TEAAS_SOURCES includes "Tender / award list"', 'utils', 'Find entry', 'Found', PASS),

    // ── CreateTeaasLeadPayload type contracts ────────────────────────────────
    row('T35', AUTO, 'Minimal payload requires only companyName', 'types', 'Create {companyName}', 'equipment/contacts undefined', PASS),
    row('T36', AUTO, 'industryTypeId is optional', 'types', 'Set industryTypeId', 'Accepted', PASS),
    row('T37', AUTO, 'equipment array field accepted', 'types', 'Set equipment=[{Boiler}]', 'length=1, type=Boiler', PASS),
    row('T38', AUTO, 'currentFuel fields optional', 'types', 'Set all current fuel fields', 'All accepted', PASS),
    row('T39', AUTO, 'tariff fields optional', 'types', 'Set tariffSteam and tariffKcal', 'Both accepted', PASS),
    row('T40', AUTO, 'suppliesGas is a boolean field', 'types', 'Set suppliesGas=true', 'Accepted', PASS),
    row('T41', AUTO, 'suppliesBio is a boolean field', 'types', 'Set suppliesBio=false', 'Accepted', PASS),
    row('T42', AUTO, 'bioType excluded when suppliesBio false', 'types', 'Build with suppliesBio=false', 'bioType undefined', PASS),
    row('T43', AUTO, 'bioType included when suppliesBio true', 'types', 'Build with suppliesBio=true, bioType set', 'bioType === "Rice husk"', PASS),
    row('T44', AUTO, 'tenureMonths is integer field', 'types', 'Set tenureMonths=60', 'Accepted', PASS),
    row('T45', AUTO, 'contacts array field accepted', 'types', 'Set contacts=[{Alice, isPrimary}]', 'length=1', PASS),
    row('T46', AUTO, 'Optional fields excluded when empty', 'types', 'Build with empty city/state/source', 'Only companyName in keys', PASS),

    // ── API shapes and permissions ───────────────────────────────────────────
    row('T47', AUTO, 'Create endpoint is POST /leads/teaas', 'contracts', 'Assert path', 'Matches', PASS),
    row('T48', AUTO, 'Industry types endpoint is not admin-only', 'contracts', 'Assert path lacks /admin/', 'Confirmed', PASS),
    row('T49', AUTO, 'Users endpoint is Admin-only', 'contracts', 'Assert /admin/users contains /admin/', 'Contains /admin/', PASS),
    row('T50', AUTO, 'POST /leads/teaas available to all roles', 'contracts', 'Check ADMIN/MANAGER/MEMBER', 'All in allowed set', PASS),
    row('T51', AUTO, 'Non-Admin owner pre-filled, no picker', 'logic', 'isAdmin=false', 'showOwnerPicker = false', PASS),
    row('T52', AUTO, 'Admin sees owner picker when users loaded', 'logic', 'isAdmin=true, userOptions=[1]', 'showOwnerPicker = true', PASS),
    row('T53', AUTO, 'POST response carries id field', 'contracts', 'Assert id type', 'typeof id === string', PASS),
    row('T54', AUTO, 'Navigation goes to teaas detail screen', 'contracts', 'Assert path contains [id]', 'Contains [id]', PASS),

    // ── Validation helpers ───────────────────────────────────────────────────
    row('T55', AUTO, 'validateCompanyName valid returns null', 'validators', 'Pass "Sunrise Textiles"', 'null', PASS),
    row('T56', AUTO, 'validateCompanyName empty returns error', 'validators', 'Pass ""', 'Error', PASS),
    row('T57', AUTO, 'validateCompanyName over 200 chars returns error', 'validators', 'Pass 201 chars', 'Error', PASS),
    row('T58', AUTO, 'validateContactEmail valid returns null', 'validators', 'Pass "mgr@plant.com"', 'null', PASS),
    row('T59', AUTO, 'validateContactEmail empty is optional', 'validators', 'Pass ""', 'null', PASS),
    row('T60', AUTO, 'validateContactEmail invalid returns error', 'validators', 'Pass "notanemail"', 'Error', PASS),
    row('T61', AUTO, 'validatePositiveNumber empty is optional', 'validators', 'Pass ""', 'null', PASS),
    row('T62', AUTO, 'validatePositiveNumber negative returns error', 'validators', 'Pass "-5"', 'Error', PASS),

    // ── safeNum NaN guard ────────────────────────────────────────────────────
    row('T63', AUTO, 'safeNum empty string returns undefined', 'utils', 'safeNum("")', 'undefined', PASS),
    row('T64', AUTO, 'safeNum non-numeric returns undefined', 'utils', 'safeNum("abc")', 'undefined', PASS),
    row('T65', AUTO, 'safeNum negative returns undefined', 'utils', 'safeNum("-50")', 'undefined', PASS),
    row('T66', AUTO, 'safeNum zero returns 0', 'utils', 'safeNum("0")', '0', PASS),
    row('T67', AUTO, 'safeNum valid tariff returns number', 'utils', 'safeNum("1500")', '1500', PASS),
    row('T68', AUTO, 'safeNum guards NaN in tariffSteam', 'utils', 'Build with "invalid"', 'tariffSteam undefined', PASS),
    row('T69', AUTO, 'safeNum guards NaN in currentFuelPrice', 'utils', 'Build with "bad"', 'currentFuelPrice undefined', PASS),
    row('T70', AUTO, 'Valid tariffKcal included in payload', 'utils', 'Build with "0.95"', 'tariffKcal=0.95', PASS),

    // ── Multi-contact payload building ───────────────────────────────────────
    row('T71', AUTO, 'Contact with name included in payload', 'multi-contact', 'name="Ravi"', 'length=1', PASS),
    row('T72', AUTO, 'Contact with empty name excluded', 'multi-contact', 'name=""', 'length=0', PASS),
    row('T73', AUTO, 'Two named contacts — both included', 'multi-contact', '2 named contacts', 'length=2', PASS),
    row('T74', AUTO, 'isPrimary flag passed through', 'multi-contact', 'First=true, second=false', 'Flags match', PASS),
    row('T75', AUTO, 'Optional fields omitted when empty', 'multi-contact', 'Only name provided', 'designation/phone/email undefined', PASS),
    row('T76', AUTO, 'Optional fields included when provided', 'multi-contact', 'All fields provided', 'All in result', PASS),
    row('T77', AUTO, 'Whitespace-only name excluded', 'multi-contact', 'name="   "', 'length=0', PASS),
    row('T78', AUTO, 'Form data preserved after API failure', 'logic', 'Simulate error reset', 'companyName unchanged', PASS),
    row('T79', AUTO, 'Duplicate submit prevented by submittingRef', 'logic', 'Call twice', 'count=1', PASS),
    row('T80', AUTO, 'tenureMonths parsed as int from picker value', 'logic', 'parseInt("60",10)', '60, isInteger=true', PASS),

    // ── validateEquipRow — partial row validation ────────────────────────────
    row('T81', AUTO, 'Empty/default row returns no error (silent exclusion)', 'validateEquipRow', 'type=Boiler, steam="", hrsPerDay="", dpm="26"', '""', PASS),
    row('T82', AUTO, 'Valid Boiler row with all fields returns no error', 'validateEquipRow', 'steam="2000", hrsPerDay="16", dpm="26"', '""', PASS),
    row('T83', AUTO, 'Capacity entered but hrsPerDay empty returns error', 'validateEquipRow', 'steam="2000", hrsPerDay=""', 'Error: hrs required', PASS),
    row('T84', AUTO, 'hrsPerDay > 24 returns range error', 'validateEquipRow', 'steam="2000", hrsPerDay="25"', 'Error: 0–24', PASS),
    row('T85', AUTO, 'hrsPerDay NaN returns error', 'validateEquipRow', 'hrsPerDay="abc"', 'Error (non-empty)', PASS),
    row('T86', AUTO, 'hrsPerDay = 0 with capacity is valid (idle plant)', 'validateEquipRow', 'steam="2000", hrsPerDay="0"', '""', PASS),
    row('T87', AUTO, 'Non-Boiler with kcal but no hrsPerDay returns error', 'validateEquipRow', 'type=Thermic, kcal="500000", hrsPerDay=""', 'Error (non-empty)', PASS),
    row('T88', AUTO, 'dpm changed to 0 (invalid) returns dpm range error', 'validateEquipRow', 'hrsPerDay="16", dpm="0"', 'Error: 1–31', PASS),
    row('T89', AUTO, 'dpm > 31 returns range error', 'validateEquipRow', 'steam="500", hrsPerDay="8", dpm="32"', 'Error: 1–31', PASS),
    row('T90', AUTO, 'Non-Boiler with hrsPerDay only (after type change clears capacity)', 'validateEquipRow', 'type=HWG, kcal="", hrsPerDay="8"', '""', PASS),

    // ── Manual: FAB and navigation ───────────────────────────────────────────
    row('M01', AND,  'FAB visible on TEaaS Leads list screen', 'Logged in, any role', 'Open TEaaS Leads', 'Green + FAB visible bottom-right', NR),
    row('M02', IOS,  'FAB visible on TEaaS Leads list screen', 'Logged in, any role', 'Open TEaaS Leads', 'Green + FAB visible bottom-right', NR),
    row('M03', AND,  'Tapping FAB opens New TEaaS Lead screen', 'TEaaS Leads open', 'Tap FAB', 'New TEaaS Lead screen opens', NR),
    row('M04', IOS,  'Tapping FAB opens New TEaaS Lead screen', 'TEaaS Leads open', 'Tap FAB', 'New TEaaS Lead screen opens', NR),
    row('M05', AND,  'Back navigation from create returns to list', 'On create screen', 'Tap back', 'Returns to TEaaS Leads list', NR),
    row('M06', IOS,  'Back navigation (swipe) from create returns to list', 'On create screen', 'Edge swipe back', 'Returns to TEaaS Leads list', NR),

    // ── Manual: Company section ──────────────────────────────────────────────
    row('M07', BOTH, 'Company name field required (*)', 'On create screen', 'Inspect label', 'Shows red *', NR),
    row('M08', BOTH, 'Industry picker loads 60+ types from API', 'Backend running', 'Tap Industry picker', 'List of industry types shown', NR),
    row('M09', BOTH, 'State picker shows India states', 'On create screen', 'Tap State', 'State list modal opens', NR),
    row('M10', BOTH, 'Source picker shows 5 TEaaS-specific options', 'On create screen', 'Tap Source', '"Tender / award list" etc.', NR),
    row('M11', AND,  'Admin sees owner picker with user list', 'Logged in as ADMIN', 'Tap Assigned To', 'User list in picker', NR),
    row('M12', IOS,  'Admin sees owner picker with user list', 'Logged in as ADMIN', 'Tap Assigned To', 'User list in picker', NR),
    row('M13', BOTH, 'Non-Admin sees read-only owner field', 'Logged in as MEMBER', 'Inspect Assigned To', 'Read-only display', NR),

    // ── Manual: Equipment section ────────────────────────────────────────────
    row('M14', BOTH, 'Equipment section shows 1 Boiler row by default', 'On create screen', 'Scroll to Equipment', 'Boiler row visible, default dpm=26', NR),
    row('M15', BOTH, 'Equipment type picker shows 5 types', 'On create screen', 'Tap type picker on first row', 'Boiler, Thermic fluid heater, etc.', NR),
    row('M16', BOTH, 'Boiler type shows "Steam output (kg/hr)" field', 'On create screen, type=Boiler', 'Inspect capacity label', '"Steam output (kg/hr)"', NR),
    row('M17', BOTH, 'Non-Boiler type shows "Heat output (kcal/hr)" field', 'On create screen, change to Thermic', 'Change type, inspect label', '"Heat output (kcal/hr)"', NR),
    row('M18', BOTH, 'Hrs/day and Days/month inputs accept numbers', 'On create screen', 'Enter 16 and 26', 'Values accepted', NR),
    row('M19', BOTH, '"+ Add equipment" button adds a second row', 'On create screen', 'Tap Add equipment', 'Second equipment card appears', NR),
    row('M20', BOTH, 'Remove button removes equipment row', 'On create screen, 2 rows', 'Tap ✕ on first row', '1 row remains', NR),
    row('M21', BOTH, 'Remove button not shown when only 1 row', 'On create screen, 1 row', 'Inspect row', 'No ✕ button', NR),
    row('M22', BOTH, 'Row without hrs/day excluded from payload', 'On create screen', 'Leave hrs/day blank, submit', 'No equipment in payload', NR),

    // ── Manual: Current Fuel section ─────────────────────────────────────────
    row('M23', BOTH, 'Current Fuel section visible with 5 fields', 'On create screen', 'Scroll to Current Fuel', 'Type, Qty, Unit, Price, Bill visible', NR),
    row('M24', BOTH, 'Fuel type accepts free-form text', 'On create screen', 'Enter "HSD"', 'Value accepted', NR),
    row('M25', BOTH, 'Monthly bill field accepts large numbers', 'On create screen', 'Enter 500000', 'Value accepted', NR),

    // ── Manual: TEaaS Terms section ──────────────────────────────────────────
    row('M26', BOTH, 'TEaaS Terms section visible', 'On create screen', 'Scroll to TEaaS Terms', 'Tariff, Tenure, Fuel supply visible', NR),
    row('M27', BOTH, 'Tenure picker shows 4 options (5/7/10/15 yrs)', 'On create screen', 'Tap Tenure picker', '5 years, 7 years, 10 years, 15 years listed', NR),
    row('M28', BOTH, 'LPG/PNG checkbox defaults to checked', 'On create screen', 'Inspect LPG/PNG toggle', 'Check-square shown (checked by default)', NR),
    row('M29', BOTH, 'Biomass type picker appears when Biomass checked', 'On create screen', 'Tap Biomass checkbox', 'Biomass type picker appears below', NR),
    row('M30', BOTH, 'Biomass type picker shows 5 options', 'On create screen, Biomass checked', 'Tap Biomass type', 'Rice husk, Wood chips, etc.', NR),
    row('M31', BOTH, 'Biomass type picker hides when Biomass unchecked', 'Biomass checked', 'Uncheck Biomass', 'Biomass type picker disappears', NR),

    // ── Manual: Contacts section ─────────────────────────────────────────────
    row('M32', BOTH, 'Contacts section visible with one empty contact', 'On create screen', 'Scroll to Contacts', 'Name, Designation, Phone, Email visible', NR),
    row('M33', BOTH, '"+ Add contact" button adds second contact card', 'On create screen', 'Tap Add contact', 'Second contact form appears with "Contact 2" header', NR),
    row('M34', BOTH, 'Remove button on second contact removes it', 'On create screen, 2 contacts', 'Tap ✕ on Contact 2', 'Second card removed', NR),
    row('M35', BOTH, 'Invalid email shows inline error', 'On create screen', 'Enter "notanemail", tap Save', 'Error shown below email field', NR),

    // ── Manual: Submit ───────────────────────────────────────────────────────
    row('M36', BOTH, 'Submit without Company Name shows error', 'Empty form', 'Tap Save/Create Lead', 'Error: company name required', NR),
    row('M37', AND,  'Valid form creates lead and navigates to detail', 'Backend running', 'Fill required fields, tap Create Lead', 'Navigates to new TEaaS lead detail', NR),
    row('M38', IOS,  'Valid form creates lead and navigates to detail', 'Backend running', 'Fill required fields, tap Create Lead', 'Navigates to new TEaaS lead detail', NR),
    row('M39', BOTH, 'Save button in header also submits', 'Company Name filled', 'Tap Save in header', 'Same as Create Lead button', NR),
    row('M40', BOTH, 'API error shown, form preserved', 'Backend returns 4xx/5xx', 'Fill form, tap Create Lead', 'Error shown, company name still visible', NR),
    row('M41', BOTH, 'Second tap during submit has no effect', 'Submitting in progress', 'Tap Create Lead twice rapidly', 'Only one API call made', NR),
    row('M42', BOTH, 'Created lead appears in TEaaS Leads list', 'After creation, back to list', 'Navigate back', 'New lead visible in list', NR),

    // ── Manual: Layout + keyboard ────────────────────────────────────────────
    row('M43', AND,  'Keyboard avoidance — fields not obscured (Android)', 'On create screen', 'Focus text input', 'Form scrolls so field visible', NR),
    row('M44', IOS,  'Keyboard avoidance via padding (iOS)', 'On create screen', 'Focus text input', 'Form shifts up, field visible', NR),
    row('M45', BOTH, 'All sections reachable by scrolling', 'On create screen', 'Scroll to bottom', 'Create Lead button visible', NR),

    // ── Manual: Equipment validation (D01 + D02) ─────────────────────────────
    row('M46', BOTH, 'Equipment row with capacity but no hrs/day shows inline error', 'On create screen', 'Enter steam=2000, leave hrsPerDay blank, tap Save', 'Error shown below row: "Operating hrs/day is required"', NR),
    row('M47', BOTH, 'Equipment row with hrsPerDay > 24 shows inline error', 'On create screen', 'Enter hrsPerDay=25, tap Save', 'Error shown: "Operating hrs/day must be 0–24"', NR),
    row('M48', BOTH, 'Equipment row with days/month = 0 shows inline error', 'On create screen', 'Enter hrsPerDay=8, dpm=0, tap Save', 'Error shown: "Days/month must be 1–31"', NR),
    row('M49', BOTH, 'Switching equipment type clears the capacity field', 'Boiler selected, steam=2000 entered', 'Change type to Thermic fluid heater', 'Steam field disappears; kcal field shows empty value', NR),
    row('M50', BOTH, 'Completely empty equipment row is excluded silently (no error)', 'Default empty row', 'Leave row untouched, fill company name, tap Save', 'Lead created with no equipment in payload', NR),
  ];

  let pass = 0, notRun = 0;

  rows.forEach(r => {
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
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B3A5E' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  });

  const outDir = path.join(__dirname, '..', 'docs', 'testing', 'mobile');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'M09C_TEaaS_Lead_Create_Testing.xlsx');
  await wb.xlsx.writeFile(outPath);
  console.log(`Generated: ${outPath}`);
  console.log(`Total: ${rows.length} rows (${pass} automated PASS, ${notRun} manual Not Run)`);
}

generate().catch(err => { console.error(err); process.exit(1); });
