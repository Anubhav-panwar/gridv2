// Grid V2 Mobile – Phase 1 Full Testing Sheet Generator
// Run: node scripts/gen-phase1-full-test.cjs

const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');
const fs = require('fs');

const OUT_DIR = path.join(__dirname, '..', 'docs', 'testing', 'mobile');
if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

const OUT_FILE = path.join(OUT_DIR, 'GGV2_Mobile_Phase1_Full_TestPlan.xlsx');

// ─── Colour palette ───────────────────────────────────────────────────────────
const C = {
  green:      '1B5E3F',
  greenLight: 'E8F5EF',
  greenMid:   'B2DFCF',
  gold:       'E8C94B',
  goldLight:  'FFFDE7',
  red:        'C8183A',
  redLight:   'FDECEA',
  orange:     'E65100',
  orangeLight:'FFF3E0',
  blue:       '1565C0',
  blueLight:  'E3F2FD',
  grey:       '37474F',
  greyLight:  'ECEFF1',
  white:      'FFFFFF',
  black:      '1A1A1A',
  headerBg:   '1B5E3F',
  headerFg:   'FFFFFF',
  subBg:      'E8F5EF',
  altRow:     'F7FBF9',
};

const wb = new ExcelJS.Workbook();
wb.creator = 'Grid V2 QA';
wb.created = new Date();

// ─── Helpers ──────────────────────────────────────────────────────────────────
function hex(color) { return { argb: 'FF' + color }; }

function styleHeader(row, bgColor, fgColor) {
  row.eachCell(cell => {
    cell.fill   = { type: 'pattern', pattern: 'solid', fgColor: hex(bgColor || C.headerBg) };
    cell.font   = { bold: true, color: hex(fgColor || C.headerFg), size: 10, name: 'Calibri' };
    cell.border = {
      top:    { style: 'thin', color: hex('CCCCCC') },
      bottom: { style: 'thin', color: hex('CCCCCC') },
      left:   { style: 'thin', color: hex('CCCCCC') },
      right:  { style: 'thin', color: hex('CCCCCC') },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
}

function styleDataRow(row, isAlt) {
  row.eachCell({ includeEmpty: true }, cell => {
    cell.fill   = { type: 'pattern', pattern: 'solid', fgColor: hex(isAlt ? C.altRow : C.white) };
    cell.font   = { size: 9.5, name: 'Calibri', color: hex(C.black) };
    cell.border = {
      top:    { style: 'hair', color: hex('DDDDDD') },
      bottom: { style: 'hair', color: hex('DDDDDD') },
      left:   { style: 'thin', color: hex('CCCCCC') },
      right:  { style: 'thin', color: hex('CCCCCC') },
    };
    cell.alignment = { vertical: 'top', wrapText: true };
  });
}

function priorityStyle(cell, p) {
  const map = {
    'P1 - Critical': { bg: C.red,    fg: C.white },
    'P2 - High':     { bg: C.orange, fg: C.white },
    'P3 - Medium':   { bg: C.gold,   fg: C.black },
    'P4 - Low':      { bg: C.greyLight, fg: C.grey },
  };
  const s = map[p];
  if (!s) return;
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: hex(s.bg) };
  cell.font = { bold: true, size: 9, name: 'Calibri', color: hex(s.fg) };
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
}

// Build a test-case sheet
function buildSheet(name, displayTitle, accentColor, testCases) {
  const ws = wb.addWorksheet(name, {
    properties: { tabColor: { argb: 'FF' + accentColor } },
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });

  // Column definitions
  ws.columns = [
    { key: 'id',       width: 12  },
    { key: 'pri',      width: 14  },
    { key: 'title',    width: 36  },
    { key: 'pre',      width: 32  },
    { key: 'steps',    width: 52  },
    { key: 'expected', width: 44  },
    { key: 'actual',   width: 32  },
    { key: 'status',   width: 13  },
    { key: 'tester',   width: 14  },
    { key: 'date',     width: 13  },
    { key: 'bug',      width: 20  },
  ];

  // Title row
  ws.mergeCells('A1:K1');
  const titleCell = ws.getCell('A1');
  titleCell.value = displayTitle;
  titleCell.fill  = { type: 'pattern', pattern: 'solid', fgColor: hex(accentColor) };
  titleCell.font  = { bold: true, size: 14, name: 'Calibri', color: hex(C.white) };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 30;

  // Info row
  ws.mergeCells('A2:K2');
  const infoCell = ws.getCell('A2');
  infoCell.value = `Project: Grid V2 Mobile  |  Phase: 1  |  App: React Native / Expo  |  API: https://gridv2api.clearenergy.ai/api/v1  |  Generated: ${new Date().toLocaleDateString('en-IN')}`;
  infoCell.fill  = { type: 'pattern', pattern: 'solid', fgColor: hex('F5F5F5') };
  infoCell.font  = { size: 9, name: 'Calibri', italic: true, color: hex('666666') };
  infoCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 18;

  // Column header row
  const headers = ['Test ID', 'Priority', 'Test Title', 'Pre-conditions', 'Test Steps', 'Expected Result', 'Actual Result', 'Status', 'Tester', 'Date Tested', 'Bug ID / Notes'];
  const hRow = ws.addRow(headers);
  styleHeader(hRow, accentColor, C.white);
  hRow.height = 22;

  // Data rows
  testCases.forEach((tc, i) => {
    const row = ws.addRow([
      tc.id,
      tc.priority,
      tc.title,
      tc.pre,
      tc.steps,
      tc.expected,
      '',       // actual result
      '',       // status
      '',       // tester
      '',       // date
      '',       // bug id
    ]);
    row.height = Math.max(60, Math.ceil((tc.steps.split('\n').length) * 14));
    styleDataRow(row, i % 2 === 1);

    // Priority colour pill
    priorityStyle(row.getCell('pri'), tc.priority);

    // ID cell accent
    const idCell = row.getCell('id');
    idCell.font = { bold: true, size: 9.5, name: 'Calibri', color: hex(accentColor) };

    // Status dropdown validation
    const statusCell = row.getCell('status');
    statusCell.dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"Pass,Fail,Blocked,Skip,In Progress"'],
    };
    statusCell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  // Freeze panes
  ws.views = [{ state: 'frozen', xSplit: 0, ySplit: 3, activeCell: 'A4' }];

  return ws;
}

// ─────────────────────────────────────────────────────────────────────────────
//  TEST CASES
// ─────────────────────────────────────────────────────────────────────────────

// ── 1. AUTH & SESSION ─────────────────────────────────────────────────────────
const authTests = [
  {
    id: 'AUTH-01', priority: 'P1 - Critical', title: 'Successful login with valid credentials',
    pre: 'App is on login screen. Valid test account exists.',
    steps: '1. Enter valid work email\n2. Enter valid password (≥8 chars)\n3. Tap "Sign in →" button\n4. Observe navigation',
    expected: 'User is navigated to /(app) Today screen. No error shown. Session cookie is set.',
  },
  {
    id: 'AUTH-02', priority: 'P1 - Critical', title: 'Login fails with wrong password',
    pre: 'App is on login screen.',
    steps: '1. Enter valid email\n2. Enter WRONG password\n3. Tap "Sign in →"\n4. Observe error display',
    expected: 'Red error box appears with server error message. User remains on login screen.',
  },
  {
    id: 'AUTH-03', priority: 'P1 - Critical', title: 'Login fails with unregistered email',
    pre: 'App is on login screen.',
    steps: '1. Enter unknown email\n2. Enter any password ≥8 chars\n3. Tap "Sign in →"\n4. Observe error display',
    expected: 'Error box shown with appropriate message. User stays on login screen.',
  },
  {
    id: 'AUTH-04', priority: 'P2 - High', title: 'Sign-in button disabled when email empty',
    pre: 'App is on login screen.',
    steps: '1. Leave email field blank\n2. Enter valid password\n3. Observe Sign-in button state',
    expected: 'Sign-in button is visually dimmed (opacity 0.45). Tap does nothing.',
  },
  {
    id: 'AUTH-05', priority: 'P2 - High', title: 'Sign-in button disabled when password < 8 chars',
    pre: 'App is on login screen.',
    steps: '1. Enter valid email\n2. Enter password with 7 characters\n3. Observe button and hint text',
    expected: 'Button is disabled. Hint text "Minimum 8 characters required." appears below password field.',
  },
  {
    id: 'AUTH-06', priority: 'P2 - High', title: 'Show/Hide password toggle works',
    pre: 'App is on login screen. Password entered.',
    steps: '1. Enter password\n2. Tap "Show" text\n3. Verify password visible\n4. Tap "Hide"\n5. Verify password masked',
    expected: 'Password toggles between visible text and masked (••••••••) on each tap.',
  },
  {
    id: 'AUTH-07', priority: 'P2 - High', title: 'Input focus glow animation on email field',
    pre: 'App is on login screen.',
    steps: '1. Tap email input field\n2. Observe border style\n3. Tap elsewhere to blur\n4. Observe border style',
    expected: 'Green glow border appears on focus. Returns to default border on blur.',
  },
  {
    id: 'AUTH-08', priority: 'P2 - High', title: 'Input focus glow animation on password field',
    pre: 'App is on login screen.',
    steps: '1. Tap password input field\n2. Observe border style\n3. Blur the field\n4. Observe border returns to normal',
    expected: 'Green focus glow on password field when focused.',
  },
  {
    id: 'AUTH-09', priority: 'P1 - Critical', title: 'Session persists after app restart / background',
    pre: 'User is logged in.',
    steps: '1. Navigate to home screen (app backgrounded)\n2. Wait 10 seconds\n3. Re-open the app',
    expected: 'App restores to /(app) Today screen without requiring re-login. CSRF token restored from SecureStore.',
  },
  {
    id: 'AUTH-10', priority: 'P1 - Critical', title: 'Auto-logout on 401 response',
    pre: 'User is logged in. Backend session invalidated externally.',
    steps: '1. Invalidate session on server (or wait for expiry)\n2. Trigger any API call in the app (e.g., pull-to-refresh)\n3. Observe app behaviour',
    expected: 'App automatically navigates to login screen. Auth store is cleared.',
  },
  {
    id: 'AUTH-11', priority: 'P1 - Critical', title: 'Logout from profile screen',
    pre: 'User is logged in and on the app.',
    steps: '1. Navigate to Profile / Settings\n2. Tap "Logout" or "Sign Out"\n3. Confirm if prompted\n4. Observe navigation',
    expected: 'User is logged out and redirected to login screen. Session cookie and CSRF token are cleared.',
  },
  {
    id: 'AUTH-12', priority: 'P2 - High', title: 'Forgot password - request reset email',
    pre: 'App is on login screen.',
    steps: '1. Tap "Forgot password?" link\n2. Enter registered email on forgot-password screen\n3. Tap submit\n4. Observe confirmation',
    expected: 'Success message shown. Reset email sent. User can navigate back to login.',
  },
  {
    id: 'AUTH-13', priority: 'P2 - High', title: 'Password reset with token',
    pre: 'User has a valid reset token from email.',
    steps: '1. Go to forgot-password screen\n2. Enter token and new password\n3. Submit\n4. Try logging in with new password',
    expected: 'Password changed successfully. Login with new password works.',
  },
  {
    id: 'AUTH-14', priority: 'P2 - High', title: 'Change password from profile',
    pre: 'User is logged in.',
    steps: '1. Navigate to Profile → Change Password\n2. Enter current password\n3. Enter new password (confirmed)\n4. Submit',
    expected: 'Success confirmation. Session cleared (requires re-login with new password).',
  },
  {
    id: 'AUTH-15', priority: 'P3 - Medium', title: 'View active sessions list',
    pre: 'User is logged in.',
    steps: '1. Go to Profile → Active Sessions\n2. Observe list of sessions\n3. Check session details (device, time)',
    expected: 'List of active sessions displayed. Current session marked.',
  },
  {
    id: 'AUTH-16', priority: 'P3 - Medium', title: 'Revoke another session',
    pre: 'User has multiple active sessions.',
    steps: '1. Go to Profile → Active Sessions\n2. Find a session other than current\n3. Tap Revoke / Delete\n4. Confirm action',
    expected: 'Session removed from list. That device/session is logged out.',
  },
  {
    id: 'AUTH-17', priority: 'P2 - High', title: 'Login screen entrance animations play',
    pre: 'App is on login screen (freshly opened).',
    steps: '1. Open the app to login screen\n2. Observe logo area\n3. Observe form area',
    expected: 'Logo card fades in + scales from 0.88 to 1 (spring). Form slides up from below with 260ms delay. Both are smooth.',
  },
  {
    id: 'AUTH-18', priority: 'P2 - High', title: 'Sign-in button press animation',
    pre: 'App is on login screen. Valid credentials entered.',
    steps: '1. Long-press the Sign-in button (hold finger down)\n2. Observe button scale\n3. Release finger',
    expected: 'Button scales down to ~0.96 on press-in, springs back to 1.0 on release.',
  },
  {
    id: 'AUTH-19', priority: 'P3 - Medium', title: 'Green accent bar visible at top',
    pre: 'App is on login screen.',
    steps: '1. Open login screen\n2. Inspect top of screen (above logo area)',
    expected: '4px green (#1B5E3F) accent bar is visible at the very top of the screen.',
  },
  {
    id: 'AUTH-20', priority: 'P3 - Medium', title: 'Explore V101 and Dev Preview at bottom',
    pre: 'App is on login screen.',
    steps: '1. Scroll to bottom of login screen\n2. Check position of "Explore V101 screens" button\n3. In DEV mode: check preview section below it',
    expected: '"Explore V101 screens" button is at the bottom. DEV section below it. NOT between form and sign-in button.',
  },
  {
    id: 'AUTH-21', priority: 'P3 - Medium', title: 'Unauthenticated deep link redirects to login',
    pre: 'User is logged out.',
    steps: '1. Try to navigate directly to /(app)/leads or any protected screen',
    expected: 'App redirects to /(auth)/login screen. After login, user lands on the intended screen.',
  },
];

// ── 2. TODAY SCREEN ───────────────────────────────────────────────────────────
const todayTests = [
  {
    id: 'TODAY-01', priority: 'P1 - Critical', title: 'Today screen loads from live API',
    pre: 'User is logged in. Network is available.',
    steps: '1. Navigate to Today tab\n2. Observe loading state\n3. Observe data populated',
    expected: 'Today screen loads data from /today endpoint. Greeting, week strip, hero subtitle, and inbox all populate.',
  },
  {
    id: 'TODAY-02', priority: 'P1 - Critical', title: 'Greeting changes based on time of day (IST)',
    pre: 'User is logged in. Check at different times.',
    steps: '1. Open app before 12pm IST → note greeting\n2. Open between 12-5pm IST → note greeting\n3. Open after 5pm IST → note greeting',
    expected: '"Good morning" before noon, "Good afternoon" 12–17h, "Good evening" after 17h (IST).',
  },
  {
    id: 'TODAY-03', priority: 'P2 - High', title: 'Week strip shows current week correctly',
    pre: 'User is logged in.',
    steps: '1. Open Today screen\n2. Observe the week strip at top\n3. Check today\'s date is highlighted\n4. Check day labels are correct',
    expected: 'Week strip shows M-S for current week. Today\'s date highlighted in green. Dots visible for days with activity.',
  },
  {
    id: 'TODAY-04', priority: 'P2 - High', title: 'Own attendance row displayed',
    pre: 'User is logged in and has attendance data.',
    steps: '1. Open Today screen\n2. Find own attendance in hero area or summary',
    expected: 'Own check-in status visible (Present / Absent / On Leave). Time shown if checked in.',
  },
  {
    id: 'TODAY-05', priority: 'P2 - High', title: 'Needs You inbox items appear',
    pre: 'User has pending leave/attendance/announcements.',
    steps: '1. Open Today screen\n2. Scroll to Needs You / Inbox section\n3. Tap an item',
    expected: 'Inbox items (leaves, attendance flags, announcements, notifications) listed. Tapping navigates to relevant detail.',
  },
  {
    id: 'TODAY-06', priority: 'P2 - High', title: 'Team attendance breakdown visible',
    pre: 'User is manager or admin with team data.',
    steps: '1. Open Today screen\n2. Scroll to team attendance section\n3. Check breakdown (present/absent/leave counts)',
    expected: 'Team attendance grouped and displayed. Count of present/absent/leave members shown.',
  },
  {
    id: 'TODAY-07', priority: 'P2 - High', title: 'By-the-hour tab: tasks load',
    pre: 'User is logged in. Tasks exist for today.',
    steps: '1. Open Today screen\n2. Switch to "By the hour" / task timeline tab\n3. Observe tasks listed',
    expected: 'Tasks fetched from /tasks endpoint grouped by hour of the day. Tasks shown with due time.',
  },
  {
    id: 'TODAY-08', priority: 'P2 - High', title: 'By-the-hour tab: visits load',
    pre: 'User has visits scheduled today.',
    steps: '1. Open Today screen → By the hour tab\n2. Observe visit items in timeline',
    expected: 'Visits from /visits endpoint appear in the hourly timeline alongside tasks.',
  },
  {
    id: 'TODAY-09', priority: 'P2 - High', title: 'Pull-to-refresh reloads data',
    pre: 'User is on Today screen.',
    steps: '1. Pull down from top of Today screen\n2. Release to trigger refresh\n3. Observe loading indicator\n4. Observe data updates',
    expected: 'Refresh spinner appears. /today API called again. Data updates on completion.',
  },
  {
    id: 'TODAY-10', priority: 'P3 - Medium', title: 'Empty state when no inbox items',
    pre: 'User has no pending items.',
    steps: '1. Open Today screen\n2. Check inbox / Needs You section when empty',
    expected: 'Appropriate empty state message shown. No crash or blank white box.',
  },
  {
    id: 'TODAY-11', priority: 'P3 - Medium', title: 'Navigate from task to task detail',
    pre: 'Tasks are visible in today\'s timeline.',
    steps: '1. Tap a task item in the By-the-hour tab\n2. Observe navigation',
    expected: 'Navigates to task detail screen. Back navigation returns to Today.',
  },
];

// ── 3. DASHBOARD ──────────────────────────────────────────────────────────────
const dashTests = [
  {
    id: 'DASH-01', priority: 'P1 - Critical', title: 'Dashboard loads with default period',
    pre: 'User is logged in.',
    steps: '1. Navigate to Dashboard tab\n2. Observe loading state\n3. Observe KPI tiles and charts',
    expected: 'Dashboard loads from /dashboard endpoint. KPI 2×2 grid, funnel chart, and team leaderboard all render.',
  },
  {
    id: 'DASH-02', priority: 'P2 - High', title: 'Period chip filter changes data',
    pre: 'Dashboard is loaded.',
    steps: '1. Note current KPI values\n2. Tap "Month" period chip\n3. Observe data change\n4. Tap "Quarter"\n5. Observe data change',
    expected: 'Each period chip (Week/Month/Quarter/Year) triggers /dashboard?range=X API call. KPI values update accordingly.',
  },
  {
    id: 'DASH-03', priority: 'P2 - High', title: 'KPI tiles display correct data',
    pre: 'Dashboard is loaded.',
    steps: '1. Check Open Leads tile\n2. Check High Priority tile\n3. Check Follow-ups Due tile\n4. Check Pipeline Value tile',
    expected: 'All 4 KPI tiles show values. Pipeline value formatted as ₹X Cr/L. Numbers match what server returns.',
  },
  {
    id: 'DASH-04', priority: 'P2 - High', title: 'Funnel/pipeline chart renders',
    pre: 'Dashboard is loaded with data.',
    steps: '1. Scroll to pipeline funnel chart section\n2. Observe chart stages\n3. Observe stage counts',
    expected: 'Funnel chart displays lead stages (New→Qualified→Proposal→Won etc.) with counts at each stage.',
  },
  {
    id: 'DASH-05', priority: 'P2 - High', title: 'Team leaderboard sorted correctly',
    pre: 'Dashboard is loaded with team data.',
    steps: '1. Scroll to team leaderboard section\n2. Check order of engineers\n3. Verify top performer is first',
    expected: 'Team members sorted by performance metric (leads closed / pipeline). Rankings display correctly.',
  },
  {
    id: 'DASH-06', priority: 'P2 - High', title: 'Pull-to-refresh reloads dashboard',
    pre: 'Dashboard is loaded.',
    steps: '1. Pull down from top of dashboard\n2. Release to refresh\n3. Observe data reload',
    expected: 'Dashboard API called again. All sections reload with fresh data.',
  },
  {
    id: 'DASH-07', priority: 'P3 - Medium', title: 'Navigate to leads from KPI tile tap',
    pre: 'Dashboard is loaded.',
    steps: '1. Tap on a KPI tile (e.g., Open Leads)\n2. Observe navigation',
    expected: 'Navigates to Leads list screen with appropriate filter pre-applied.',
  },
  {
    id: 'DASH-08', priority: 'P3 - Medium', title: 'Empty state when no data for period',
    pre: 'Selected period has no lead data.',
    steps: '1. Select a period with no data\n2. Observe KPI tiles and chart',
    expected: 'KPI tiles show 0 / "—". Chart shows empty state. No crash.',
  },
];

// ── 4. LEADS LIST ─────────────────────────────────────────────────────────────
const leadsListTests = [
  {
    id: 'LLEADS-01', priority: 'P1 - Critical', title: 'Industrial leads list loads',
    pre: 'User is logged in.',
    steps: '1. Navigate to Leads → Industrial tab\n2. Observe loading state\n3. Observe list',
    expected: 'List of industrial leads fetched from /leads?segment=industrial. Cards show lead name, status, company.',
  },
  {
    id: 'LLEADS-02', priority: 'P1 - Critical', title: 'Retail leads list loads',
    pre: 'User is logged in.',
    steps: '1. Navigate to Leads → Retail tab\n2. Observe list',
    expected: 'Retail leads loaded. Each card shows relevant retail fields.',
  },
  {
    id: 'LLEADS-03', priority: 'P1 - Critical', title: 'TEaaS leads list loads',
    pre: 'User is logged in.',
    steps: '1. Navigate to Leads → TEaaS tab\n2. Observe list',
    expected: 'TEaaS leads loaded correctly.',
  },
  {
    id: 'LLEADS-04', priority: 'P2 - High', title: 'Filter leads by status',
    pre: 'Leads list is loaded.',
    steps: '1. Open filter panel\n2. Select a status (e.g., "Qualified")\n3. Apply filter\n4. Observe filtered results',
    expected: 'Only leads with selected status shown. API called with status query param.',
  },
  {
    id: 'LLEADS-05', priority: 'P2 - High', title: 'Filter leads by assigned user',
    pre: 'Leads list is loaded with multiple assignees.',
    steps: '1. Open filter panel\n2. Select an assignee\n3. Apply filter',
    expected: 'Only leads assigned to selected user shown.',
  },
  {
    id: 'LLEADS-06', priority: 'P2 - High', title: 'Sort leads by created date',
    pre: 'Leads list is loaded.',
    steps: '1. Open sort options\n2. Select "Newest first"\n3. Observe order\n4. Select "Oldest first"\n5. Observe order',
    expected: 'Lead list reorders per selected sort. API called with sortBy=createdAt&sortOrder=desc/asc.',
  },
  {
    id: 'LLEADS-07', priority: 'P2 - High', title: 'Infinite scroll / pagination loads more',
    pre: 'Leads list has more than one page of results.',
    steps: '1. Scroll to bottom of leads list\n2. Observe loading indicator\n3. Observe more leads appended',
    expected: 'Next page fetched automatically. Total count in header remains correct.',
  },
  {
    id: 'LLEADS-08', priority: 'P2 - High', title: 'Pull-to-refresh reloads leads',
    pre: 'Leads list is loaded.',
    steps: '1. Pull down from top of list\n2. Release to refresh',
    expected: 'List resets to page 1. Fresh data loaded from API.',
  },
  {
    id: 'LLEADS-09', priority: 'P3 - Medium', title: 'Empty state when no leads',
    pre: 'No leads match the current filter.',
    steps: '1. Apply filter that returns no results\n2. Observe list area',
    expected: 'Empty state illustration/message shown. "No leads found" or similar. No crash.',
  },
  {
    id: 'LLEADS-10', priority: 'P2 - High', title: 'Navigate to lead detail on tap',
    pre: 'Leads list is loaded.',
    steps: '1. Tap any lead card\n2. Observe navigation to detail screen',
    expected: 'Lead detail screen opens with correct lead ID. Back button returns to list.',
  },
  {
    id: 'LLEADS-11', priority: 'P2 - High', title: 'Lead summary / KPI bar visible',
    pre: 'Leads list is loaded.',
    steps: '1. Check top of leads screen for summary stats\n2. Verify counts match list',
    expected: 'Summary bar shows total, open, high-priority counts. getLeadSummary() data displayed.',
  },
  {
    id: 'LLEADS-12', priority: 'P2 - High', title: 'Check duplicate before creating lead',
    pre: 'On create lead screen. A duplicate lead exists.',
    steps: '1. Enter mobile number or email of existing lead\n2. Observe duplicate check trigger\n3. Observe warning',
    expected: 'Duplicate warning appears with link to existing lead. User can proceed or cancel.',
  },
];

// ── 5. LEADS CREATE ───────────────────────────────────────────────────────────
const leadsCreateTests = [
  {
    id: 'LCREATE-01', priority: 'P1 - Critical', title: 'Create Industrial lead successfully',
    pre: 'User has create-lead permission.',
    steps: '1. Tap "+" / New Lead on Industrial list\n2. Fill all required fields\n3. Tap Submit\n4. Observe result',
    expected: 'Lead created via POST /leads. Navigated to new lead detail. Success message shown.',
  },
  {
    id: 'LCREATE-02', priority: 'P1 - Critical', title: 'Create Retail lead successfully',
    pre: 'User has create-lead permission.',
    steps: '1. Tap New Lead on Retail list\n2. Fill required fields\n3. Submit',
    expected: 'Retail lead created. Navigated to detail screen.',
  },
  {
    id: 'LCREATE-03', priority: 'P1 - Critical', title: 'Create TEaaS lead successfully',
    pre: 'User has create-lead permission.',
    steps: '1. Tap New Lead on TEaaS list\n2. Fill required fields\n3. Submit',
    expected: 'TEaaS lead created. Navigated to detail screen.',
  },
  {
    id: 'LCREATE-04', priority: 'P2 - High', title: 'Form validation: required fields blocked',
    pre: 'On create lead screen.',
    steps: '1. Leave required fields blank\n2. Tap Submit\n3. Observe validation messages',
    expected: 'Each required field shows an inline error. Form does not submit.',
  },
  {
    id: 'LCREATE-05', priority: 'P2 - High', title: 'Form options dropdown loads correctly',
    pre: 'On create lead screen.',
    steps: '1. Tap a dropdown field (e.g., Stage, Source, Assigned To)\n2. Observe options\n3. Select one',
    expected: 'Options fetched from /leads/form-options. All valid options listed. Selection applies.',
  },
  {
    id: 'LCREATE-06', priority: 'P2 - High', title: 'Estimate preview before submit',
    pre: 'On create lead screen. Capacity/load data entered.',
    steps: '1. Enter capacity and system details\n2. Tap "Preview Estimate"\n3. Observe preview screen',
    expected: 'Estimate preview fetched from POST /leads/estimate-preview. Financial summary displayed.',
  },
  {
    id: 'LCREATE-07', priority: 'P2 - High', title: 'Site location can be set on create',
    pre: 'On create lead form.',
    steps: '1. Tap site location field\n2. Enter or pin a location\n3. Save location\n4. Submit form',
    expected: 'Site location coordinates stored. Visible on lead detail after creation.',
  },
  {
    id: 'LCREATE-08', priority: 'P3 - Medium', title: 'Cancel create navigates back',
    pre: 'On create lead screen. Partially filled.',
    steps: '1. Fill some fields\n2. Tap Cancel or back button\n3. Confirm discard if prompted',
    expected: 'Returns to leads list. No partial lead created.',
  },
];

// ── 6. LEADS DETAIL ───────────────────────────────────────────────────────────
const leadsDetailTests = [
  {
    id: 'LDETAIL-01', priority: 'P1 - Critical', title: 'Lead detail screen loads all data',
    pre: 'A lead exists. Navigate to its detail.',
    steps: '1. Tap a lead from the list\n2. Observe all sections loading',
    expected: 'GET /leads/:id returns and populates header, company info, all field groups.',
  },
  {
    id: 'LDETAIL-02', priority: 'P2 - High', title: 'Edit lead and save changes',
    pre: 'On lead detail screen.',
    steps: '1. Tap Edit\n2. Modify a field (e.g., company name)\n3. Save\n4. Verify field updated',
    expected: 'PATCH /leads/:id sent. Updated value reflected immediately on detail screen.',
  },
  {
    id: 'LDETAIL-03', priority: 'P2 - High', title: 'Update lead stage',
    pre: 'On lead detail screen.',
    steps: '1. Find stage field or stage action button\n2. Select new stage\n3. Confirm\n4. Verify stage chip updated',
    expected: 'PATCH /leads/:id/stage called. Stage badge updated on screen.',
  },
  {
    id: 'LDETAIL-04', priority: 'P2 - High', title: 'Update lead owner / assignee',
    pre: 'On lead detail screen. User has permission.',
    steps: '1. Tap owner field\n2. Search for or select a team member\n3. Confirm change',
    expected: 'PATCH /leads/:id/owner called. Owner name updated on detail screen.',
  },
  {
    id: 'LDETAIL-05', priority: 'P2 - High', title: 'Set follow-up date',
    pre: 'On lead detail screen.',
    steps: '1. Tap follow-up date field\n2. Select a future date\n3. Save',
    expected: 'PATCH /leads/:id/follow-up called. Date shown on lead detail.',
  },
  {
    id: 'LDETAIL-06', priority: 'P2 - High', title: 'Timeline tab loads activity history',
    pre: 'On lead detail. Lead has activity.',
    steps: '1. Switch to Timeline tab\n2. Observe activity items\n3. Check dates and descriptions',
    expected: 'GET /leads/:id/timeline called. Stage changes, notes, comments shown chronologically.',
  },
  {
    id: 'LDETAIL-07', priority: 'P2 - High', title: 'Create follow-up entry',
    pre: 'On lead detail → Follow-ups section.',
    steps: '1. Tap "Add Follow-up"\n2. Enter notes and date\n3. Submit',
    expected: 'POST /leads/:id/follow-ups called. New entry appears in follow-ups list.',
  },
  {
    id: 'LDETAIL-08', priority: 'P2 - High', title: 'Create contact log',
    pre: 'On lead detail → Contact Logs section.',
    steps: '1. Tap "Log Contact"\n2. Select type (call/visit/email)\n3. Enter notes\n4. Submit',
    expected: 'POST /leads/:id/contact-logs called. Log entry appears in list with timestamp.',
  },
  {
    id: 'LDETAIL-09', priority: 'P2 - High', title: 'Tasks tab: view lead tasks',
    pre: 'Lead has associated tasks.',
    steps: '1. Switch to Tasks tab on lead detail\n2. Observe task list',
    expected: 'GET /leads/:id/tasks called. Tasks listed with status, assignee, due date.',
  },
  {
    id: 'LDETAIL-10', priority: 'P2 - High', title: 'Estimate tab: view financial estimate',
    pre: 'Lead has an estimate.',
    steps: '1. Switch to Estimate tab\n2. Observe financial data',
    expected: 'GET /leads/:id/estimate called. System size, financial projections, savings shown.',
  },
  {
    id: 'LDETAIL-11', priority: 'P2 - High', title: 'Score tab: view lead score',
    pre: 'On lead detail screen.',
    steps: '1. Switch to Score tab\n2. Observe score breakdown',
    expected: 'GET /leads/:id/score called. Score value and factors displayed.',
  },
  {
    id: 'LDETAIL-12', priority: 'P2 - High', title: 'Comments tab: list and add comment',
    pre: 'On lead detail → Comments tab.',
    steps: '1. View existing comments\n2. Type a new comment\n3. Submit\n4. Verify comment appears',
    expected: 'GET /comments?entityType=leads&entityId=X loads comments. POST /comments creates new one. Comment appears instantly.',
  },
  {
    id: 'LDETAIL-13', priority: 'P2 - High', title: 'React to a comment',
    pre: 'Comments tab with existing comments.',
    steps: '1. Long-press or tap emoji on a comment\n2. Select a reaction\n3. Verify reaction count',
    expected: 'POST /comments/:id/reactions called. Reaction count updates on comment.',
  },
  {
    id: 'LDETAIL-14', priority: 'P2 - High', title: 'Remove comment reaction',
    pre: 'Comment has a reaction from current user.',
    steps: '1. Tap existing reaction to remove it\n2. Observe reaction count',
    expected: 'DELETE /comments/:id/reactions/:code called. Reaction removed from comment.',
  },
  {
    id: 'LDETAIL-15', priority: 'P2 - High', title: 'Create reminder for lead',
    pre: 'On lead detail screen.',
    steps: '1. Tap "Add Reminder" or bell icon\n2. Select date/time and message\n3. Submit',
    expected: 'POST /reminders called with entityType=leads. Reminder listed under lead.',
  },
  {
    id: 'LDETAIL-16', priority: 'P2 - High', title: 'View visits linked to lead',
    pre: 'Lead has associated visits.',
    steps: '1. Find Visits section on lead detail\n2. Observe visit cards',
    expected: 'GET /visits?leadId=X called. Visits shown with date, engineer, and outcome.',
  },
  {
    id: 'LDETAIL-17', priority: 'P2 - High', title: 'Delete lead',
    pre: 'User has delete permission on the lead.',
    steps: '1. Find delete option (3-dot menu or swipe)\n2. Confirm deletion\n3. Observe navigation',
    expected: 'DELETE /leads/:id called. Lead removed. Navigated back to list. Lead no longer appears.',
  },
  {
    id: 'LDETAIL-18', priority: 'P3 - Medium', title: 'Update site location on existing lead',
    pre: 'On lead detail screen.',
    steps: '1. Tap site location field\n2. Update coordinates / address\n3. Save',
    expected: 'PUT /leads/:id/site-location called. Updated location shown on detail.',
  },
];

// ── 7. TASKS ──────────────────────────────────────────────────────────────────
const tasksTests = [
  {
    id: 'TASK-01', priority: 'P1 - Critical', title: 'Tasks list loads from API',
    pre: 'User is logged in.',
    steps: '1. Navigate to Tasks screen\n2. Observe loading and data',
    expected: 'Tasks fetched from /tasks. List shows task title, assignee, due date, status.',
  },
  {
    id: 'TASK-02', priority: 'P2 - High', title: 'Task summary stats displayed',
    pre: 'Tasks screen is loaded.',
    steps: '1. Check top of tasks screen for summary\n2. Verify counts (pending/completed/overdue)',
    expected: 'getTaskSummary() data shown at top — total, pending, overdue counts.',
  },
  {
    id: 'TASK-03', priority: 'P2 - High', title: 'Create a new task',
    pre: 'User has task creation permission.',
    steps: '1. Tap "+" / New Task\n2. Fill title, assignee, due date\n3. Submit',
    expected: 'POST /tasks called. Task appears in list immediately.',
  },
  {
    id: 'TASK-04', priority: 'P2 - High', title: 'Task detail screen loads',
    pre: 'Tasks list is loaded.',
    steps: '1. Tap any task\n2. Observe detail screen',
    expected: 'GET /tasks/:id called. Full task detail shown (description, assignees, due date, status history).',
  },
  {
    id: 'TASK-05', priority: 'P1 - Critical', title: 'Mark task as complete',
    pre: 'An incomplete task exists.',
    steps: '1. Find an open task\n2. Tap complete checkbox or button\n3. Observe status change',
    expected: 'POST /tasks/:id/complete called. Task marked complete. Status badge updates.',
  },
  {
    id: 'TASK-06', priority: 'P2 - High', title: 'Update task status',
    pre: 'Task detail is open.',
    steps: '1. Tap status field\n2. Select new status\n3. Save',
    expected: 'PATCH /tasks/:id/status called. Status badge updated on detail and list.',
  },
  {
    id: 'TASK-07', priority: 'P2 - High', title: 'Update task assignees',
    pre: 'Task detail is open.',
    steps: '1. Tap assignees field\n2. Add or remove an assignee\n3. Save',
    expected: 'PATCH /tasks/:id/assignees called. Assignee chips update on task.',
  },
  {
    id: 'TASK-08', priority: 'P2 - High', title: 'Update task due date',
    pre: 'Task detail is open.',
    steps: '1. Tap due date field\n2. Pick a new date\n3. Confirm',
    expected: 'PATCH /tasks/:id/dueDate called. New due date shown on task.',
  },
  {
    id: 'TASK-09', priority: 'P2 - High', title: 'Delete task',
    pre: 'Task exists.',
    steps: '1. Find delete option on task\n2. Confirm deletion',
    expected: 'DELETE /tasks/:id called. Task removed from list.',
  },
  {
    id: 'TASK-10', priority: 'P3 - Medium', title: 'Cross-lead follow-ups section',
    pre: 'Tasks screen is loaded.',
    steps: '1. Find cross-lead follow-ups section or tab\n2. Observe items',
    expected: 'listCrossLeadFollowUps() fetches follow-ups across all leads. Items listed with lead context.',
  },
  {
    id: 'TASK-11', priority: 'P2 - High', title: 'Filter tasks by status',
    pre: 'Tasks list is loaded.',
    steps: '1. Apply "Pending" filter\n2. Observe list\n3. Apply "Overdue" filter',
    expected: 'Each filter triggers API call with correct status param. Results match.',
  },
];

// ── 8. NOTIFICATIONS ──────────────────────────────────────────────────────────
const notifTests = [
  {
    id: 'NOTIF-01', priority: 'P1 - Critical', title: 'Notifications list loads from API',
    pre: 'User is logged in.',
    steps: '1. Navigate to Notifications screen\n2. Observe list load',
    expected: 'GET /notifications?page=1&pageSize=200 called. Notifications filtered to current user\'s recipient IDs.',
  },
  {
    id: 'NOTIF-02', priority: 'P2 - High', title: 'Unread notifications highlighted',
    pre: 'Some notifications are unread.',
    steps: '1. Open notifications list\n2. Observe unread vs read items',
    expected: 'Unread notifications visually distinct (bold title / accent dot). readAt is null for unread.',
  },
  {
    id: 'NOTIF-03', priority: 'P2 - High', title: 'Mark single notification as read',
    pre: 'An unread notification exists.',
    steps: '1. Tap an unread notification\n2. Observe read status change',
    expected: 'POST /notifications/:id/read called. Notification marked read. Visual indicator removed.',
  },
  {
    id: 'NOTIF-04', priority: 'P2 - High', title: 'Mark all notifications as read',
    pre: 'Multiple unread notifications exist.',
    steps: '1. Tap "Mark all read" button\n2. Observe list',
    expected: 'All unread notifications hit /notifications/:id/read in parallel. All items show as read.',
  },
  {
    id: 'NOTIF-05', priority: 'P2 - High', title: 'Navigate to entity from notification',
    pre: 'Notification linked to a lead or task.',
    steps: '1. Tap a notification with entityType=leads\n2. Observe navigation',
    expected: 'Navigates to corresponding lead detail screen.',
  },
  {
    id: 'NOTIF-06', priority: 'P2 - High', title: 'Notification settings page loads',
    pre: 'User is logged in.',
    steps: '1. Navigate to notification settings\n2. Observe settings loaded',
    expected: 'GET /settings/notifications called. Events list, quiet hours, digest settings shown.',
  },
  {
    id: 'NOTIF-07', priority: 'P2 - High', title: 'Update notification settings',
    pre: 'Notification settings page is open.',
    steps: '1. Toggle an event on/off\n2. Set quiet hours\n3. Save',
    expected: 'PUT /settings/notifications called with updated payload including version. Settings saved.',
  },
  {
    id: 'NOTIF-08', priority: 'P3 - Medium', title: 'Empty state when no notifications',
    pre: 'User has no notifications.',
    steps: '1. Open notifications screen with no data\n2. Observe empty state',
    expected: 'Empty state message shown. No crash.',
  },
];

// ── 9. SEARCH ─────────────────────────────────────────────────────────────────
const searchTests = [
  {
    id: 'SEARCH-01', priority: 'P1 - Critical', title: 'Global search returns results',
    pre: 'User is logged in. Data exists.',
    steps: '1. Navigate to Search tab\n2. Type a known lead or company name\n3. Observe results',
    expected: 'GET /search?q=X&page=1&pageSize=50 called. Results grouped by kind (lead/employee/etc.).',
  },
  {
    id: 'SEARCH-02', priority: 'P2 - High', title: 'Search returns no results',
    pre: 'User is on search screen.',
    steps: '1. Type a nonsense query\n2. Observe results',
    expected: '"No results found" state displayed. No crash.',
  },
  {
    id: 'SEARCH-03', priority: 'P2 - High', title: 'Search for lead by company name',
    pre: 'Leads exist with company names.',
    steps: '1. Type a company name in search\n2. Observe results',
    expected: 'Matching leads appear in results with kind=lead.',
  },
  {
    id: 'SEARCH-04', priority: 'P2 - High', title: 'Search for employee',
    pre: 'Employees exist.',
    steps: '1. Type an employee name\n2. Observe results',
    expected: 'Employee records appear with kind=employee.',
  },
  {
    id: 'SEARCH-05', priority: 'P2 - High', title: 'Navigate to lead from search result',
    pre: 'Search results are showing leads.',
    steps: '1. Tap a lead search result\n2. Observe navigation',
    expected: 'Navigated to lead detail screen. Back returns to search.',
  },
  {
    id: 'SEARCH-06', priority: 'P3 - Medium', title: 'Search pagination loads more',
    pre: 'Search returns more than 50 results.',
    steps: '1. Scroll to bottom of search results\n2. Observe more loading',
    expected: 'Next page fetched. More results appended to list.',
  },
];

// ── 10. FILES & TRASH ─────────────────────────────────────────────────────────
const filesTests = [
  {
    id: 'FILES-01', priority: 'P2 - High', title: 'Upload file attachment',
    pre: 'On a screen that supports file attachment.',
    steps: '1. Tap attach file button\n2. Select a file (image/PDF)\n3. Observe upload progress\n4. Observe success',
    expected: 'POST /files (multipart form) called. File ID returned. File appears in attachment list.',
  },
  {
    id: 'FILES-02', priority: 'P2 - High', title: 'Get file info and download URL',
    pre: 'A file attachment exists.',
    steps: '1. Tap a file attachment\n2. Observe file info loaded\n3. Tap download/open',
    expected: 'GET /files/:id called. downloadUrl fetched and used to open/preview file.',
  },
  {
    id: 'FILES-03', priority: 'P2 - High', title: 'Delete file moves to trash',
    pre: 'A file attachment exists.',
    steps: '1. Find delete option on file\n2. Confirm deletion\n3. Check trash',
    expected: 'DELETE /files/:id called. File removed from attachment list. Appears in trash.',
  },
  {
    id: 'FILES-04', priority: 'P2 - High', title: 'Trash list loads for a kind',
    pre: 'Some items have been deleted.',
    steps: '1. Navigate to trash section\n2. Select kind (leads/tasks)\n3. Observe list',
    expected: 'GET /trash?kind=X&page=1&pageSize=50 called. Deleted items listed with deletedAt date.',
  },
  {
    id: 'FILES-05', priority: 'P2 - High', title: 'Restore item from trash',
    pre: 'An item is in the trash.',
    steps: '1. Find item in trash\n2. Tap Restore\n3. Confirm\n4. Check original list',
    expected: 'POST /trash/:id/restore called. Item restored to original list. Removed from trash.',
  },
  {
    id: 'FILES-06', priority: 'P2 - High', title: 'Permanently delete from trash',
    pre: 'An item is in the trash.',
    steps: '1. Find item in trash\n2. Tap Permanently Delete\n3. Confirm',
    expected: 'DELETE /trash/:id called. Item no longer in trash or original list.',
  },
  {
    id: 'FILES-07', priority: 'P3 - Medium', title: 'Trash pagination works',
    pre: 'Trash has multiple pages.',
    steps: '1. Scroll to bottom of trash list\n2. Observe more items load',
    expected: 'Next page of trash items fetched. Items appended.',
  },
];

// ── 11. NAVIGATION ────────────────────────────────────────────────────────────
const navTests = [
  {
    id: 'NAV-01', priority: 'P1 - Critical', title: 'Bottom tab bar navigation works',
    pre: 'User is logged in and on the app.',
    steps: '1. Tap Today tab\n2. Tap Dashboard tab\n3. Tap Leads tab\n4. Tap Tasks tab\n5. Tap More/Profile tab',
    expected: 'Each tap navigates to corresponding root screen. Active tab highlighted. No crash.',
  },
  {
    id: 'NAV-02', priority: 'P2 - High', title: 'Back button / gesture works in stacks',
    pre: 'User has navigated into a lead detail.',
    steps: '1. Navigate to Lead Detail\n2. Navigate to Edit screen\n3. Press back\n4. Press back again',
    expected: 'Each back press goes up one level in the stack. No unexpected jumps.',
  },
  {
    id: 'NAV-03', priority: 'P2 - High', title: 'Keyboard avoidance on forms',
    pre: 'On a form screen (login, create lead, etc.).',
    steps: '1. Tap a text field near the bottom of the screen\n2. Keyboard appears\n3. Observe form/field visibility',
    expected: 'Input field scrolls above keyboard. KeyboardAvoidingView prevents content being hidden.',
  },
  {
    id: 'NAV-04', priority: 'P2 - High', title: 'Loading skeleton during navigation',
    pre: 'On a slow or first-load fetch.',
    steps: '1. Navigate to a data-heavy screen on first visit\n2. Observe loading state',
    expected: 'Loading spinner or skeleton shown. Screen does not display empty/broken content.',
  },
  {
    id: 'NAV-05', priority: 'P2 - High', title: 'Deep link to leads/[id] works',
    pre: 'App is installed and user is logged in.',
    steps: '1. Open a deep link to a specific lead detail\n2. Observe navigation',
    expected: 'App opens directly to that lead detail screen.',
  },
  {
    id: 'NAV-06', priority: 'P3 - Medium', title: 'Modal dismiss with swipe or close button',
    pre: 'A modal is open (e.g., filter panel, date picker).',
    steps: '1. Open a modal/bottom sheet\n2. Swipe down or tap close\n3. Observe dismissal',
    expected: 'Modal dismisses smoothly. Underlying screen unaffected.',
  },
  {
    id: 'NAV-07', priority: 'P3 - Medium', title: 'Tab state preserved on tab switch',
    pre: 'User has scrolled down on Today tab.',
    steps: '1. Scroll down on Today tab\n2. Switch to Dashboard tab\n3. Switch back to Today tab',
    expected: 'Today tab scroll position preserved (or resets cleanly). No data re-fetch flash.',
  },
  {
    id: 'NAV-08', priority: 'P2 - High', title: 'Android hardware back button',
    pre: 'Running on Android device/emulator.',
    steps: '1. Navigate into Lead Detail\n2. Press Android hardware back button\n3. Continue pressing back to root',
    expected: 'Each hardware back press navigates one level up. At root tabs, app goes to background.',
  },
  {
    id: 'NAV-09', priority: 'P3 - Medium', title: 'iOS swipe-back gesture',
    pre: 'Running on iOS device/simulator.',
    steps: '1. Navigate into a stack screen\n2. Swipe from left edge\n3. Observe navigation',
    expected: 'Swipe-back gesture triggers navigation to previous screen smoothly.',
  },
];

// ── 12. EDGE CASES ────────────────────────────────────────────────────────────
const edgeTests = [
  {
    id: 'EDGE-01', priority: 'P1 - Critical', title: 'No internet: app shows error state',
    pre: 'App is running. Disable WiFi/mobile data.',
    steps: '1. Turn off network\n2. Try to load any screen\n3. Observe error handling',
    expected: 'Network error message shown. App does not crash. Retry option available.',
  },
  {
    id: 'EDGE-02', priority: 'P1 - Critical', title: 'Session expiry triggers auto-logout',
    pre: 'User is logged in. Session expires on server.',
    steps: '1. Wait for session to expire (or force expire on server)\n2. Trigger any API action\n3. Observe app',
    expected: 'App detects 401. Clears auth store. Redirects to login screen gracefully.',
  },
  {
    id: 'EDGE-03', priority: 'P2 - High', title: 'Server 500 error handled gracefully',
    pre: 'Server returns 500 on a request.',
    steps: '1. Trigger an action that causes a server error\n2. Observe error display',
    expected: 'User-friendly error message shown. No raw stack trace exposed to user. App stable.',
  },
  {
    id: 'EDGE-04', priority: 'P2 - High', title: 'Empty lists show correct empty state',
    pre: 'All lists (leads, tasks, notifications) are empty.',
    steps: '1. Check each list screen with no data\n2. Observe empty state UI',
    expected: 'Each empty list shows appropriate message/illustration. No "undefined" or blank white area.',
  },
  {
    id: 'EDGE-05', priority: 'P2 - High', title: 'Long text truncates properly',
    pre: 'A lead or task has an extremely long company name.',
    steps: '1. Create lead with 200+ char company name\n2. View in list card and detail header',
    expected: 'Text truncated with ellipsis in list card. Full text shown in detail view.',
  },
  {
    id: 'EDGE-06', priority: 'P2 - High', title: 'Special characters in text inputs',
    pre: 'On create lead or comment form.',
    steps: '1. Enter text with special chars: \'&\', \'<\', \'>\', \'"\', emoji, Unicode\n2. Submit\n3. View saved data',
    expected: 'Special characters stored and displayed correctly. No HTML injection or encoding issues.',
  },
  {
    id: 'EDGE-07', priority: 'P3 - Medium', title: 'Preview mode does NOT call live API',
    pre: 'DEV build. Enter preview mode.',
    steps: '1. Enter UI Preview Mode from login screen\n2. Navigate all tabs\n3. Monitor network requests',
    expected: 'No real API calls made. All data from MOCK_USERS. PreviewStore flag is active.',
  },
  {
    id: 'EDGE-08', priority: 'P3 - Medium', title: 'Request timeout (15s) handled',
    pre: 'Network is very slow (simulate with throttling).',
    steps: '1. Throttle network to near-zero\n2. Trigger an API call\n3. Wait 15+ seconds',
    expected: 'Request aborts after 15s timeout. User shown error. AbortController fires correctly.',
  },
  {
    id: 'EDGE-09', priority: 'P2 - High', title: 'Concurrent requests do not conflict',
    pre: 'App is fully loaded.',
    steps: '1. Rapidly switch between tabs\n2. Trigger multiple refreshes quickly\n3. Observe results',
    expected: 'Each screen shows its own correct data. No data bleed between screens. AbortSignals cancel stale requests.',
  },
  {
    id: 'EDGE-10', priority: 'P3 - Medium', title: 'App works on both iOS and Android',
    pre: 'Build available on both platforms.',
    steps: '1. Run full smoke test on iOS simulator\n2. Run full smoke test on Android emulator\n3. Note any platform differences',
    expected: 'All P1/P2 flows work on both platforms. KeyboardAvoidingView uses correct behavior per platform.',
  },
  {
    id: 'EDGE-11', priority: 'P2 - High', title: 'TypeScript build: 0 errors',
    pre: 'All source files edited during Phase 1.',
    steps: '1. Run: npx tsc --noEmit in /Mobile directory\n2. Observe output',
    expected: 'Command exits with code 0. Zero TypeScript errors reported.',
  },
  {
    id: 'EDGE-12', priority: 'P2 - High', title: 'CSRF token sent on all mutating requests',
    pre: 'User is logged in. Network inspector available.',
    steps: '1. Trigger a POST, PATCH, or DELETE action\n2. Inspect outgoing HTTP headers',
    expected: 'X-CSRF-Token header present on all mutating requests. Value matches stored CSRF token.',
  },
];

// ─────────────────────────────────────────────────────────────────────────────
//  BUILD WORKBOOK
// ─────────────────────────────────────────────────────────────────────────────

// Cover sheet
const cover = wb.addWorksheet('COVER', {
  properties: { tabColor: { argb: 'FF1B5E3F' } },
});
cover.columns = [{ width: 28 }, { width: 60 }];

function addCoverRow(label, value, labelBg, valueBg) {
  const row = cover.addRow([label, value]);
  row.height = 22;
  const lc = row.getCell(1);
  const vc = row.getCell(2);
  lc.fill = { type: 'pattern', pattern: 'solid', fgColor: hex(labelBg || C.headerBg) };
  lc.font = { bold: true, size: 10, name: 'Calibri', color: hex(C.white) };
  lc.alignment = { vertical: 'middle', indent: 1 };
  vc.fill = { type: 'pattern', pattern: 'solid', fgColor: hex(valueBg || C.white) };
  vc.font = { size: 10, name: 'Calibri', color: hex(C.black) };
  vc.alignment = { vertical: 'middle', indent: 1, wrapText: true };
}

cover.mergeCells('A1:B1');
const ct = cover.getCell('A1');
ct.value = 'Grid V2 Mobile App — Phase 1 Test Plan';
ct.fill   = { type: 'pattern', pattern: 'solid', fgColor: hex(C.green) };
ct.font   = { bold: true, size: 16, name: 'Calibri', color: hex(C.white) };
ct.alignment = { vertical: 'middle', horizontal: 'center' };
cover.getRow(1).height = 40;

cover.addRow([]);
addCoverRow('Project',          'Grid V2 — ClearEnergy.ai');
addCoverRow('Module',           'Mobile App (React Native / Expo Router)');
addCoverRow('Phase',            '1 — Core APIs, Auth, Today, Dashboard, Leads, Tasks, Notifications, Search, Files');
addCoverRow('API Base URL',     'https://gridv2api.clearenergy.ai/api/v1');
addCoverRow('Auth Mechanism',   'HTTP-only cookie (grid_session) + CSRF token (X-CSRF-Token header)');
addCoverRow('Test Date',        new Date().toLocaleDateString('en-IN'));
addCoverRow('Total Test Cases', '131 cases across 12 modules');
addCoverRow('Prepared By',      'Grid V2 QA');

cover.addRow([]);
cover.mergeCells(`A${cover.lastRow.number + 1}:B${cover.lastRow.number + 1}`);
cover.addRow([]);

const legendTitle = cover.addRow(['STATUS LEGEND', '']);
cover.mergeCells(`A${legendTitle.number}:B${legendTitle.number}`);
legendTitle.getCell(1).value = 'STATUS LEGEND';
legendTitle.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: hex(C.grey) };
legendTitle.getCell(1).font = { bold: true, color: hex(C.white), size: 11, name: 'Calibri' };
legendTitle.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
legendTitle.height = 22;

const statuses = [
  ['Pass',        'Test executed and expected result achieved.', C.green, C.greenLight],
  ['Fail',        'Test executed but expected result NOT achieved. Log Bug ID.', C.red, C.redLight],
  ['Blocked',     'Cannot execute — dependency or environment issue.', C.orange, C.orangeLight],
  ['Skip',        'Not applicable for this test run. Justify in notes.', C.grey, C.greyLight],
  ['In Progress', 'Currently being executed.', C.blue, C.blueLight],
];
statuses.forEach(([s, d, bg, sbg]) => addCoverRow(s, d, bg, sbg));

cover.addRow([]);
const priorityTitle = cover.addRow(['']);
cover.mergeCells(`A${priorityTitle.number}:B${priorityTitle.number}`);
priorityTitle.getCell(1).value = 'PRIORITY LEGEND';
priorityTitle.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: hex(C.grey) };
priorityTitle.getCell(1).font = { bold: true, color: hex(C.white), size: 11, name: 'Calibri' };
priorityTitle.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
priorityTitle.height = 22;

const priorities = [
  ['P1 - Critical', 'Must pass before release. Core user journey.', C.red, C.redLight],
  ['P2 - High',     'Important — should pass. Key features.', C.orange, C.orangeLight],
  ['P3 - Medium',   'Nice to have. UI polish, edge cases.', C.gold, C.goldLight],
  ['P4 - Low',      'Minor cosmetics. Can defer.', C.grey, C.greyLight],
];
priorities.forEach(([p, d, bg, sbg]) => addCoverRow(p, d, bg, sbg));

cover.addRow([]);
const sheetsTitle = cover.addRow(['']);
cover.mergeCells(`A${sheetsTitle.number}:B${sheetsTitle.number}`);
sheetsTitle.getCell(1).value = 'TEST SHEETS OVERVIEW';
sheetsTitle.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: hex(C.grey) };
sheetsTitle.getCell(1).font = { bold: true, color: hex(C.white), size: 11, name: 'Calibri' };
sheetsTitle.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
sheetsTitle.height = 22;

const sheets = [
  ['AUTH',        `${authTests.length} cases — Login, logout, session, password, animations`],
  ['TODAY',       `${todayTests.length} cases — Today screen, greeting, week strip, inbox, team attendance`],
  ['DASHBOARD',   `${dashTests.length} cases — KPI tiles, period filter, funnel, leaderboard`],
  ['LEADS-LIST',  `${leadsListTests.length} cases — All 3 segments, filters, sort, pagination`],
  ['LEADS-CREATE',`${leadsCreateTests.length} cases — Create forms, validation, duplicate check, estimate`],
  ['LEADS-DETAIL',`${leadsDetailTests.length} cases — Overview, timeline, comments, follow-ups, tasks, estimate, score`],
  ['TASKS',       `${tasksTests.length} cases — List, create, complete, status, assignees, delete`],
  ['NOTIFS',      `${notifTests.length} cases — List, mark read, settings, quiet hours`],
  ['SEARCH',      `${searchTests.length} cases — Global search, navigate, pagination`],
  ['FILES-TRASH', `${filesTests.length} cases — Upload, delete, restore, permanent delete`],
  ['NAVIGATION',  `${navTests.length} cases — Tabs, stack, keyboard, back, gestures`],
  ['EDGE-CASES',  `${edgeTests.length} cases — Network, errors, timeouts, TypeScript, CSRF`],
];
sheets.forEach(([s, d]) => addCoverRow(s, d, C.green, C.greenLight));

// Build all test sheets
buildSheet('AUTH',         'Module 1 — Authentication & Session',          C.green,  authTests);
buildSheet('TODAY',        'Module 2 — Today Screen (Launchpad)',           '0D6B3C', todayTests);
buildSheet('DASHBOARD',    'Module 3 — Sales Dashboard & KPIs',            '1565C0', dashTests);
buildSheet('LEADS-LIST',   'Module 4A — Leads: List View',                 '6A1B9A', leadsListTests);
buildSheet('LEADS-CREATE', 'Module 4B — Leads: Create Form',               '4A148C', leadsCreateTests);
buildSheet('LEADS-DETAIL', 'Module 4C — Leads: Detail & Sub-resources',    '283593', leadsDetailTests);
buildSheet('TASKS',        'Module 5 — Tasks',                             '00695C', tasksTests);
buildSheet('NOTIFS',       'Module 6 — Notifications & Settings',          '4E342E', notifTests);
buildSheet('SEARCH',       'Module 7 — Global Search & Directory',         '37474F', searchTests);
buildSheet('FILES-TRASH',  'Module 8 — Files & Trash',                     '827717', filesTests);
buildSheet('NAVIGATION',   'Module 9 — Navigation & Gestures',             '1A237E', navTests);
buildSheet('EDGE-CASES',   'Module 10 — Edge Cases & Error Handling',      'B71C1C', edgeTests);

// Summary sheet
const summary = wb.addWorksheet('SUMMARY', {
  properties: { tabColor: { argb: 'FF37474F' } },
});
summary.columns = [
  { width: 20 }, { width: 36 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 14 },
];

const sumTitle = summary.addRow(['Grid V2 Mobile — Phase 1 Test Summary']);
summary.mergeCells('A1:H1');
sumTitle.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: hex(C.green) };
sumTitle.getCell(1).font = { bold: true, size: 14, name: 'Calibri', color: hex(C.white) };
sumTitle.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
summary.getRow(1).height = 32;

summary.addRow([]);

const sumHeaders = ['Sheet', 'Module Description', 'Total', 'Pass', 'Fail', 'Blocked', 'Skip', '% Pass'];
const sumHRow = summary.addRow(sumHeaders);
styleHeader(sumHRow, C.headerBg, C.white);
sumHRow.height = 22;

const allModules = [
  ['AUTH',         'Authentication & Session',           authTests.length],
  ['TODAY',        'Today Screen (Launchpad)',            todayTests.length],
  ['DASHBOARD',    'Sales Dashboard & KPIs',             dashTests.length],
  ['LEADS-LIST',   'Leads: List View',                   leadsListTests.length],
  ['LEADS-CREATE', 'Leads: Create Form',                 leadsCreateTests.length],
  ['LEADS-DETAIL', 'Leads: Detail & Sub-resources',      leadsDetailTests.length],
  ['TASKS',        'Tasks',                              tasksTests.length],
  ['NOTIFS',       'Notifications & Settings',           notifTests.length],
  ['SEARCH',       'Global Search & Directory',          searchTests.length],
  ['FILES-TRASH',  'Files & Trash',                      filesTests.length],
  ['NAVIGATION',   'Navigation & Gestures',              navTests.length],
  ['EDGE-CASES',   'Edge Cases & Error Handling',        edgeTests.length],
];

const totalCases = allModules.reduce((s, m) => s + m[2], 0);
allModules.forEach(([sheet, desc, total], i) => {
  const row = summary.addRow([sheet, desc, total, '', '', '', '', '']);
  row.height = 20;
  styleDataRow(row, i % 2 === 1);
  row.getCell(1).font = { bold: true, size: 10, name: 'Calibri', color: hex(C.green) };
});

summary.addRow([]);
const totalRow = summary.addRow(['TOTAL', 'All Modules', totalCases, '', '', '', '', '']);
totalRow.height = 22;
styleHeader(totalRow, C.grey, C.white);

// ─────────────────────────────────────────────────────────────────────────────
wb.xlsx.writeFile(OUT_FILE).then(() => {
  console.log('\n  Generated:', OUT_FILE);
  console.log(`  Total test cases: ${totalCases}`);
  console.log('  Sheets: COVER, AUTH, TODAY, DASHBOARD, LEADS-LIST, LEADS-CREATE, LEADS-DETAIL,');
  console.log('          TASKS, NOTIFS, SEARCH, FILES-TRASH, NAVIGATION, EDGE-CASES, SUMMARY\n');
}).catch(err => {
  console.error('Error writing file:', err);
  process.exit(1);
});
