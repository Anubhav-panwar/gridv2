'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');
const fs = require('fs');

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Grid V2 Mobile M09A';
  wb.created = new Date();

  const ws = wb.addWorksheet('M09A Industrial Lead Create');

  ws.columns = [
    { header: 'Test ID',         key: 'id',       width: 14 },
    { header: 'Platform',        key: 'platform',  width: 14 },
    { header: 'Scenario',        key: 'scenario',  width: 48 },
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
    // ── Scope confirmation ──────────────────────────────────────────────────
    row('T01', AUTO, 'validateCompanyName — valid name returns null', 'utils imported', 'Call validateCompanyName("SLMI Infra")', 'Returns null', PASS),
    row('T02', AUTO, 'validateCompanyName — empty string returns error', 'utils imported', 'Call validateCompanyName("")', 'Returns non-null error', PASS),
    row('T03', AUTO, 'validateCompanyName — whitespace returns error', 'utils imported', 'Call validateCompanyName("   ")', 'Returns error', PASS),
    row('T04', AUTO, 'validateCompanyName — required message on empty', 'utils imported', 'Check error contains "required"', 'Error mentions "required"', PASS),
    row('T05', AUTO, 'validateCompanyName — >200 chars returns error', 'utils imported', 'Pass 201-char string', 'Returns non-null error', PASS),
    row('T06', AUTO, 'validateCompanyName — exactly 200 chars passes', 'utils imported', 'Pass 200-char string', 'Returns null', PASS),
    row('T07', AUTO, 'validateCompanyName — single char valid', 'utils imported', 'Pass "A"', 'Returns null', PASS),
    row('T08', AUTO, 'validateCompanyName — >200 error mentions 200', 'utils imported', 'Check error contains "200"', 'Error mentions "200"', PASS),

    // ── hoursPerDay ─────────────────────────────────────────────────────────
    row('T11', AUTO, 'validateHoursPerDay — empty optional', 'utils imported', 'Pass ""', 'Returns null', PASS),
    row('T12', AUTO, 'validateHoursPerDay — whitespace optional', 'utils imported', 'Pass "  "', 'Returns null', PASS),
    row('T13', AUTO, 'validateHoursPerDay — 0 valid', 'utils imported', 'Pass "0"', 'Returns null', PASS),
    row('T14', AUTO, 'validateHoursPerDay — 24 valid', 'utils imported', 'Pass "24"', 'Returns null', PASS),
    row('T15', AUTO, 'validateHoursPerDay — 8.5 valid', 'utils imported', 'Pass "8.5"', 'Returns null', PASS),
    row('T16', AUTO, 'validateHoursPerDay — negative returns error', 'utils imported', 'Pass "-1"', 'Returns error', PASS),
    row('T17', AUTO, 'validateHoursPerDay — 25 returns error', 'utils imported', 'Pass "25"', 'Returns error', PASS),
    row('T18', AUTO, 'validateHoursPerDay — non-numeric returns error', 'utils imported', 'Pass "abc"', 'Returns error', PASS),
    row('T19', AUTO, 'validateHoursPerDay — error mentions 0 and 24', 'utils imported', 'Check error message content', 'Contains "0" and "24"', PASS),

    // ── workingDays ─────────────────────────────────────────────────────────
    row('T23', AUTO, 'validateWorkingDays — empty optional', 'utils imported', 'Pass ""', 'Returns null', PASS),
    row('T24', AUTO, 'validateWorkingDays — 1 (minimum)', 'utils imported', 'Pass "1"', 'Returns null', PASS),
    row('T25', AUTO, 'validateWorkingDays — 26 (default)', 'utils imported', 'Pass "26"', 'Returns null', PASS),
    row('T26', AUTO, 'validateWorkingDays — 31 (maximum)', 'utils imported', 'Pass "31"', 'Returns null', PASS),
    row('T27', AUTO, 'validateWorkingDays — 0 returns error', 'utils imported', 'Pass "0"', 'Returns error', PASS),
    row('T28', AUTO, 'validateWorkingDays — 32 returns error', 'utils imported', 'Pass "32"', 'Returns error', PASS),
    row('T29', AUTO, 'validateWorkingDays — negative returns error', 'utils imported', 'Pass "-5"', 'Returns error', PASS),
    row('T30', AUTO, 'validateWorkingDays — 15.5 valid (parseInt)', 'utils imported', 'Pass "15.5"', 'Returns null (parseInt gives 15)', PASS),
    row('T31', AUTO, 'validateWorkingDays — non-numeric returns error', 'utils imported', 'Pass "abc"', 'Returns error', PASS),
    row('T32', AUTO, 'validateWorkingDays — error mentions 1 and 31', 'utils imported', 'Check error message', 'Contains "1" and "31"', PASS),

    // ── positiveNumber ──────────────────────────────────────────────────────
    row('T34', AUTO, 'validatePositiveNumber — empty optional', 'utils imported', 'Pass ""', 'Returns null', PASS),
    row('T35', AUTO, 'validatePositiveNumber — 0 valid', 'utils imported', 'Pass "0"', 'Returns null', PASS),
    row('T36', AUTO, 'validatePositiveNumber — 73.30 valid', 'utils imported', 'Pass "73.30"', 'Returns null', PASS),
    row('T37', AUTO, 'validatePositiveNumber — large number valid', 'utils imported', 'Pass "999999"', 'Returns null', PASS),
    row('T38', AUTO, 'validatePositiveNumber — negative returns error', 'utils imported', 'Pass "-1"', 'Returns error', PASS),
    row('T39', AUTO, 'validatePositiveNumber — non-numeric returns error', 'utils imported', 'Pass "abc"', 'Returns error', PASS),
    row('T40', AUTO, 'validatePositiveNumber — integer valid', 'utils imported', 'Pass "100"', 'Returns null', PASS),

    // ── contactEmail ────────────────────────────────────────────────────────
    row('T45', AUTO, 'validateContactEmail — empty optional', 'utils imported', 'Pass ""', 'Returns null', PASS),
    row('T46', AUTO, 'validateContactEmail — whitespace optional', 'utils imported', 'Pass "  "', 'Returns null', PASS),
    row('T47', AUTO, 'validateContactEmail — valid email', 'utils imported', 'Pass "manager@plant.com"', 'Returns null', PASS),
    row('T48', AUTO, 'validateContactEmail — subdomain email', 'utils imported', 'Pass "user@mail.plant.in"', 'Returns null', PASS),
    row('T49', AUTO, 'validateContactEmail — missing @ returns error', 'utils imported', 'Pass "notanemail"', 'Returns error', PASS),
    row('T50', AUTO, 'validateContactEmail — missing domain returns error', 'utils imported', 'Pass "user@"', 'Returns error', PASS),
    row('T51', AUTO, 'validateContactEmail — missing TLD returns error', 'utils imported', 'Pass "user@domain"', 'Returns error', PASS),
    row('T52', AUTO, 'validateContactEmail — error message content', 'utils imported', 'Check error message', 'Mentions "invalid" or "email"', PASS),

    // ── Payload building ────────────────────────────────────────────────────
    row('T56', AUTO, 'Minimal payload has only companyName', 'types imported', 'Create {companyName:"Test Co"}', 'city/plantTypeId/contacts undefined', PASS),
    row('T57', AUTO, 'Empty optional fields excluded from payload', 'types imported', 'Build spread with empty city/state/fuelId', 'Only companyName in keys', PASS),
    row('T58', AUTO, 'Non-empty city included in payload', 'types imported', 'Set city="Hyderabad"', 'payload.city === "Hyderabad"', PASS),
    row('T59', AUTO, 'Default workingDays=26 is valid integer', 'types imported', 'parseInt("26",10)', '26, validateWorkingDays null', PASS),
    row('T60', AUTO, 'dailyMin/Max parsed as floats', 'types imported', 'parseFloat("50")/parseFloat("100")', 'typeof === number, values match', PASS),
    row('T61', AUTO, 'hoursPerDay parsed as float', 'types imported', 'parseFloat("8")', 'typeof === number, === 8', PASS),
    row('T62', AUTO, 'currentFuelPrice parsed as float', 'types imported', 'parseFloat("73.3")', 'closeTo(73.3)', PASS),
    row('T63', AUTO, 'workingDays parsed as integer', 'types imported', 'parseInt("26",10)', 'Number.isInteger === true', PASS),
    row('T64', AUTO, 'contacts array included when contactName provided', 'types imported', 'Set contacts=[{name,phone,isPrimary}]', 'length 1, name/isPrimary correct', PASS),
    row('T65', AUTO, 'contacts omitted when no contactName', 'types imported', 'Create payload without contacts', 'contacts undefined', PASS),
    row('T66', AUTO, 'contact email optional in CreateContactPayload', 'types imported', 'Create {name:"Ramesh"}', 'email undefined', PASS),
    row('T67', AUTO, 'ownerId string field accepted', 'types imported', 'Set ownerId="user-123"', 'matches', PASS),
    row('T68', AUTO, 'plantTypeId and fuelId are strings', 'types imported', 'Set plantTypeId/fuelId', 'typeof === string', PASS),
    row('T69', AUTO, 'plantMobility accepts FIXED/PORTABLE/SEMI_PORTABLE', 'types imported', 'Loop over values', 'All accepted', PASS),
    row('T70', AUTO, 'remarks trimmed before inclusion', 'types imported', 'Trim "  Some notes  "', 'payload.remarks === "Some notes"', PASS),

    // ── Master data type contracts ───────────────────────────────────────────
    row('T71', AUTO, 'PlantTypeMaster has id, name, enabled', 'types imported', 'Create PlantTypeMaster object', 'All fields match', PASS),
    row('T72', AUTO, 'Disabled plant types filtered from picker', 'types imported', 'Filter list where enabled', 'Only enabled types returned', PASS),
    row('T73', AUTO, 'FuelMaster has id, name, unit, group', 'types imported', 'Create FuelMaster object', 'All fields match', PASS),
    row('T74', AUTO, 'FuelMaster unit auto-fills dailyUnit', 'types imported', 'Read fuel.unit', 'dailyUnit === fuel.unit', PASS),
    row('T75', AUTO, 'UserOption has id and displayName', 'types imported', 'Create UserOption object', 'Fields match', PASS),
    row('T76', AUTO, 'owner pre-filled with current user id', 'types imported', 'ownerId = currentUser.id', 'ownerId matches user id', PASS),

    // ── API shape ───────────────────────────────────────────────────────────
    row('T79', AUTO, 'Create endpoint is POST /leads/industrial', 'types imported', 'Assert path and method', 'Matches', PASS),
    row('T80', AUTO, 'Plant-types endpoint contains /admin/', 'types imported', 'Assert /admin/masters/plant-types', 'Contains /admin/', PASS),
    row('T81', AUTO, 'Fuels endpoint contains /admin/', 'types imported', 'Assert /admin/masters/fuels', 'Contains /admin/', PASS),
    row('T82', AUTO, 'Users endpoint contains /admin/', 'types imported', 'Assert /admin/users', 'Contains /admin/', PASS),
    row('T83', AUTO, 'POST response carries id field', 'types imported', 'Create {id:"lead-new-001"}', 'typeof id === string', PASS),
    row('T84', AUTO, 'Navigation uses returned id', 'types imported', 'Extract id, build path params', 'id === "lead-abc"', PASS),
    row('T85', AUTO, 'Duplicate submit prevented by submittingRef', 'logic', 'Call submit twice with guard', 'callCount === 1', PASS),
    row('T86', AUTO, 'Form state preserved after failed submit', 'logic', 'Simulate error, check companyName', 'companyName unchanged', PASS),

    // ── Role permissions ────────────────────────────────────────────────────
    row('T87', AUTO, 'All roles can create leads', 'roles module', 'Check ADMIN/MANAGER/MEMBER allowed', 'All in allowed set', PASS),
    row('T88', AUTO, 'Admin accesses master endpoints', 'roles module', 'isAdmin = true', 'Dropdowns populated', PASS),
    row('T89', AUTO, 'Non-Admin master fail silently', 'roles module', 'Simulate empty arrays for non-Admin', 'Form still usable', PASS),
    row('T90', AUTO, 'canEditMasters true for ADMIN only', 'roles module', 'Call canEditMasters with each role', 'Only ADMIN → true', PASS),
    row('T91', AUTO, 'Owner pre-filled with current user', 'logic', 'ownerId = currentUser.id', 'Matches user id', PASS),
    row('T92', AUTO, 'Admin sees owner picker', 'logic', 'isAdmin=true, userOptions=[1]', 'showOwnerPicker = true', PASS),
    row('T93', AUTO, 'Non-Admin sees read-only owner', 'logic', 'isAdmin=false, userOptions=[]', 'showOwnerPicker = false', PASS),

    // ── dailyUnit auto-fill ─────────────────────────────────────────────────
    row('T97', AUTO, 'Selecting HSD sets unit to L', 'fuel list', 'Find fuel id=f1', 'unit === "L"', PASS),
    row('T98', AUTO, 'Selecting Coal sets unit to kg', 'fuel list', 'Find fuel id=f2', 'unit === "kg"', PASS),
    row('T99', AUTO, 'Unit NOT overwritten if already set', 'fuel list', 'dailyUnit="MT", select Coal', 'dailyUnit still "MT"', PASS),
    row('T100', AUTO, 'Clearing fuel clears unit', 'fuel list', 'fuelId="", dailyUnit=""', 'dailyUnit === ""', PASS),
    row('T101', AUTO, 'PNG fuel sets unit to SCM', 'fuel list', 'Find fuel id=f3', 'unit === "SCM"', PASS),

    // ── Static option lists ──────────────────────────────────────────────────
    row('T102', AUTO, 'Mobility options have 3 entries', 'constants', 'Check MOBILITY_OPTIONS.length', '=== 3', PASS),
    row('T103', AUTO, 'FIXED mobility exists', 'constants', 'Find value FIXED', 'Defined', PASS),
    row('T104', AUTO, 'PORTABLE mobility exists', 'constants', 'Find value PORTABLE', 'Defined', PASS),
    row('T105', AUTO, 'Source options include Referral', 'constants', 'Check SOURCE_OPTIONS', 'Contains "Referral"', PASS),
    row('T106', AUTO, 'Source options include Cold call', 'constants', 'Check SOURCE_OPTIONS', 'Contains "Cold call"', PASS),
    row('T107', AUTO, 'India states include Telangana', 'constants', 'Check INDIA_STATES', 'Contains "Telangana"', PASS),
    row('T108', AUTO, 'India states include Maharashtra', 'constants', 'Check INDIA_STATES', 'Contains "Maharashtra"', PASS),
    row('T109', AUTO, 'State options map to {value,label} format', 'constants', 'Map states to options', 'value === label', PASS),
    row('T110', AUTO, 'Mobility values match DTO plantMobility enum', 'constants', 'Check FIXED/PORTABLE/SEMI_PORTABLE', 'All present', PASS),

    // ── Equipment selection ──────────────────────────────────────────────────
    row('T111', AUTO, 'PlantEquipmentMappingItem has plantTypeId and equipment', 'types imported', 'Assert mapping[0].plantTypeId and equipment.name', 'Matches expected values', PASS),
    row('T112', AUTO, 'availableEquipment filters by plantTypeId', 'mappings list', 'Filter by pt-A', '3 items returned', PASS),
    row('T113', AUTO, 'availableEquipment excludes inactive equipment', 'mappings list', 'Filter and exclude active=false', 'Only active items', PASS),
    row('T114', AUTO, 'Different plant type shows different equipment', 'mappings list', 'Filter by pt-B', '1 item (Air Heater)', PASS),
    row('T115', AUTO, 'Selecting equipment adds EquipmentItem to array', 'logic', 'toggleEquipment on eq-1', 'selectedEquipment length 1, capacity ""', PASS),
    row('T116', AUTO, 'Deselecting equipment removes it', 'logic', 'toggleEquipment on already-selected', 'length 0', PASS),
    row('T117', AUTO, 'updateCapacity changes only the matching item', 'logic', 'updateCapacity("eq-1","500")', 'eq-1.capacity "500", eq-2 unchanged', PASS),
    row('T118', AUTO, 'Changing plant type resets selectedEquipment', 'logic', 'Plant type picker onSelect', 'selectedEquipment = []', PASS),
    row('T119', AUTO, 'equipmentJson included in payload when items selected', 'types', 'selectedEquipment=[{...}], build payload', 'payload.equipmentJson defined, length 1', PASS),
    row('T120', AUTO, 'equipmentJson omitted when no equipment selected', 'types', 'selectedEquipment=[], build payload', 'payload.equipmentJson undefined', PASS),
    row('T121', AUTO, 'EquipmentItem.capacity is a string', 'types', 'Assert typeof capacity', 'string', PASS),
    row('T122', AUTO, 'sortOrder used to order available equipment', 'mappings list', 'Sort by sortOrder', 'sorted[0].sortOrder === 1', PASS),
    row('T123', AUTO, 'plant-equipment endpoint is Admin-only', 'API contracts', 'Assert /admin/masters/plant-equipment', 'Contains /admin/', PASS),
    row('T124', AUTO, 'Non-Admin gets empty equipment list (graceful)', 'API contracts', 'Empty plantEquipMappings → filter returns []', 'length 0', PASS),
    row('T125', AUTO, 'Equipment section hidden when no plant type selected', 'logic', 'plantTypeId="", check showEquipmentSection', 'false', PASS),

    // ── Fuel GASEOUS filter ──────────────────────────────────────────────────
    row('T126', AUTO, 'GASEOUS fuels excluded from industrial dropdown', 'fuel list', 'Filter group !== GASEOUS', '2 non-gaseous fuels remain', PASS),
    row('T127', AUTO, 'HSD (Liquid) passes the filter', 'fuel list', 'Find HSD after filter', 'Defined', PASS),
    row('T128', AUTO, 'LPG (GASEOUS) excluded from dropdown', 'fuel list', 'Find LPG after filter', 'Undefined', PASS),
    row('T129', AUTO, 'PNG (GASEOUS) excluded from dropdown', 'fuel list', 'Find PNG after filter', 'Undefined', PASS),
    row('T130', AUTO, 'Coal (Solid) passes the filter', 'fuel list', 'Find Coal after filter', 'Defined', PASS),

    // ── Manual: FAB and navigation ───────────────────────────────────────────
    row('M01', AND, 'FAB visible on Industrial Leads list screen', 'Logged in, any role', 'Open Industrial Leads', 'Green + FAB visible bottom-right', NR),
    row('M02', IOS, 'FAB visible on Industrial Leads list screen', 'Logged in, any role', 'Open Industrial Leads', 'Green + FAB visible bottom-right', NR),
    row('M03', AND, 'Tapping FAB opens New Industrial Lead screen', 'Industrial Leads open', 'Tap FAB', 'New Industrial Lead screen opens', NR),
    row('M04', IOS, 'Tapping FAB opens New Industrial Lead screen', 'Industrial Leads open', 'Tap FAB', 'New Industrial Lead screen opens', NR),
    row('M05', AND, 'Back navigation from create returns to list', 'On create screen', 'Tap back', 'Returns to Industrial Leads list', NR),
    row('M06', IOS, 'Back navigation from create returns to list (swipe)', 'On create screen', 'Edge swipe back', 'Returns to Industrial Leads list', NR),

    // ── Manual: Form sections ────────────────────────────────────────────────
    row('M07', BOTH, 'Company section visible with Company Name field', 'On create screen', 'Scroll to Company section', 'All company fields visible', NR),
    row('M08', BOTH, 'Company Name field marked as required (*)', 'On create screen', 'Inspect Company Name label', 'Shows red *', NR),
    row('M09', BOTH, 'State picker opens modal on tap', 'On create screen', 'Tap State field', 'State picker modal opens with India states', NR),
    row('M10', BOTH, 'State selection persists after modal close', 'State modal open', 'Select "Telangana", close', '"Telangana" shown in State field', NR),
    row('M11', BOTH, 'Source picker opens modal', 'On create screen', 'Tap Source field', 'Source options listed', NR),
    row('M12', BOTH, 'Plant & Fuel section visible', 'On create screen', 'Scroll to Plant & Fuel', 'Section with plant type, fuel, etc.', NR),
    row('M13', BOTH, 'Info banner shown for non-Admin (no plant/fuel data)', 'Logged in as MEMBER or MANAGER', 'Open create form', 'Info row: "Plant type and fuel dropdowns require Admin access"', NR),
    row('M14', BOTH, 'Plant type picker empty for non-Admin', 'Logged in as MEMBER', 'Tap Plant type', 'Picker opens but shows only "— None —"', NR),
    row('M15', AND, 'Plant type picker populated for Admin', 'Logged in as ADMIN', 'Tap Plant type', 'List of plant types from master', NR),
    row('M16', IOS, 'Plant type picker populated for Admin', 'Logged in as ADMIN', 'Tap Plant type', 'List of plant types from master', NR),
    row('M17', AND, 'Fuel picker populated for Admin', 'Logged in as ADMIN', 'Tap Current Fuel', 'List of fuels (name + unit)', NR),
    row('M18', IOS, 'Fuel picker populated for Admin', 'Logged in as ADMIN', 'Tap Current Fuel', 'List of fuels (name + unit)', NR),
    row('M19', BOTH, 'Selecting fuel auto-fills Daily Unit', 'Admin, fuel list loaded', 'Select HSD fuel', 'Unit field auto-fills "L"', NR),
    row('M20', BOTH, 'Plant mobility picker shows 3 options', 'On create screen', 'Tap Mobility', 'Fixed / Portable / Semi-portable', NR),
    row('M20a', AND, 'Equipment list appears after selecting plant type (Admin)', 'Logged in as ADMIN, plant type selected', 'Select a plant type', 'Equipment checkboxes appear', NR),
    row('M20b', IOS, 'Equipment list appears after selecting plant type (Admin)', 'Logged in as ADMIN, plant type selected', 'Select a plant type', 'Equipment checkboxes appear', NR),
    row('M20c', BOTH, 'No equipment section shown without plant type (Admin)', 'Logged in as ADMIN, no plant type', 'Open create form', 'Equipment section not visible', NR),
    row('M20d', BOTH, 'Tapping equipment checkbox selects it', 'Admin, equipment list visible', 'Tap Boiler', 'Check-square icon, capacity input appears', NR),
    row('M20e', BOTH, 'Capacity input accepts numeric text', 'Equipment selected', 'Enter 500 in capacity', 'Value shown in capacity input', NR),
    row('M20f', BOTH, 'Deselecting equipment removes capacity input', 'Equipment selected', 'Tap checked equipment again', 'Unchecked, capacity input disappears', NR),
    row('M20g', BOTH, 'Changing plant type clears selected equipment', 'Equipment selected', 'Change plant type to another', 'All equipment deselected', NR),
    row('M20h', BOTH, 'Non-Admin sees no equipment section', 'Logged in as MEMBER or MANAGER', 'Open create form', 'Equipment section not visible (no plant types loaded)', NR),
    row('M20i', BOTH, 'GASEOUS fuels not shown in Current Fuel dropdown', 'Admin, fuel list loaded', 'Open Current Fuel picker', 'LPG/PNG/CNG not in list', NR),

    // ── Manual: Numeric inputs ───────────────────────────────────────────────
    row('M21', BOTH, 'Daily Min field accepts numeric input', 'On create screen', 'Enter 50 in Daily Min', 'Numeric keyboard, value accepted', NR),
    row('M22', BOTH, 'Hours/Day out of range shows error', 'On create screen', 'Enter 25 in Hours/day, tap Save', 'Error: "Must be between 0 and 24"', NR),
    row('M23', BOTH, 'Working Days out of range shows error', 'On create screen', 'Enter 32 in Working Days, tap Save', 'Error: "Must be between 1 and 31"', NR),
    row('M24', BOTH, 'Negative fuel price shows error', 'On create screen', 'Enter -1 in Fuel price, tap Save', 'Error: "Must be a positive number"', NR),
    row('M25', BOTH, 'Invalid email shows error', 'On create screen', 'Enter "notanemail" in Email, tap Save', 'Error: invalid email message', NR),

    // ── Manual: Contact section ──────────────────────────────────────────────
    row('M26', BOTH, 'Primary Contact section visible', 'On create screen', 'Scroll to Contact section', 'Name, Designation, Phone, Email fields', NR),
    row('M27', BOTH, 'Contact name accepted as free text', 'On create screen', 'Enter "Ramesh Kumar"', 'Value shown in field', NR),
    row('M28', BOTH, 'Phone field uses phone keyboard', 'On create screen', 'Tap Phone field', 'Numeric/phone keyboard shown', NR),

    // ── Manual: Pipeline + Owner ─────────────────────────────────────────────
    row('M29', BOTH, 'Owner field pre-filled with current user name', 'On create screen', 'Inspect Assigned To field', 'Shows current user display name', NR),
    row('M30', AND, 'Admin sees owner picker with user list', 'Logged in as ADMIN, users loaded', 'Tap Assigned To', 'User list in picker', NR),
    row('M31', IOS, 'Admin sees owner picker with user list', 'Logged in as ADMIN, users loaded', 'Tap Assigned To', 'User list in picker', NR),
    row('M32', BOTH, 'Non-Admin sees read-only owner field', 'Logged in as MEMBER', 'Inspect Assigned To', 'Read-only display (no tap)', NR),

    // ── Manual: Submit ───────────────────────────────────────────────────────
    row('M33', BOTH, 'Submit without Company Name shows error', 'On create screen, empty form', 'Tap Save/Create Lead button', 'Error: "Company name is required"', NR),
    row('M34', AND, 'Valid form creates lead and navigates to detail', 'Logged in, backend running', 'Fill Company Name, tap Create Lead', 'Navigates to new lead detail screen', NR),
    row('M35', IOS, 'Valid form creates lead and navigates to detail', 'Logged in, backend running', 'Fill Company Name, tap Create Lead', 'Navigates to new lead detail screen', NR),
    row('M36', BOTH, 'Save button in header also submits form', 'On create screen, company name set', 'Tap Save in header', 'Same as Create Lead button', NR),
    row('M37', BOTH, 'API error shows error message, form preserved', 'Backend returns 4xx/5xx', 'Fill form, tap Create Lead', 'Error shown, company name still visible', NR),
    row('M38', BOTH, 'Second tap during submit has no effect', 'Submitting in progress', 'Tap Create Lead twice rapidly', 'Only one API call made', NR),
    row('M39', BOTH, 'Created lead appears in list on return', 'After creation, back to list', 'Navigate back to Industrial Leads', 'New lead visible in list', NR),

    // ── Manual: Keyboard / Layout ────────────────────────────────────────────
    row('M40', AND, 'Keyboard does not obscure fields (Android)', 'On create screen', 'Focus text input, keyboard appears', 'Form scrolls so field visible', NR),
    row('M41', IOS, 'Keyboard avoidance via padding (iOS)', 'On create screen', 'Focus text input, keyboard appears', 'Form shifts up, field visible', NR),
    row('M42', BOTH, 'All sections reachable by scrolling', 'On create screen', 'Scroll to bottom', 'Create Lead button visible', NR),
    row('M43', BOTH, 'Masters loading bar shown briefly for Admin', 'Logged in as ADMIN', 'Open create screen (slow network)', 'Loading bar visible then hidden', NR),
  ];

  let pass = 0, notRun = 0;

  rows.forEach((r, i) => {
    const rowNum = i + 2;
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
  const outPath = path.join(outDir, 'M09A_Industrial_Lead_Create_Testing.xlsx');
  await wb.xlsx.writeFile(outPath);
  console.log(`Generated: ${outPath}`);
  console.log(`Total: ${rows.length} rows (${pass} automated PASS, ${notRun} manual Not Run)`);
}

generate().catch(err => { console.error(err); process.exit(1); });
