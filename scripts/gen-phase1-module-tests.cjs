// Grid V2 Mobile – Phase 1 Module Test Sheet (M01–M07)
// node scripts/gen-phase1-module-tests.cjs

const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');
const fs = require('fs');

const OUT_DIR = path.join(__dirname, '..', 'docs', 'testing', 'mobile');
if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });
const OUT = path.join(OUT_DIR, 'GGV2_Phase1_Module_Tests.xlsx');

const wb = new ExcelJS.Workbook();
wb.creator = 'Grid V2 QA';

// ─── colours ──────────────────────────────────────────────────────────────────
const PAL = {
  green:  'FF1B5E3F', greenL: 'FFE8F5EF',
  red:    'FFC8183A', redL:   'FFFDECEA',
  amber:  'FFE65100', amberL: 'FFFFF3E0',
  blue:   'FF1565C0', blueL:  'FFE3F2FD',
  purple: 'FF6A1B9A', purpleL:'FFF3E5F5',
  teal:   'FF00695C', tealL:  'FFE0F2F1',
  brown:  'FF4E342E', brownL: 'FFFBE9E7',
  grey:   'FF37474F', greyL:  'FFECEFF1',
  white:  'FFFFFFFF', black:  'FF1A1A1A',
  gold:   'FFE8C94B', goldL:  'FFFFFDE7',
};

// ─── helpers ──────────────────────────────────────────────────────────────────
const solid = c => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } });
const border = () => ({
  top: { style: 'thin', color: { argb: 'FFDDDDDD' } },
  bottom: { style: 'thin', color: { argb: 'FFDDDDDD' } },
  left: { style: 'thin', color: { argb: 'FFCCCCCC' } },
  right: { style: 'thin', color: { argb: 'FFCCCCCC' } },
});

function hdrRow(ws, values, bgArgb, fgArgb) {
  const row = ws.addRow(values);
  row.eachCell(c => {
    c.fill = solid(bgArgb);
    c.font = { bold: true, size: 10, name: 'Calibri', color: { argb: fgArgb || PAL.white } };
    c.border = border();
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
  row.height = 24;
  return row;
}

function dataRow(ws, values, alt) {
  const row = ws.addRow(values);
  row.eachCell({ includeEmpty: true }, c => {
    c.fill = solid(alt ? 'FFF7FBF9' : PAL.white);
    c.font = { size: 9.5, name: 'Calibri', color: { argb: PAL.black } };
    c.border = border();
    c.alignment = { vertical: 'top', wrapText: true };
  });
  // status dropdown
  const st = row.getCell(8);
  st.dataValidation = { type: 'list', allowBlank: true, formulae: ['"Pass,Fail,Blocked,Skip"'] };
  st.alignment = { vertical: 'middle', horizontal: 'center' };
  return row;
}

function priCell(cell, p) {
  const map = {
    'P1': { bg: PAL.red,   fg: PAL.white },
    'P2': { bg: PAL.amber, fg: PAL.white },
    'P3': { bg: PAL.gold,  fg: PAL.black },
  };
  const s = map[p];
  if (!s) return;
  cell.fill = solid(s.bg);
  cell.font = { bold: true, size: 9, name: 'Calibri', color: { argb: s.fg } };
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
}

// ─── build one module sheet ───────────────────────────────────────────────────
function makeSheet(id, title, tabArgb, tests) {
  const ws = wb.addWorksheet(id, {
    properties: { tabColor: { argb: tabArgb } },
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });

  ws.columns = [
    { key: 'tc',       width: 10  },  // 1  TC ID
    { key: 'pri',      width: 6   },  // 2  P
    { key: 'screen',   width: 20  },  // 3  Screen / Flow
    { key: 'action',   width: 32  },  // 4  What to do
    { key: 'steps',    width: 46  },  // 5  Steps
    { key: 'expect',   width: 40  },  // 6  Expected
    { key: 'actual',   width: 32  },  // 7  Actual
    { key: 'status',   width: 11  },  // 8  Status
    { key: 'notes',    width: 24  },  // 9  Notes / Bug
  ];

  // title bar
  ws.mergeCells('A1:I1');
  const t = ws.getCell('A1');
  t.value = `${id} — ${title}`;
  t.fill = solid(tabArgb);
  t.font = { bold: true, size: 13, name: 'Calibri', color: { argb: PAL.white } };
  t.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 30;

  // sub-info
  ws.mergeCells('A2:I2');
  const info = ws.getCell('A2');
  info.value = `App: Grid V2 Mobile (Expo/RN)   |   API: https://gridv2api.clearenergy.ai/api/v1   |   Date: ${new Date().toLocaleDateString('en-IN')}`;
  info.fill = solid('FFF5F5F5');
  info.font = { size: 9, name: 'Calibri', italic: true, color: { argb: 'FF666666' } };
  info.alignment = { vertical: 'middle', indent: 1 };
  ws.getRow(2).height = 16;

  // column headers
  hdrRow(ws, ['TC ID', 'P', 'Screen / Flow', 'What to test', 'Steps', 'Expected Result', 'Actual Result', 'Status', 'Notes / Bug ID'], tabArgb);

  tests.forEach((tc, i) => {
    const row = dataRow(ws, [tc.id, tc.p, tc.screen, tc.action, tc.steps, tc.expect, '', '', ''], i % 2 === 1);
    const lines = (tc.steps || '').split('\n').length;
    row.height = Math.max(52, lines * 15);
    priCell(row.getCell(2), tc.p);
    row.getCell(1).font = { bold: true, size: 9.5, name: 'Calibri', color: { argb: tabArgb } };
  });

  ws.views = [{ state: 'frozen', xSplit: 0, ySplit: 3, activeCell: 'A4' }];
  return ws;
}

// ══════════════════════════════════════════════════════════════════════════════
//  M01  AUTHENTICATION & LOGIN
// ══════════════════════════════════════════════════════════════════════════════
const m01 = [
  {
    id: 'M01-01', p: 'P1', screen: 'Login screen',
    action: 'Login with valid credentials',
    steps: '1. Open app → login screen appears\n2. Enter valid work email\n3. Enter valid password (≥8 chars)\n4. Tap "Sign in →"',
    expect: 'Navigates to Today screen. No error. Green tick on session.',
  },
  {
    id: 'M01-02', p: 'P1', screen: 'Login screen',
    action: 'Wrong password shows error box',
    steps: '1. Enter valid email + WRONG password\n2. Tap Sign in',
    expect: 'Red error box appears below password. User stays on login.',
  },
  {
    id: 'M01-03', p: 'P2', screen: 'Login screen',
    action: 'Sign-in button disabled until form valid',
    steps: '1. Leave email blank → button dimmed\n2. Enter email but only 7-char password → button still dimmed\n3. Enter 8+ char password → button active',
    expect: 'Button only becomes tappable when email + password ≥8 chars both filled.',
  },
  {
    id: 'M01-04', p: 'P2', screen: 'Login screen',
    action: 'Show / Hide password works',
    steps: '1. Enter password\n2. Tap "Show" → password visible\n3. Tap "Hide" → masked again',
    expect: 'Text toggles between plain text and ••••••••.',
  },
  {
    id: 'M01-05', p: 'P1', screen: 'Login screen → App',
    action: 'Session survives app background/restart',
    steps: '1. Login successfully\n2. Close app completely\n3. Re-open app',
    expect: 'App opens directly on Today screen — no re-login required.',
  },
  {
    id: 'M01-06', p: 'P1', screen: 'Any screen',
    action: 'Auto-logout on expired session (401)',
    steps: '1. Login\n2. Invalidate session on server (or let it expire)\n3. Pull to refresh any list screen',
    expect: 'App detects 401, clears auth, redirects to login screen.',
  },
  {
    id: 'M01-07', p: 'P1', screen: 'Profile → Logout',
    action: 'Logout clears session',
    steps: '1. Go to More → Profile\n2. Tap Logout\n3. Confirm',
    expect: 'Session cleared, redirected to login. Cannot go back without re-login.',
  },
  {
    id: 'M01-08', p: 'P2', screen: 'Forgot Password',
    action: 'Request password reset email',
    steps: '1. Tap "Forgot password?" on login\n2. Enter registered email\n3. Submit',
    expect: 'Success message: reset email sent.',
  },
  {
    id: 'M01-09', p: 'P2', screen: 'Login screen',
    action: 'Green accent bar + animations play',
    steps: '1. Open fresh login screen\n2. Observe top of screen\n3. Observe logo and form entrance',
    expect: '4px green bar at top. Logo springs in. Form slides up. Smooth, no jank.',
  },
  {
    id: 'M01-10', p: 'P2', screen: 'Login screen',
    action: 'Dev/Preview buttons are at the bottom',
    steps: '1. Open login screen (dev build)\n2. Scroll to bottom',
    expect: '"Explore V101 screens" and "⚡ UI Preview Mode" are BELOW the sign-in button, at the very bottom.',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
//  M02  TODAY
// ══════════════════════════════════════════════════════════════════════════════
const m02 = [
  {
    id: 'M02-01', p: 'P1', screen: 'Today tab',
    action: 'Today screen loads from live API',
    steps: '1. Tap Today tab\n2. Wait for load',
    expect: 'GET /today returns. Greeting, week strip, hero subtitle, inbox items all appear.',
  },
  {
    id: 'M02-02', p: 'P2', screen: 'Today → Greeting',
    action: 'Greeting text changes by time of day',
    steps: '1. Check greeting before 12pm IST\n2. Check between 12–5pm\n3. Check after 5pm',
    expect: '"Good morning" / "Good afternoon" / "Good evening" (IST).',
  },
  {
    id: 'M02-03', p: 'P2', screen: 'Today → Week strip',
    action: 'Current week displayed, today highlighted',
    steps: '1. Open Today\n2. Look at week strip (Mon–Sun)',
    expect: 'Today\'s date highlighted in green. Dots visible for days with activity.',
  },
  {
    id: 'M02-04', p: 'P2', screen: 'Today → Needs You',
    action: '"Needs You" inbox items list correctly',
    steps: '1. Open Today\n2. Scroll to Needs You section',
    expect: 'Pending items (leave requests, attendance flags, announcements) listed. Tapping navigates to detail.',
  },
  {
    id: 'M02-05', p: 'P2', screen: 'Today → By the hour',
    action: 'Tasks & visits shown in hourly timeline',
    steps: '1. Switch to By-the-hour tab\n2. Observe task and visit cards by time',
    expect: 'Tasks from /tasks and visits from /visits grouped by hour. Each shows title + time.',
  },
  {
    id: 'M02-06', p: 'P2', screen: 'Today → Attendance',
    action: 'Own attendance row displayed',
    steps: '1. Open Today\n2. Find own check-in status in hero area',
    expect: 'Own attendance status (Present / Absent / Leave) and check-in time visible.',
  },
  {
    id: 'M02-07', p: 'P2', screen: 'Today',
    action: 'Pull-to-refresh reloads data',
    steps: '1. Pull down from top of Today screen\n2. Release',
    expect: 'Loading spinner shows. /today re-fetched. Data updates.',
  },
  {
    id: 'M02-08', p: 'P2', screen: 'Today → Team',
    action: 'Team attendance visible for Manager/Admin',
    steps: '1. Login as Manager/Admin\n2. Open Today\n3. Check team section',
    expect: 'Team attendance grouped (present/absent/leave counts) visible. Members listed.',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
//  M03  DASHBOARD
// ══════════════════════════════════════════════════════════════════════════════
const m03 = [
  {
    id: 'M03-01', p: 'P1', screen: 'Dashboard',
    action: 'Dashboard KPI tiles load from API',
    steps: '1. Tap More → Dashboard\n2. Wait for load',
    expect: 'GET /dashboard returns. LEADS CREATED, PROPOSALS, WON, SAVING/YR tiles populate with real numbers.',
  },
  {
    id: 'M03-02', p: 'P1', screen: 'Dashboard → Tiles',
    action: 'All 8 tiles are tappable (no blank screen)',
    steps: '1. Tap LEADS CREATED → should open Reports\n2. Tap TASKS OVERDUE → Tasks screen\n3. Tap FOLLOW-UPS OVERDUE → Follow-ups screen\n4. Tap CHECKED IN → People screen\n5. Tap APPROVALS → Leaves screen',
    expect: 'Each tile opens the correct screen. NO "not yet connected" blank screen appears.',
  },
  {
    id: 'M03-03', p: 'P2', screen: 'Dashboard → Period chips',
    action: 'Period filter changes KPI data',
    steps: '1. Note values on "Today"\n2. Tap "Last week" chip\n3. Note values change\n4. Tap "3 mo"',
    expect: 'Each chip calls GET /dashboard?range=X. KPI numbers update per period.',
  },
  {
    id: 'M03-04', p: 'P2', screen: 'Dashboard → Pipeline',
    action: 'Pipeline by Stage chart renders',
    steps: '1. Scroll to PIPELINE BY STAGE section\n2. Tap header to expand/collapse',
    expect: 'Horizontal bar chart shows each stage (New, Contacted, Qualified …) with count. Collapse/expand works.',
  },
  {
    id: 'M03-05', p: 'P2', screen: 'Dashboard → Team',
    action: 'Sales Engineers leaderboard shows (Manager/Admin)',
    steps: '1. Login as Manager\n2. Open Dashboard\n3. Scroll to SALES ENGINEERS\n4. Try sort chips: Leads / Won / Name / State',
    expect: 'Team list sorted as selected. Each row shows engineer name, leads, won, state. Tap opens their profile.',
  },
  {
    id: 'M03-06', p: 'P2', screen: 'Dashboard',
    action: 'Pull-to-refresh reloads all data',
    steps: '1. Pull down on Dashboard\n2. Release',
    expect: 'All sections reload. Period stays same.',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
//  M04  TASKS
// ══════════════════════════════════════════════════════════════════════════════
const m04 = [
  {
    id: 'M04-01', p: 'P1', screen: 'Tasks tab',
    action: 'Tasks list loads from live API',
    steps: '1. Tap Tasks tab\n2. Wait for load',
    expect: 'GET /tasks returns. Tasks listed with title, status badge, assignee, due date.',
  },
  {
    id: 'M04-02', p: 'P1', screen: 'Tasks → Create',
    action: 'Create a new task',
    steps: '1. Tap + FAB\n2. Enter title\n3. Set assignee and due date\n4. Tap Save',
    expect: 'POST /tasks called. New task appears at top of list immediately.',
  },
  {
    id: 'M04-03', p: 'P1', screen: 'Tasks → Detail',
    action: 'Mark task complete',
    steps: '1. Tap a pending task\n2. Tap Complete or check icon\n3. Confirm',
    expect: 'POST /tasks/:id/complete called. Task moves to Done. Badge turns green.',
  },
  {
    id: 'M04-04', p: 'P2', screen: 'Tasks → Detail',
    action: 'Task detail shows all info',
    steps: '1. Tap any task\n2. Check description, assignees, due date, priority, status',
    expect: 'GET /tasks/:id returns. All fields populated. Comments section visible.',
  },
  {
    id: 'M04-05', p: 'P2', screen: 'Tasks → Detail',
    action: 'Update task status',
    steps: '1. Open task detail\n2. Tap status field\n3. Change to "In Progress"\n4. Save',
    expect: 'PATCH /tasks/:id/status called. Status badge updates on detail and list.',
  },
  {
    id: 'M04-06', p: 'P2', screen: 'Tasks → Detail',
    action: 'Update due date',
    steps: '1. Open task detail\n2. Tap due date\n3. Pick a new date\n4. Confirm',
    expect: 'PATCH /tasks/:id/dueDate called. New date shown.',
  },
  {
    id: 'M04-07', p: 'P2', screen: 'Tasks',
    action: 'Filter tasks by status',
    steps: '1. Tap a filter chip (To-Do / In Progress / Done)\n2. Observe list',
    expect: 'Only tasks matching filter shown. Count in header updates.',
  },
  {
    id: 'M04-08', p: 'P2', screen: 'Tasks',
    action: 'Delete a task',
    steps: '1. Long press or swipe a task\n2. Tap Delete\n3. Confirm',
    expect: 'DELETE /tasks/:id called. Task removed from list.',
  },
  {
    id: 'M04-09', p: 'P2', screen: 'Tasks',
    action: 'Task summary stats at top',
    steps: '1. Open Tasks screen\n2. Check summary bar at top',
    expect: 'Total / Overdue / Today counts visible from getTaskSummary().',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
//  M05  LEAD MANAGEMENT
// ══════════════════════════════════════════════════════════════════════════════
const m05 = [
  {
    id: 'M05-01', p: 'P1', screen: 'Leads → Industrial',
    action: 'Industrial leads list loads',
    steps: '1. Tap Leads tab → Industrial segment\n2. Wait for data',
    expect: 'GET /leads?segment=industrial. Cards show company, status, assignee. Scroll works.',
  },
  {
    id: 'M05-02', p: 'P1', screen: 'Leads → Retail / TEaaS',
    action: 'Retail and TEaaS tabs load',
    steps: '1. Switch to Retail tab\n2. Switch to TEaaS tab',
    expect: 'Each segment fetches its own leads. All 3 tabs functional.',
  },
  {
    id: 'M05-03', p: 'P1', screen: 'Leads → Create',
    action: 'Create a new Industrial lead',
    steps: '1. Tap + on Industrial list\n2. Fill required fields (company, contact, segment)\n3. Submit',
    expect: 'POST /leads called. Navigated to new lead detail. Lead appears in list.',
  },
  {
    id: 'M05-04', p: 'P2', screen: 'Leads → Create',
    action: 'Duplicate lead check triggers',
    steps: '1. Enter phone number of existing lead\n2. Observe duplicate warning',
    expect: 'GET /leads/check-duplicate called. Warning shown with link to existing lead.',
  },
  {
    id: 'M05-05', p: 'P1', screen: 'Leads → Detail',
    action: 'Lead detail screen loads all data',
    steps: '1. Tap any lead card\n2. Check all tabs: Overview, Timeline, Tasks, Estimate',
    expect: 'GET /leads/:id returns. All fields visible. Tabs navigate correctly.',
  },
  {
    id: 'M05-06', p: 'P2', screen: 'Leads → Detail → Edit',
    action: 'Edit lead and save',
    steps: '1. Tap Edit on lead detail\n2. Change a field (e.g., company name)\n3. Save',
    expect: 'PATCH /leads/:id called. Updated value reflected immediately.',
  },
  {
    id: 'M05-07', p: 'P2', screen: 'Leads → Detail → Stage',
    action: 'Update lead stage',
    steps: '1. Find stage chip on lead\n2. Tap to change stage\n3. Confirm',
    expect: 'PATCH /leads/:id/stage. Stage badge updates.',
  },
  {
    id: 'M05-08', p: 'P2', screen: 'Leads → Detail → Comments',
    action: 'Add a comment on lead',
    steps: '1. Go to Comments tab\n2. Type a comment\n3. Submit',
    expect: 'POST /comments with entityType=leads. Comment appears in list immediately.',
  },
  {
    id: 'M05-09', p: 'P2', screen: 'Leads → Estimate',
    action: 'Estimate preview shows financials',
    steps: '1. Open a lead\n2. Tap Estimate tab (or Preview Estimate on create form)',
    expect: 'GET /leads/:id/estimate or POST /leads/estimate-preview. Savings, system size, financials shown.',
  },
  {
    id: 'M05-10', p: 'P2', screen: 'Leads → List',
    action: 'Filter and sort leads',
    steps: '1. Apply a status filter\n2. Apply sort by date\n3. Pull to refresh',
    expect: 'Filtered list shows only matching leads. Sort order correct. Refresh reloads.',
  },
  {
    id: 'M05-11', p: 'P2', screen: 'Leads → Detail',
    action: 'Delete a lead',
    steps: '1. Open lead detail\n2. Find delete option\n3. Confirm',
    expect: 'DELETE /leads/:id. Navigated back. Lead gone from list.',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
//  M06  LEAD FOLLOW-UPS
// ══════════════════════════════════════════════════════════════════════════════
const m06 = [
  {
    id: 'M06-01', p: 'P1', screen: 'Follow-ups screen',
    action: 'Follow-ups screen loads from API',
    steps: '1. Tap More → Follow-ups (or Dashboard tile)\n2. Wait for data',
    expect: 'All leads with follow-up dates fetched from /leads. Rows grouped: Overdue / Today / Upcoming.',
  },
  {
    id: 'M06-02', p: 'P1', screen: 'Follow-ups → Overdue',
    action: 'Overdue follow-ups highlighted correctly',
    steps: '1. Open Follow-ups screen\n2. Check Overdue section',
    expect: 'All leads whose follow-up date < today are in Overdue section. Count shown in red.',
  },
  {
    id: 'M06-03', p: 'P2', screen: 'Follow-ups → Filter',
    action: 'Filter by segment (Industrial/Retail/TEaaS)',
    steps: '1. Tap All → switch to Industrial\n2. Observe list',
    expect: 'Only Industrial leads shown in follow-ups.',
  },
  {
    id: 'M06-04', p: 'P2', screen: 'Follow-ups → Lead tap',
    action: 'Tap follow-up row navigates to lead detail',
    steps: '1. Tap any follow-up card\n2. Observe navigation',
    expect: 'Opens correct lead detail screen. Back returns to Follow-ups.',
  },
  {
    id: 'M06-05', p: 'P2', screen: 'Lead Detail → Follow-up',
    action: 'Set/update follow-up date on a lead',
    steps: '1. Open lead detail\n2. Tap follow-up date field\n3. Pick a new date\n4. Save',
    expect: 'PATCH /leads/:id/follow-up. Date updated. Lead appears in correct section of follow-ups.',
  },
  {
    id: 'M06-06', p: 'P2', screen: 'Follow-ups → Reminder',
    action: 'Set a reminder for a follow-up',
    steps: '1. Tap bell icon on a follow-up row\n2. Set date/time and message\n3. Submit',
    expect: 'POST /reminders called. Reminder count on row increments.',
  },
  {
    id: 'M06-07', p: 'P2', screen: 'Lead Detail → Follow-up history',
    action: 'Follow-up history list on lead',
    steps: '1. Open lead detail\n2. Find Follow-up History section',
    expect: 'GET /leads/:id/follow-ups returns. All past follow-up entries listed with date and notes.',
  },
  {
    id: 'M06-08', p: 'P1', screen: 'Follow-ups',
    action: 'Pull-to-refresh reloads follow-up data',
    steps: '1. Pull down on follow-ups screen\n2. Release',
    expect: 'All leads re-fetched. Overdue/today/upcoming sections update.',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
//  M07  FIELD ACTIVITY
// ══════════════════════════════════════════════════════════════════════════════
const m07 = [
  {
    id: 'M07-01', p: 'P1', screen: 'Field Activity (Member)',
    action: 'Field Activity screen opens',
    steps: '1. Go to More → Field Activity / Check-ins\n2. Wait for load',
    expect: 'Screen opens showing On Duty / My Day / Setup tabs.',
  },
  {
    id: 'M07-02', p: 'P1', screen: 'Field Activity → On Duty',
    action: 'Start field duty (check-in)',
    steps: '1. Open Field Activity\n2. Tap "Start duty" / On Duty toggle\n3. Confirm',
    expect: 'Field duty timer starts. Status changes to On Duty.',
  },
  {
    id: 'M07-03', p: 'P1', screen: 'Field Activity → On Duty',
    action: 'End field duty (check-out)',
    steps: '1. Field duty is active\n2. Tap "End duty"\n3. Confirm',
    expect: 'Duty session ends. Total hours shown. Status returns to Off.',
  },
  {
    id: 'M07-04', p: 'P2', screen: 'Field Activity → My Day',
    action: 'My Day tab shows daily activity timeline',
    steps: '1. Switch to My Day tab\n2. Observe timeline/route for today',
    expect: 'Timeline of visits, travel segments, and office time displayed for the day.',
  },
  {
    id: 'M07-05', p: 'P2', screen: 'Field Activity → Setup',
    action: 'Location tracking switches',
    steps: '1. Switch to Setup tab\n2. Toggle location tracking on/off\n3. Toggle background tracking',
    expect: 'Each switch persists state. App requests location permission when enabling.',
  },
  {
    id: 'M07-06', p: 'P2', screen: 'Field Activity (Manager) → Live Map',
    action: 'Manager sees live team map',
    steps: '1. Login as Manager/Admin\n2. Open Field Activity\n3. Check Live tab',
    expect: 'Team members shown on map/list with current status (In office / On visit / Moving).',
  },
  {
    id: 'M07-07', p: 'P2', screen: 'Field Activity (Manager) → Check-ins',
    action: 'Manager reviews today\'s check-in list',
    steps: '1. Manager opens Field Activity → Check-ins tab\n2. Observe list',
    expect: 'All team members listed with check-in time, status, location.',
  },
  {
    id: 'M07-08', p: 'P2', screen: 'Field Activity (Manager) → Report',
    action: 'Day report shows field activity summary',
    steps: '1. Manager opens Field Activity → Report tab\n2. Observe report data',
    expect: 'Summary of team visits, travel distance, and time-on-site displayed.',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
//  BUILD WORKBOOK
// ══════════════════════════════════════════════════════════════════════════════
const allModules = [
  { id: 'M01 Auth',      title: 'Authentication & Login',  tab: PAL.green,  tests: m01 },
  { id: 'M02 Today',     title: 'Today (Launchpad)',        tab: PAL.teal,   tests: m02 },
  { id: 'M03 Dashboard', title: 'Dashboard',               tab: PAL.blue,   tests: m03 },
  { id: 'M04 Tasks',     title: 'Tasks',                   tab: PAL.purple, tests: m04 },
  { id: 'M05 Leads',     title: 'Lead Management',         tab: PAL.brown,  tests: m05 },
  { id: 'M06 Followups', title: 'Lead Follow-ups',         tab: PAL.amber,  tests: m06 },
  { id: 'M07 Field',     title: 'Field Activity',          tab: PAL.grey,   tests: m07 },
];

// Summary sheet first
const sumWs = wb.addWorksheet('SUMMARY', { properties: { tabColor: { argb: PAL.green } } });
sumWs.columns = [
  { width: 16 }, { width: 32 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 14 },
];

// Summary title
sumWs.mergeCells('A1:G1');
const sumT = sumWs.getCell('A1');
sumT.value = 'Grid V2 Mobile – Phase 1 Test Summary (M01–M07)';
sumT.fill = solid(PAL.green);
sumT.font = { bold: true, size: 14, name: 'Calibri', color: { argb: PAL.white } };
sumT.alignment = { vertical: 'middle', horizontal: 'center' };
sumWs.getRow(1).height = 32;

sumWs.mergeCells('A2:G2');
const sumSub = sumWs.getCell('A2');
sumSub.value = `Generated: ${new Date().toLocaleDateString('en-IN')}  |  API: https://gridv2api.clearenergy.ai/api/v1`;
sumSub.fill = solid('FFF5F5F5');
sumSub.font = { size: 9, name: 'Calibri', italic: true, color: { argb: 'FF666666' } };
sumSub.alignment = { vertical: 'middle', horizontal: 'center' };
sumWs.getRow(2).height = 16;

sumWs.addRow([]);
hdrRow(sumWs, ['Module', 'Description', 'Total', 'Pass', 'Fail', 'Blocked', '% Pass'], PAL.green);

let grandTotal = 0;
allModules.forEach(({ id, title, tests }, i) => {
  grandTotal += tests.length;
  const row = sumWs.addRow([id, title, tests.length, '', '', '', '']);
  row.height = 20;
  row.eachCell({ includeEmpty: true }, c => {
    c.fill = solid(i % 2 === 0 ? 'FFF7FBF9' : PAL.white);
    c.font = { size: 10, name: 'Calibri' };
    c.border = border();
    c.alignment = { vertical: 'middle', indent: 1 };
  });
  row.getCell(1).font = { bold: true, size: 10, name: 'Calibri', color: { argb: PAL.green } };
});
sumWs.addRow([]);
const totRow = sumWs.addRow(['TOTAL', 'All 7 modules', grandTotal, '', '', '', '']);
totRow.height = 22;
hdrRow(sumWs, ['TOTAL', 'All 7 modules', grandTotal, '', '', '', '']);
// fix the last row properly
const lastRow = sumWs.lastRow;
lastRow.height = 22;

// Priority legend
sumWs.addRow([]);
sumWs.addRow([]);
hdrRow(sumWs, ['Priority', 'Meaning', '', '', '', '', ''], PAL.grey);
const priRows = [
  ['P1', 'Must pass before go-live. Core user journey. If P1 fails → STOP.'],
  ['P2', 'Important feature. Should pass in this sprint.'],
  ['P3', 'Polish / edge case. Can carry forward if needed.'],
];
priRows.forEach(([p, m]) => {
  const r = sumWs.addRow([p, m, '', '', '', '', '']);
  r.height = 18;
  sumWs.mergeCells(`B${r.number}:G${r.number}`);
  r.getCell(1).fill = solid(p === 'P1' ? PAL.red : p === 'P2' ? PAL.amber : PAL.gold);
  r.getCell(1).font = { bold: true, size: 10, name: 'Calibri', color: { argb: PAL.white } };
  r.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
  r.getCell(2).fill = solid(p === 'P1' ? PAL.redL : p === 'P2' ? PAL.amberL : PAL.goldL);
  r.getCell(2).font = { size: 10, name: 'Calibri' };
  r.getCell(2).border = border();
  r.getCell(2).alignment = { vertical: 'middle', indent: 1 };
});

// Fixes applied note
sumWs.addRow([]);
hdrRow(sumWs, ['Bug Fixes Applied in This Build', '', '', '', '', '', ''], PAL.grey);
sumWs.mergeCells(`A${sumWs.lastRow.number}:G${sumWs.lastRow.number}`);
const fixes = [
  ['FIX-01', 'Dashboard tiles (Reports, People, Leaves) showed "not yet connected" → Fixed by adding screens to route whitelist in _layout.tsx'],
  ['FIX-02', 'Dashboard FOLLOW-UPS OVERDUE tile routed to /leads → Fixed to route to /followups'],
  ['FIX-03', 'Login screen redesigned: green accent bar, spring animations, focus glow on inputs, dev tools moved to bottom'],
];
fixes.forEach(([id, desc]) => {
  const r = sumWs.addRow([id, desc, '', '', '', '', '']);
  r.height = 20;
  sumWs.mergeCells(`B${r.number}:G${r.number}`);
  r.getCell(1).fill = solid(PAL.greenL);
  r.getCell(1).font = { bold: true, size: 9, name: 'Calibri', color: { argb: PAL.green } };
  r.getCell(1).border = border();
  r.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
  r.getCell(2).fill = solid(PAL.greenL);
  r.getCell(2).font = { size: 9, name: 'Calibri' };
  r.getCell(2).border = border();
  r.getCell(2).alignment = { vertical: 'middle', indent: 1, wrapText: true };
});

sumWs.views = [{ state: 'normal' }];

// Build all module sheets
allModules.forEach(({ id, title, tab, tests }) => {
  makeSheet(id, title, tab, tests);
});

// Save
wb.xlsx.writeFile(OUT).then(() => {
  console.log('\n  Generated:', OUT);
  console.log(`  Total: ${grandTotal} test cases across ${allModules.length} modules\n`);
  allModules.forEach(m => console.log(`    ${m.id.padEnd(16)} ${m.tests.length} tests`));
  console.log('');
}).catch(e => { console.error(e); process.exit(1); });
