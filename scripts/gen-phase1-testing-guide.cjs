'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');

const OUT = path.join(__dirname, '../docs/testing/mobile/Phase1_Testing_Guide.xlsx');

// ── Colours ────────────────────────────────────────────────────────────────
const C = {
  darkGreen : '1A3C34',
  green     : '2D6A4F',
  lightGreen: 'D8F3DC',
  teal      : '52B788',
  yellow    : 'FFF3CD',
  orange    : 'FF6B35',
  red       : 'E63946',
  lightRed  : 'FFE8E8',
  blue      : '2196F3',
  lightBlue : 'E3F2FD',
  purple    : '7B2D8B',
  lightPurple:'F3E5F5',
  white     : 'FFFFFF',
  offWhite  : 'F8F9FA',
  gray      : 'DEE2E6',
  darkGray  : '6C757D',
  black     : '000000',
  pass      : 'C8E6C9',
  fail      : 'FFCDD2',
  skip      : 'FFF9C4',
};

const wb = new ExcelJS.Workbook();
wb.creator = 'Grid V2 QA';
wb.created = new Date();

// ── Helpers ────────────────────────────────────────────────────────────────
function fill(hex)   { return { type:'pattern', pattern:'solid', fgColor:{argb:'FF'+hex} }; }
function font(opts)  { return { name:'Calibri', size:10, ...opts }; }
function border()    {
  const s = { style:'thin', color:{argb:'FFCFD8DC'} };
  return { top:s, left:s, bottom:s, right:s };
}
function thickBorder() {
  const s = { style:'medium', color:{argb:'FF' + C.darkGreen} };
  return { top:s, left:s, bottom:s, right:s };
}

function hdr(ws, row, col, val, bgHex, fgHex='FFFFFF', sz=10, bold=true) {
  const cell = ws.getCell(row, col);
  cell.value = val;
  cell.fill  = fill(bgHex);
  cell.font  = font({ bold, size:sz, color:{argb:'FF'+fgHex} });
  cell.alignment = { vertical:'middle', horizontal:'center', wrapText:true };
  cell.border = thickBorder();
}

function data(ws, row, col, val, bgHex=C.white, fgHex=C.black, bold=false, wrap=true) {
  const cell = ws.getCell(row, col);
  cell.value = val;
  cell.fill  = fill(bgHex);
  cell.font  = font({ bold, color:{argb:'FF'+fgHex} });
  cell.alignment = { vertical:'top', wrapText:wrap };
  cell.border = border();
}

function tag(ws, row, col, val, tone) {
  const tones = {
    grn  : [C.lightGreen, C.green],
    red  : [C.lightRed,   C.red],
    blue : [C.lightBlue,  C.blue],
    yel  : [C.yellow,     '856404'],
    gry  : [C.gray,       C.darkGray],
    purp : [C.lightPurple,C.purple],
    org  : ['FFE8D6',     C.orange],
  };
  const [bg, fg] = tones[tone] || tones.gry;
  const cell = ws.getCell(row, col);
  cell.value = val;
  cell.fill  = fill(bg);
  cell.font  = font({ bold:true, size:9, color:{argb:'FF'+fg} });
  cell.alignment = { vertical:'middle', horizontal:'center', wrapText:false };
  cell.border = border();
}

// ── Cover Sheet ────────────────────────────────────────────────────────────
function makeCover() {
  const ws = wb.addWorksheet('COVER', { tabColor:{argb:'FF'+C.darkGreen} });
  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 60;
  ws.getColumn(3).width = 30;

  ws.mergeCells('B2:C2');
  const t = ws.getCell('B2');
  t.value = 'GRID V2 — PHASE 1 MOBILE APP';
  t.fill  = fill(C.darkGreen);
  t.font  = font({ bold:true, size:22, color:{argb:'FF'+C.white} });
  t.alignment = { vertical:'middle', horizontal:'center' };
  ws.getRow(2).height = 55;

  ws.mergeCells('B3:C3');
  const sub = ws.getCell('B3');
  sub.value = 'Complete Testing Guide — Navigation + Data + Expected Results';
  sub.fill  = fill(C.green);
  sub.font  = font({ size:12, color:{argb:'FF'+C.white} });
  sub.alignment = { vertical:'middle', horizontal:'center' };
  ws.getRow(3).height = 28;

  const modules = [
    ['M01', 'Auth & Login',                      'Login, logout, forgot password, session',         'Auth'],
    ['M02', 'Today / Dashboard',                 'Today screen, dashboard KPIs, pipeline',          'Today'],
    ['M03', 'Leads — Full',                      'Industrial, Retail, TEaaS — CRUD + sub-resources','Leads'],
    ['M04', 'Tasks',                             'List, create, complete, filters',                 'Tasks'],
    ['M05', 'Collaboration',                     'Comments, Notes, Reminders',                      'Collab'],
    ['M06', 'Notifications',                     'List, mark read, navigate',                       'Notif'],
    ['M07', 'Directory / Search',                'People directory, global search',                 'Search'],
    ['M08', 'Files & Trash',                     'Upload, delete, restore from trash',              'Files'],
    ['M09', 'Field Activity / Attendance',       'Check-in, check-out, visits',                     'Field'],
    ['M10', 'Navigation & Cross-module',         'Tab navigation, back, deep links',                'Nav'],
  ];

  ws.getRow(5).height = 22;
  ['#','Module','Coverage','Sheet'].forEach((h,i)=>{
    hdr(ws, 5, 2+i, h, C.green, C.white, 10);
  });

  modules.forEach(([id, name, cov, sheet], i) => {
    const r = 6 + i;
    ws.getRow(r).height = 22;
    const bg = i % 2 === 0 ? C.offWhite : C.white;
    data(ws, r, 2, id,   C.darkGreen, C.white, true);
    data(ws, r, 3, name, bg, C.black, true);
    data(ws, r, 4, cov,  bg, C.darkGray);
    const link = ws.getCell(r, 5);
    link.value = { text: sheet, hyperlink: `#'${sheet}'!A1` };
    link.fill  = fill(bg);
    link.font  = font({ color:{argb:'FF'+C.blue}, underline:true });
    link.alignment = { vertical:'middle' };
    link.border = border();
  });

  ws.mergeCells('B17:C17');
  const note = ws.getCell('B17');
  note.value = 'Live API: https://gridv2api.clearenergy.ai/api/v1   |   App: Grid V2 (Expo)   |   Date: Dec 2026';
  note.fill  = fill(C.gray);
  note.font  = font({ size:9, color:{argb:'FF'+C.darkGray} });
  note.alignment = { horizontal:'center' };
}

// ── Column headers for test sheets ────────────────────────────────────────
const TEST_COLS = [
  { key:'id',    label:'TC ID',          width:9  },
  { key:'pri',   label:'Priority',       width:9  },
  { key:'title', label:'Test Title',     width:32 },
  { key:'pre',   label:'Pre-conditions', width:28 },
  { key:'nav',   label:'Navigation Path',width:30 },
  { key:'steps', label:'Test Steps',     width:48 },
  { key:'data',  label:'Test Data',      width:28 },
  { key:'exp',   label:'Expected Result',width:35 },
  { key:'act',   label:'Actual Result',  width:30 },
  { key:'status',label:'Status',         width:10 },
  { key:'notes', label:'Notes / Bug ID', width:22 },
];

function makeTestSheet(name, tabColor, title, cases) {
  const ws = wb.addWorksheet(name, { tabColor:{argb:'FF'+tabColor} });

  TEST_COLS.forEach((c, i) => {
    ws.getColumn(i+1).width = c.width;
  });

  // Title row
  ws.mergeCells(1, 1, 1, TEST_COLS.length);
  const tr = ws.getCell(1,1);
  tr.value = title;
  tr.fill  = fill(tabColor);
  tr.font  = font({ bold:true, size:14, color:{argb:'FF'+C.white} });
  tr.alignment = { vertical:'middle', horizontal:'center' };
  ws.getRow(1).height = 36;

  // Column headers
  TEST_COLS.forEach((c, i) => {
    hdr(ws, 2, i+1, c.label, C.darkGreen, C.white, 9);
  });
  ws.getRow(2).height = 24;

  // Data rows
  cases.forEach((tc, idx) => {
    const r = idx + 3;
    ws.getRow(r).height = tc.steps.split('\n').length * 14 + 8;
    const bg = idx % 2 === 0 ? C.offWhite : C.white;

    data(ws, r, 1,  tc.id,    tabColor, C.white, true);
    tag(ws,  r, 2,  tc.pri,   tc.pri==='P1'?'red':tc.pri==='P2'?'org':'gry');
    data(ws, r, 3,  tc.title, bg, C.black, true);
    data(ws, r, 4,  tc.pre,   bg, C.darkGray);
    data(ws, r, 5,  tc.nav,   bg, C.blue);
    data(ws, r, 6,  tc.steps, bg, C.black);
    data(ws, r, 7,  tc.data,  C.yellow, '5D4037');
    data(ws, r, 8,  tc.exp,   C.lightGreen, C.green);
    data(ws, r, 9,  '',       C.white, C.black);
    // Status dropdown cell
    const sc = ws.getCell(r, 10);
    sc.value = '';
    sc.fill  = fill(C.white);
    sc.font  = font({ size:10 });
    sc.alignment = { vertical:'middle', horizontal:'center' };
    sc.border = border();
    ws.getCell(r, 11).fill = fill(C.white);
    ws.getCell(r, 11).border = border();
    ws.getCell(r, 11).font = font({ size:9, color:{argb:'FF'+C.darkGray} });
  });

  // Freeze top 2 rows
  ws.views = [{ state:'frozen', ySplit:2 }];
}

// ══════════════════════════════════════════════════════════════════════════════
// M01 — AUTH
// ══════════════════════════════════════════════════════════════════════════════
const authCases = [
  {
    id:'A-01', pri:'P1',
    title:'Login with valid credentials',
    pre:'App installed, internet connected, account exists',
    nav:'Open App → Login screen loads automatically',
    steps:'1. Open the app\n2. Enter email: admin@clearenergy.ai\n3. Enter password: (your password)\n4. Tap "Sign in" button',
    data:'Email: admin@clearenergy.ai\nPassword: Grid@1234',
    exp:'Loading spinner shown → Today screen opens → User avatar visible in top-right corner',
  },
  {
    id:'A-02', pri:'P1',
    title:'Login with wrong password',
    pre:'App on Login screen',
    nav:'Login screen',
    steps:'1. Enter email: admin@clearenergy.ai\n2. Enter wrong password: wrongpass\n3. Tap "Sign in"',
    data:'Email: admin@clearenergy.ai\nPassword: wrongpass',
    exp:'Red error box appears: "Invalid email or password" — user stays on login screen',
  },
  {
    id:'A-03', pri:'P1',
    title:'Login with empty fields',
    pre:'App on Login screen',
    nav:'Login screen',
    steps:'1. Leave email empty\n2. Leave password empty\n3. Tap "Sign in" button',
    data:'Email: (empty)\nPassword: (empty)',
    exp:'"Sign in" button is disabled / grayed — cannot tap it',
  },
  {
    id:'A-04', pri:'P2',
    title:'Login with invalid email format',
    pre:'App on Login screen',
    nav:'Login screen',
    steps:'1. Enter email: notanemail\n2. Enter any password\n3. Tap Sign in',
    data:'Email: notanemail\nPassword: test1234',
    exp:'API returns error or button stays disabled — invalid email not accepted',
  },
  {
    id:'A-05', pri:'P1',
    title:'Forgot password — request reset',
    pre:'App on Login screen',
    nav:'Login screen → Tap "Forgot password?"',
    steps:'1. Tap "Forgot password?" link\n2. Forgot Password screen opens\n3. Enter email: admin@clearenergy.ai\n4. Tap "Send reset link"',
    data:'Email: admin@clearenergy.ai',
    exp:'Success message shown: "Check your email for reset instructions"',
  },
  {
    id:'A-06', pri:'P1',
    title:'Logout from app',
    pre:'User is logged in',
    nav:'Bottom tabs → More → Profile (avatar top-right) → Logout',
    steps:'1. Tap "More" in bottom tab bar\n2. Tap your profile avatar (top-right)\n3. Scroll down to find "Logout"\n4. Tap Logout\n5. Confirm if prompted',
    data:'(none)',
    exp:'Session cleared → Login screen shown → "You have been signed out" or login form appears',
  },
  {
    id:'A-07', pri:'P1',
    title:'Session persists after app restart',
    pre:'User logged in successfully',
    nav:'Close app completely → Reopen app',
    steps:'1. Login successfully\n2. Close the app (swipe away from recents)\n3. Reopen the Grid V2 app',
    data:'(none)',
    exp:'App opens directly to Today screen — does NOT show login screen again',
  },
  {
    id:'A-08', pri:'P2',
    title:'Auto-logout on session expiry',
    pre:'User logged in',
    nav:'Any screen',
    steps:'1. User is on any screen\n2. Session expires on server (or revoke from web)\n3. Perform any action (pull to refresh or navigate)',
    data:'(none)',
    exp:'App shows login screen automatically with message "Session expired"',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
// M02 — TODAY / DASHBOARD
// ══════════════════════════════════════════════════════════════════════════════
const todayCases = [
  {
    id:'T-01', pri:'P1',
    title:'Today screen loads with live data',
    pre:'Logged in as any user',
    nav:'Bottom tabs → Today (house icon)',
    steps:'1. Tap "Today" tab at bottom\n2. Wait for screen to load\n3. Check greeting at top (Good morning/afternoon/evening)\n4. Check date shown is today\'s date',
    data:'Date: current date\nUser: logged-in user',
    exp:'Today screen shows greeting, correct date, week strip, inbox items — no blank/error state',
  },
  {
    id:'T-02', pri:'P1',
    title:'Pull-to-refresh on Today screen',
    pre:'Today screen is open',
    nav:'Today screen → pull down',
    steps:'1. On Today screen\n2. Pull down from top of screen\n3. Release to refresh',
    data:'(none)',
    exp:'Loading indicator shown → data refreshes from live API → updated content shown',
  },
  {
    id:'T-03', pri:'P2',
    title:'Needs You inbox items appear',
    pre:'There are overdue follow-ups or pending items',
    nav:'Today screen → Needs You section',
    steps:'1. Open Today screen\n2. Look for "Needs You" section\n3. Tap an inbox item',
    data:'(none — depends on live data)',
    exp:'Inbox items list shows. Tapping an item navigates to that lead/task detail',
  },
  {
    id:'T-04', pri:'P1',
    title:'Dashboard loads with KPI tiles',
    pre:'Logged in as Admin or Manager',
    nav:'Bottom tabs → More → Dashboard',
    steps:'1. Tap "More" in bottom tabs\n2. Tap "Dashboard"\n3. Wait for data to load\n4. Check 4 KPI tiles: Leads Created, Proposals, Won, Saving/Yr',
    data:'(live data)',
    exp:'4 KPI tiles show numbers. Period chips (Today/Yesterday/Last week/3mo/6mo/12m) are visible',
  },
  {
    id:'T-05', pri:'P1',
    title:'Dashboard period filter changes data',
    pre:'Dashboard screen open',
    nav:'Dashboard → period chip row at top',
    steps:'1. Open Dashboard\n2. Tap "Last week" chip\n3. Observe KPI tile values\n4. Tap "3 mo" chip\n5. Observe values change',
    data:'Period chips: Today, Yesterday, Last week, 3 mo, 6 mo, 12 m',
    exp:'Each chip press triggers API call → KPI numbers update to match selected period',
  },
  {
    id:'T-06', pri:'P1',
    title:'Dashboard TODAY section tiles work',
    pre:'Dashboard screen open',
    nav:'Dashboard → TODAY section (Tasks Overdue, Follow-ups Overdue, Checked In, Approvals)',
    steps:'1. Open Dashboard\n2. Scroll to "TODAY" section\n3. Tap "Tasks Overdue" tile\n4. Go back\n5. Tap "Follow-ups Overdue" tile\n6. Go back\n7. Tap "Checked In" tile\n8. Go back\n9. Tap "Approvals" tile',
    data:'(live data)',
    exp:'Each tile tap navigates to relevant screen (Tasks/Follow-ups/Field Activity/Leaves) — NOT blank screen',
  },
  {
    id:'T-07', pri:'P2',
    title:'Pipeline by Stage section expands',
    pre:'Dashboard screen open',
    nav:'Dashboard → scroll to Pipeline by Stage',
    steps:'1. Open Dashboard\n2. Scroll down to "PIPELINE BY STAGE"\n3. Tap the section header to expand/collapse',
    data:'(none)',
    exp:'Pipeline section expands showing stages with counts and horizontal bars',
  },
  {
    id:'T-08', pri:'P2',
    title:'Sales Engineers leaderboard sorts',
    pre:'Dashboard screen, Admin/Manager role',
    nav:'Dashboard → Sales Engineers section',
    steps:'1. Open Dashboard\n2. Scroll to "SALES ENGINEERS" section\n3. Tap "Won" sort chip\n4. Tap "Name" sort chip\n5. Tap "State" sort chip',
    data:'Sort options: Leads, Won, Name, State',
    exp:'Team list reorders according to selected sort — Leads chip is default (green/active)',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
// M03 — LEADS
// ══════════════════════════════════════════════════════════════════════════════
const leadsCases = [
  {
    id:'L-01', pri:'P1',
    title:'Industrial leads list loads',
    pre:'Logged in',
    nav:'Bottom tabs → Leads → Industrial tab',
    steps:'1. Tap "Leads" in bottom tab bar\n2. Tap "Industrial" tab (default)\n3. Wait for list to load\n4. Scroll through list',
    data:'(live data)',
    exp:'List of industrial leads shown with company name, stage badge, assignee. Pull to refresh works',
  },
  {
    id:'L-02', pri:'P1',
    title:'Retail leads list loads',
    pre:'Logged in',
    nav:'Leads screen → Retail tab',
    steps:'1. Open Leads\n2. Tap "Retail" tab\n3. Wait for load',
    data:'(live data)',
    exp:'Retail leads list appears with correct data',
  },
  {
    id:'L-03', pri:'P1',
    title:'TEaaS leads list loads',
    pre:'Logged in',
    nav:'Leads screen → TEaaS tab',
    steps:'1. Open Leads\n2. Tap "TEaaS" tab\n3. Wait for load',
    data:'(live data)',
    exp:'TEaaS leads list appears',
  },
  {
    id:'L-04', pri:'P1',
    title:'Create new Industrial lead',
    pre:'Logged in with lead create permission',
    nav:'Leads → Industrial → tap + FAB button',
    steps:'1. Open Leads → Industrial\n2. Tap the green + (FAB) button\n3. Fill: Company Name = "Test Solar Co"\n4. Fill: City = "Hyderabad"\n5. Fill: State = "Telangana"\n6. Select Contact Name\n7. Fill phone: 9000000001\n8. Tap "Create Lead"',
    data:'Company: Test Solar Co\nCity: Hyderabad\nState: Telangana\nPhone: 9000000001',
    exp:'Lead created → navigated to lead detail page → lead appears in Industrial list',
  },
  {
    id:'L-05', pri:'P1',
    title:'Open lead detail page',
    pre:'At least one lead exists in list',
    nav:'Leads → Industrial → tap any lead row',
    steps:'1. Open Leads → Industrial list\n2. Tap any lead in the list\n3. Wait for detail to load\n4. Check all sections: Overview, Timeline, Follow-ups, Tasks, Comments',
    data:'(any existing lead)',
    exp:'Lead detail page loads with company name in header. All tabs visible and tappable',
  },
  {
    id:'L-06', pri:'P1',
    title:'Update lead stage',
    pre:'Lead detail page open',
    nav:'Lead detail → Overview tab → Stage field',
    steps:'1. Open any lead detail\n2. Tap the Stage field or stage badge\n3. Select new stage e.g. "Proposal Sent"\n4. Confirm save',
    data:'Stage options: New, Site Survey, Proposal Sent, Negotiation, Won, Lost',
    exp:'Stage updates → badge color changes on detail page → list shows updated stage',
  },
  {
    id:'L-07', pri:'P1',
    title:'Create follow-up on a lead',
    pre:'Lead detail page open',
    nav:'Lead detail → Follow-ups tab → + button',
    steps:'1. Open lead detail\n2. Tap "Follow-ups" tab\n3. Tap + or "Add Follow-up"\n4. Set follow-up date to tomorrow\n5. Add note: "Call regarding proposal"\n6. Save',
    data:'Date: tomorrow\nNote: Call regarding proposal',
    exp:'Follow-up created → appears in follow-ups list with date and note',
  },
  {
    id:'L-08', pri:'P1',
    title:'Create contact log on a lead',
    pre:'Lead detail page open',
    nav:'Lead detail → Timeline/Contact Logs → + add log',
    steps:'1. Open lead detail\n2. Find Contact Logs section\n3. Tap "Add Contact Log"\n4. Select type: Phone Call\n5. Add notes: "Discussed proposal terms"\n6. Save',
    data:'Type: Phone Call\nNotes: Discussed proposal terms',
    exp:'Contact log saved → appears in timeline with timestamp and type',
  },
  {
    id:'L-09', pri:'P2',
    title:'Add comment on a lead',
    pre:'Lead detail page open',
    nav:'Lead detail → Comments tab → type comment',
    steps:'1. Open lead detail\n2. Tap "Comments" tab\n3. Tap comment input box\n4. Type: "Following up next week"\n5. Tap Send/Post',
    data:'Comment: Following up next week',
    exp:'Comment posted → appears in comments list with your name and timestamp',
  },
  {
    id:'L-10', pri:'P2',
    title:'Create reminder on a lead',
    pre:'Lead detail page open',
    nav:'Lead detail → Reminders section → + add reminder',
    steps:'1. Open lead detail\n2. Find Reminders section\n3. Tap "Add Reminder"\n4. Set date/time: tomorrow 10:00 AM\n5. Add note: "Call client"\n6. Save',
    data:'Time: tomorrow 10:00 AM\nNote: Call client',
    exp:'Reminder created → shows in reminders list',
  },
  {
    id:'L-11', pri:'P2',
    title:'Search leads by company name',
    pre:'Leads screen open',
    nav:'Leads → search bar at top',
    steps:'1. Open Leads screen\n2. Tap search bar\n3. Type company name e.g. "Codeplaced"\n4. Wait for results',
    data:'Search: Codeplaced',
    exp:'Filtered list shows only leads matching "Codeplaced"',
  },
  {
    id:'L-12', pri:'P2',
    title:'Filter leads by stage',
    pre:'Leads list screen open',
    nav:'Leads → Filters button',
    steps:'1. Open Leads → Industrial\n2. Tap "Filters" button\n3. Select Stage = "New"\n4. Apply filter',
    data:'Filter: Stage = New',
    exp:'List shows only leads with "New" stage — count updates',
  },
  {
    id:'L-13', pri:'P1',
    title:'View lead estimate tab',
    pre:'Lead detail page open',
    nav:'Lead detail → Estimate tab',
    steps:'1. Open any Industrial lead detail\n2. Tap "Estimate" tab\n3. Check if estimate data loads',
    data:'(live lead data)',
    exp:'Estimate tab shows capacity, units, saving per year calculations',
  },
  {
    id:'L-14', pri:'P3',
    title:'Delete a lead',
    pre:'Test lead exists, Admin role',
    nav:'Lead detail → 3-dot menu → Delete',
    steps:'1. Open test lead detail (Test Solar Co)\n2. Tap the 3-dot menu (top right)\n3. Tap "Delete"\n4. Confirm deletion',
    data:'Lead: Test Solar Co (created in L-04)',
    exp:'Lead deleted → navigated back to list → lead no longer appears',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
// M04 — TASKS
// ══════════════════════════════════════════════════════════════════════════════
const tasksCases = [
  {
    id:'TK-01', pri:'P1',
    title:'Tasks list loads from API',
    pre:'Logged in',
    nav:'Bottom tabs → Tasks (checkbox icon)',
    steps:'1. Tap "Tasks" in bottom tab bar\n2. Wait for list to load\n3. Check status bar: "Showing X of Y tasks"',
    data:'(live data)',
    exp:'Tasks list loads — count shown is accurate. To-Do / This Week / In Progress / Done columns visible',
  },
  {
    id:'TK-02', pri:'P1',
    title:'Create a new task',
    pre:'Tasks screen open',
    nav:'Tasks → tap + (FAB) button',
    steps:'1. Open Tasks screen\n2. Tap green + button (bottom right)\n3. Fill Task Title: "Test Task Dec"\n4. Set Due Date: tap "Today" chip\n5. Set Priority: Medium\n6. Assign To: yourself (Administrator)\n7. Tap "Create task"',
    data:'Title: Test Task Dec\nDue: Today\nPriority: Medium\nAssignee: Administrator',
    exp:'Modal closes → task appears in To-Do list → count increases by 1',
  },
  {
    id:'TK-03', pri:'P1',
    title:'Task count is accurate',
    pre:'Tasks screen with tasks loaded',
    nav:'Tasks screen',
    steps:'1. Open Tasks screen\n2. Read "Showing X of Y tasks" text\n3. Count visible tasks in all columns manually\n4. Compare counts',
    data:'(live data)',
    exp:'Number shown in header matches the actual number of task cards displayed',
  },
  {
    id:'TK-04', pri:'P1',
    title:'Open task detail',
    pre:'At least one task in list',
    nav:'Tasks → tap any task card',
    steps:'1. Open Tasks screen\n2. Tap any task card\n3. Task detail screen opens',
    data:'(any existing task)',
    exp:'Task detail shows title, due date, priority, assignee, notes, comments section',
  },
  {
    id:'TK-05', pri:'P1',
    title:'Mark task as complete',
    pre:'Task detail open (or list)',
    nav:'Tasks → task detail → Mark Complete button',
    steps:'1. Open any task\n2. Find "Mark Complete" or status update\n3. Change status to "Done"\n4. Save',
    data:'(any incomplete task)',
    exp:'Task moves to "Done" column → Done count increases',
  },
  {
    id:'TK-06', pri:'P2',
    title:'Filter tasks by priority',
    pre:'Tasks screen open',
    nav:'Tasks → Priority filter chip',
    steps:'1. Open Tasks\n2. Tap "Priority" filter\n3. Select "Urgent"\n4. Observe list',
    data:'Priority: Urgent',
    exp:'Only urgent priority tasks shown — other tasks hidden',
  },
  {
    id:'TK-07', pri:'P2',
    title:'Sort tasks',
    pre:'Tasks screen open',
    nav:'Tasks → Sort chips (Due, Priority, Age, Task, Assignee)',
    steps:'1. Open Tasks\n2. Tap "Due" sort chip\n3. Check order\n4. Tap "Priority" chip\n5. Check order changes',
    data:'(none)',
    exp:'Task list reorders based on selected sort key',
  },
  {
    id:'TK-08', pri:'P2',
    title:'Link task to lead (customer)',
    pre:'New task modal open',
    nav:'Tasks → + → Customer/Lead field → tap to open picker',
    steps:'1. Open new task modal\n2. Tap "CUSTOMER / LEAD" field\n3. "Link customer / lead" sheet opens at bottom\n4. Select a lead from list\n5. Confirm\n6. Create task',
    data:'Lead: Codeplaced (or any existing lead)',
    exp:'Task created with lead linked — task appears in lead\'s task tab too',
  },
  {
    id:'TK-09', pri:'P2',
    title:'Set reminder on task',
    pre:'Task detail open',
    nav:'Task detail → bell icon → set reminder',
    steps:'1. Open task detail\n2. Tap the bell icon (reminder)\n3. Set time: tomorrow 09:00 AM\n4. Save reminder',
    data:'Reminder: tomorrow 09:00',
    exp:'Reminder created → bell icon shows active state',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
// M05 — COLLABORATION (Comments, Notes, Reminders)
// ══════════════════════════════════════════════════════════════════════════════
const collabCases = [
  {
    id:'CO-01', pri:'P1',
    title:'Add comment on a lead',
    pre:'Lead detail open, Comments tab selected',
    nav:'Leads → any lead → Comments tab → type in comment box',
    steps:'1. Open any lead detail\n2. Tap "Comments" tab\n3. Tap comment input at bottom\n4. Type: "Client confirmed meeting for next week"\n5. Tap Send button',
    data:'Comment: Client confirmed meeting for next week',
    exp:'Comment posted → appears at bottom of list with your avatar, name, and timestamp',
  },
  {
    id:'CO-02', pri:'P2',
    title:'Edit own comment',
    pre:'At least one comment exists that you posted',
    nav:'Lead → Comments tab → long press your comment → Edit',
    steps:'1. Open lead comments\n2. Long press your own comment\n3. Tap "Edit"\n4. Change text to "Client confirmed — meeting on Monday"\n5. Save',
    data:'New text: Client confirmed — meeting on Monday',
    exp:'Comment updated with new text and "(edited)" indicator',
  },
  {
    id:'CO-03', pri:'P2',
    title:'Delete own comment',
    pre:'Comment exists that you posted',
    nav:'Lead → Comments tab → long press your comment → Delete',
    steps:'1. Open lead comments\n2. Long press your comment\n3. Tap "Delete"\n4. Confirm deletion',
    data:'(none)',
    exp:'Comment removed from list',
  },
  {
    id:'CO-04', pri:'P2',
    title:'React to a comment (emoji reaction)',
    pre:'Comment exists in lead',
    nav:'Lead → Comments tab → long press any comment → React',
    steps:'1. Open lead comments\n2. Long press any comment\n3. Tap emoji/reaction button\n4. Select thumbs up 👍',
    data:'Reaction: 👍',
    exp:'Reaction count shown below comment e.g. "👍 1"',
  },
  {
    id:'CO-05', pri:'P1',
    title:'Add note on a lead',
    pre:'Lead detail open',
    nav:'Lead detail → Notes section → + Add Note',
    steps:'1. Open lead detail\n2. Find Notes section\n3. Tap "+ Add Note"\n4. Type: "Client interested in 50kW rooftop solution"\n5. Save',
    data:'Note: Client interested in 50kW rooftop solution',
    exp:'Note saved → appears in notes list with timestamp',
  },
  {
    id:'CO-06', pri:'P2',
    title:'Edit note',
    pre:'Note exists on a lead',
    nav:'Lead → Notes → tap note → Edit',
    steps:'1. Open notes on a lead\n2. Tap your note\n3. Tap Edit\n4. Update text: "Client interested in 100kW rooftop solution"\n5. Save',
    data:'Updated: Client interested in 100kW rooftop solution',
    exp:'Note text updated',
  },
  {
    id:'CO-07', pri:'P1',
    title:'Create reminder from lead',
    pre:'Lead detail open',
    nav:'Lead detail → Reminders → + Add Reminder',
    steps:'1. Open lead detail\n2. Find Reminders\n3. Tap + Add Reminder\n4. Set date: tomorrow\n5. Set time: 11:00 AM\n6. Note: "Send proposal PDF"\n7. Save',
    data:'Date: tomorrow\nTime: 11:00 AM\nNote: Send proposal PDF',
    exp:'Reminder created → shows in reminders list → bell count on lead increases',
  },
  {
    id:'CO-08', pri:'P2',
    title:'Cancel/delete a reminder',
    pre:'Reminder exists on a lead',
    nav:'Lead detail → Reminders → tap reminder → Cancel',
    steps:'1. Open lead reminders\n2. Tap an existing reminder\n3. Tap "Cancel Reminder" or delete\n4. Confirm',
    data:'(none)',
    exp:'Reminder removed from list',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
// M06 — NOTIFICATIONS
// ══════════════════════════════════════════════════════════════════════════════
const notifCases = [
  {
    id:'N-01', pri:'P1',
    title:'Notifications screen loads',
    pre:'Logged in',
    nav:'Any screen → tap bell icon (top right header)',
    steps:'1. Tap the bell icon in any screen header\n2. Notifications list opens\n3. Check unread items are highlighted',
    data:'(live notifications)',
    exp:'Notifications list loads. Unread items have different background. Badge count matches unread count',
  },
  {
    id:'N-02', pri:'P1',
    title:'Unread notification badge shows count',
    pre:'There are unread notifications',
    nav:'Any screen with header bell icon',
    steps:'1. Look at the bell icon in the header\n2. Check if there\'s a red badge number\n3. Open notifications\n4. Badge count should match unread count',
    data:'(live data)',
    exp:'Badge number on bell icon matches number of unread notifications in the list',
  },
  {
    id:'N-03', pri:'P1',
    title:'Mark notification as read',
    pre:'Unread notifications exist',
    nav:'Notifications screen → tap an unread notification',
    steps:'1. Open Notifications\n2. Tap an unread notification (highlighted)\n3. If it navigates away — come back to notifications\n4. Check if that notification is now marked read',
    data:'(any unread notification)',
    exp:'Notification marked as read → no longer highlighted → badge count decreases by 1',
  },
  {
    id:'N-04', pri:'P2',
    title:'Mark all notifications as read',
    pre:'Multiple unread notifications exist',
    nav:'Notifications screen → "Mark all read" button',
    steps:'1. Open Notifications with multiple unread\n2. Find "Mark all read" button (top-right or header)\n3. Tap it',
    data:'(none)',
    exp:'All notifications marked read → list shows no highlights → bell badge disappears',
  },
  {
    id:'N-05', pri:'P2',
    title:'Navigate to entity from notification',
    pre:'Notifications screen open',
    nav:'Notifications → tap notification with lead/task reference',
    steps:'1. Open Notifications\n2. Find a notification related to a lead or task\n3. Tap it',
    data:'(live notification data)',
    exp:'App navigates to the linked lead/task detail screen',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
// M07 — DIRECTORY / SEARCH
// ══════════════════════════════════════════════════════════════════════════════
const searchCases = [
  {
    id:'S-01', pri:'P1',
    title:'Global search returns results',
    pre:'Logged in, leads/tasks exist',
    nav:'Any screen → tap search icon (magnifier) or Search in More',
    steps:'1. Open Search screen\n2. Type a company name e.g. "Codeplaced"\n3. Wait for results',
    data:'Query: Codeplaced',
    exp:'Search results appear showing matching leads — name, type, stage visible',
  },
  {
    id:'S-02', pri:'P1',
    title:'Search with no results',
    pre:'Search screen open',
    nav:'Search screen',
    steps:'1. Open Search\n2. Type nonsense query: "xyzzy12345"\n3. Wait for results',
    data:'Query: xyzzy12345',
    exp:'"No results found" empty state shown — no crash',
  },
  {
    id:'S-03', pri:'P2',
    title:'Search for employee/team member',
    pre:'People directory accessible',
    nav:'More → People → Directory tab',
    steps:'1. Open More\n2. Tap People\n3. Directory tab is default\n4. Type name in search bar e.g. "Naveen"\n5. Check results',
    data:'Query: Naveen',
    exp:'Team member "Naveen Kumar S" appears in results with title and contact info',
  },
  {
    id:'S-04', pri:'P2',
    title:'People — Attendance tab (Today)',
    pre:'Manager or Admin role',
    nav:'More → People → Attendance tab',
    steps:'1. Open More → People\n2. Tap "Today" or "Attendance" tab\n3. View team check-in status\n4. Tap filter chips (Office, Field, Absent)',
    data:'(live attendance data)',
    exp:'Team members listed with check-in time and status tags (On duty / Late / Leave / Absent)',
  },
  {
    id:'S-05', pri:'P2',
    title:'Navigate to employee profile',
    pre:'People directory open',
    nav:'More → People → tap any person',
    steps:'1. Open People\n2. Tap any team member\n3. Profile screen opens',
    data:'(any team member)',
    exp:'Profile shows name, title, phone, email, join date, base location',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
// M08 — FILES & TRASH
// ══════════════════════════════════════════════════════════════════════════════
const filesCases = [
  {
    id:'F-01', pri:'P2',
    title:'Upload file/photo to a lead',
    pre:'Lead detail open, file access permission granted',
    nav:'Lead detail → Attachments/Files section → Upload',
    steps:'1. Open any lead detail\n2. Find Files/Attachments section\n3. Tap "Upload" or attach icon\n4. Choose a photo from gallery\n5. Confirm upload',
    data:'File: any photo from device gallery',
    exp:'File uploaded → appears in lead\'s files section with filename and size',
  },
  {
    id:'F-02', pri:'P2',
    title:'Delete a file → goes to trash',
    pre:'File exists on a lead',
    nav:'Lead detail → Files → long press file → Delete',
    steps:'1. Open lead files\n2. Long press or tap delete on a file\n3. Confirm deletion',
    data:'(any uploaded file)',
    exp:'File removed from lead → moved to Trash (not permanently deleted)',
  },
  {
    id:'F-03', pri:'P2',
    title:'View trash and restore file',
    pre:'File has been deleted (from F-02)',
    nav:'More → Trash',
    steps:'1. Open More\n2. Tap "Trash" or find trash section\n3. Deleted file should appear\n4. Tap "Restore"\n5. Confirm',
    data:'(file deleted in F-02)',
    exp:'File restored → returns to original lead → no longer in trash',
  },
  {
    id:'F-04', pri:'P3',
    title:'Permanently delete from trash',
    pre:'File exists in trash',
    nav:'More → Trash → tap file → Delete Forever',
    steps:'1. Open Trash\n2. Find a file\n3. Tap "Delete Forever" or permanent delete\n4. Confirm',
    data:'(any trashed file)',
    exp:'File permanently removed — cannot be restored',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
// M09 — FIELD ACTIVITY / ATTENDANCE
// ══════════════════════════════════════════════════════════════════════════════
const fieldCases = [
  {
    id:'FA-01', pri:'P1',
    title:'Start working day (Check-in)',
    pre:'Logged in, location permission GRANTED',
    nav:'Bottom tabs → More → Field Activity → Duty tab',
    steps:'1. Tap "More" in bottom tabs\n2. Tap "Field Activity"\n3. Duty tab is shown by default\n4. WORKING DAY card shows "Not checked in yet"\n5. Tap office picker → select your office e.g. "Head Office"\n6. Tap "Start my day"',
    data:'Office: Head Office (or any available office)',
    exp:'Status badge changes to "On duty" (green) → card shows "On duty since HH:MM" → Distance/Visits/At sites metrics appear',
  },
  {
    id:'FA-02', pri:'P1',
    title:'End working day (Check-out)',
    pre:'Already checked in (FA-01 done)',
    nav:'Field Activity → Duty tab → End my day',
    steps:'1. Open Field Activity → Duty tab\n2. Tap "End my day" button\n3. Confirmation prompt appears: "End working day now?"\n4. Tap "Confirm end day"',
    data:'(none)',
    exp:'Status changes to "Done" (blue) → shows "Day finished · HH:MM -> HH:MM" with start and end times',
  },
  {
    id:'FA-03', pri:'P1',
    title:'Location permission required',
    pre:'Location permission DENIED',
    nav:'Field Activity → Setup tab',
    steps:'1. Open Field Activity\n2. Tap "Setup" tab (3rd tab)\n3. See location permission toggle\n4. Enable location permission',
    data:'(none)',
    exp:'Setup tab shows location permission switches. Enabling opens device settings for permission grant',
  },
  {
    id:'FA-04', pri:'P2',
    title:'Check-in visit at customer site',
    pre:'Checked in for the day (On duty)',
    nav:'Field Activity → Duty tab → Visit a Customer',
    steps:'1. Open Field Activity → Duty tab\n2. Find "Visit a Customer" section\n3. Search for a lead e.g. "Codeplaced"\n4. Select the lead\n5. Tap "Check in at site"',
    data:'Lead: Codeplaced',
    exp:'Visit check-in recorded → Active visit shown on duty tab with lead name and site',
  },
  {
    id:'FA-05', pri:'P2',
    title:'Manager: view live team map',
    pre:'Admin or Manager role, team members checked in',
    nav:'Field Activity → Live map tab (Manager view)',
    steps:'1. Open Field Activity as Manager\n2. Manager view shows "Live" tab by default\n3. Live map canvas shows team member locations\n4. Tap a team member pin',
    data:'(live field data)',
    exp:'Team map shows all checked-in reps with color-coded status (visit/travel/idle)',
  },
  {
    id:'FA-06', pri:'P2',
    title:'Manager: view check-ins list',
    pre:'Admin or Manager role',
    nav:'Field Activity → Check-ins tab',
    steps:'1. Open Field Activity as Manager\n2. Tap "Check-ins" tab\n3. Filter by: Office, Field, Attention\n4. Search a team member name',
    data:'(live data)',
    exp:'Team check-in list shows all members, their check-in time, office, and status',
  },
];

// ══════════════════════════════════════════════════════════════════════════════
// M10 — NAVIGATION
// ══════════════════════════════════════════════════════════════════════════════
const navCases = [
  {
    id:'NAV-01', pri:'P1',
    title:'Bottom tab navigation works',
    pre:'Logged in',
    nav:'Bottom tab bar',
    steps:'1. Tap "Today" tab → Today screen opens\n2. Tap "Tasks" tab → Tasks screen opens\n3. Tap "Leads" tab → Leads screen opens\n4. Tap "Vendors" tab → Vendors screen opens\n5. Tap "More" tab → More menu opens',
    data:'(none)',
    exp:'Each tab shows correct screen. Active tab highlighted green. No blank screens',
  },
  {
    id:'NAV-02', pri:'P1',
    title:'Back navigation works everywhere',
    pre:'Logged in, on a detail screen',
    nav:'Any detail screen → back arrow (top left)',
    steps:'1. Open any lead detail\n2. Tap back arrow (←) top left\n3. Should return to list\n4. Open task detail\n5. Tap back → return to tasks list',
    data:'(none)',
    exp:'Back arrow on every screen returns to previous screen — no dead ends',
  },
  {
    id:'NAV-03', pri:'P1',
    title:'More menu items all navigate correctly',
    pre:'Logged in',
    nav:'More tab → each menu item',
    steps:'1. Open More tab\n2. Tap each menu item one by one:\n   - Dashboard\n   - Follow-ups\n   - Field Activity\n   - People\n   - Notifications\n   - Reports\n3. Verify each opens correct screen\n4. Back works from each',
    data:'(none)',
    exp:'Every More menu item opens its screen — no "not yet connected" blank screens',
  },
  {
    id:'NAV-04', pri:'P2',
    title:'Dashboard tiles navigate to correct screens',
    pre:'Dashboard open',
    nav:'Dashboard → TODAY section tiles',
    steps:'1. Open Dashboard\n2. Tap "Tasks Overdue" tile → Tasks screen\n3. Back → Tap "Follow-ups Overdue" → Follow-ups screen\n4. Back → Tap "Checked In" → Field Activity\n5. Back → Tap "Approvals" → Leaves screen',
    data:'(none)',
    exp:'Every tile navigates to correct screen — no blank "not yet connected" screen',
  },
  {
    id:'NAV-05', pri:'P1',
    title:'No crash on rapid tab switching',
    pre:'Logged in',
    nav:'Bottom tab bar',
    steps:'1. Rapidly tap between Today → Tasks → Leads → More → Today tabs\n2. Do this 10 times quickly',
    data:'(none)',
    exp:'App handles rapid navigation without crash or freeze',
  },
  {
    id:'NAV-06', pri:'P2',
    title:'Pull-to-refresh on all main screens',
    pre:'Logged in',
    nav:'Each main screen',
    steps:'1. On Today screen: pull down → release\n2. On Tasks screen: pull down → release\n3. On Leads list: pull down → release\n4. On Dashboard: pull down → release',
    data:'(none)',
    exp:'Each screen shows loading indicator and refreshes data from API',
  },
  {
    id:'NAV-07', pri:'P2',
    title:'Modal dismisses correctly',
    pre:'Any modal/sheet open',
    nav:'Tasks → + FAB → "Create Task" modal',
    steps:'1. Open "New task" modal\n2. Tap the X (close) button\n3. Modal dismisses\n4. Open modal again\n5. Tap outside/background area',
    data:'(none)',
    exp:'Modal closes cleanly — no data persists — list screen shows correctly',
  },
  {
    id:'NAV-08', pri:'P2',
    title:'Keyboard avoidance on forms',
    pre:'Any form screen with text input',
    nav:'Tasks → New Task modal → tap input fields',
    steps:'1. Open "New task" modal\n2. Tap the Task Title input\n3. Keyboard opens\n4. Check if form/button is still visible above keyboard',
    data:'(none)',
    exp:'Keyboard opens — form scrolls up so "Create task" button is still accessible — not hidden behind keyboard',
  },
];

// ── Build Sheets ───────────────────────────────────────────────────────────
makeCover();

makeTestSheet('Auth',   C.darkGreen,  'M01 — Authentication & Login',           authCases);
makeTestSheet('Today',  '1565C8',     'M02 — Today Screen & Dashboard',          todayCases);
makeTestSheet('Leads',  C.orange,     'M03 — Lead Management (Full)',             leadsCases);
makeTestSheet('Tasks',  C.purple,     'M04 — Tasks',                             tasksCases);
makeTestSheet('Collab', '00897B',     'M05 — Collaboration (Comments/Notes/Reminders)', collabCases);
makeTestSheet('Notif',  'E91E63',     'M06 — Notifications',                     notifCases);
makeTestSheet('Search', '0288D1',     'M07 — Directory & Search',                searchCases);
makeTestSheet('Files',  'F57C00',     'M08 — Files & Trash',                     filesCases);
makeTestSheet('Field',  '558B2F',     'M09 — Field Activity & Attendance',       fieldCases);
makeTestSheet('Nav',    '37474F',     'M10 — Navigation & Cross-module',         navCases);

// ── Summary sheet ──────────────────────────────────────────────────────────
function makeSummary() {
  const ws = wb.addWorksheet('SUMMARY', { tabColor:{argb:'FF'+C.teal} });
  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 12;
  ws.getColumn(3).width = 35;
  ws.getColumn(4).width = 10;
  ws.getColumn(5).width = 10;
  ws.getColumn(6).width = 10;
  ws.getColumn(7).width = 10;
  ws.getColumn(8).width = 10;

  ws.mergeCells('B2:H2');
  const h = ws.getCell('B2');
  h.value = 'PHASE 1 — TESTING SUMMARY';
  h.fill  = fill(C.darkGreen);
  h.font  = font({ bold:true, size:16, color:{argb:'FF'+C.white} });
  h.alignment = { vertical:'middle', horizontal:'center' };
  ws.getRow(2).height = 44;

  ['Module','Name','Total TCs','Pass','Fail','Skip','% Pass'].forEach((v,i) => {
    hdr(ws, 4, 2+i, v, C.green, C.white, 10);
  });
  ws.getRow(4).height = 22;

  const rows = [
    ['M01','Auth & Login',                     authCases.length],
    ['M02','Today / Dashboard',                todayCases.length],
    ['M03','Leads — Full',                     leadsCases.length],
    ['M04','Tasks',                            tasksCases.length],
    ['M05','Collaboration',                    collabCases.length],
    ['M06','Notifications',                    notifCases.length],
    ['M07','Directory / Search',               searchCases.length],
    ['M08','Files & Trash',                    filesCases.length],
    ['M09','Field Activity',                   fieldCases.length],
    ['M10','Navigation',                       navCases.length],
  ];

  let total = 0;
  rows.forEach(([id, name, cnt], i) => {
    const r = 5 + i;
    const bg = i % 2 === 0 ? C.offWhite : C.white;
    ws.getRow(r).height = 22;
    data(ws, r, 2, id,   C.darkGreen, C.white, true);
    data(ws, r, 3, name, bg, C.black, true);
    data(ws, r, 4, cnt,  bg, C.black, true);
    data(ws, r, 5, '',   C.pass);
    data(ws, r, 6, '',   C.fail);
    data(ws, r, 7, '',   C.skip);
    data(ws, r, 8, '',   bg);
    total += cnt;
  });

  const tr = 15 + 1;
  ws.getRow(tr).height = 24;
  data(ws, tr, 2, 'TOTAL', C.darkGreen, C.white, true);
  data(ws, tr, 3, 'All Modules', C.darkGreen, C.white, true);
  data(ws, tr, 4, total, C.darkGreen, C.white, true);

  ws.mergeCells(`B${tr+2}:H${tr+2}`);
  const note = ws.getCell(`B${tr+2}`);
  note.value = 'Instructions: Run each module tab → fill Actual Result → mark Status as PASS / FAIL / SKIP';
  note.fill  = fill(C.yellow);
  note.font  = font({ size:10, bold:true, color:{argb:'FF856404'} });
  note.alignment = { horizontal:'center', vertical:'middle' };
  ws.getRow(tr+2).height = 28;
}

makeSummary();

// ── Save ───────────────────────────────────────────────────────────────────
const fs = require('fs');
const dir = path.dirname(OUT);
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive:true });

wb.xlsx.writeFile(OUT).then(() => {
  console.log('\n✅  DONE →', OUT);
  const allCases = [
    ...authCases, ...todayCases, ...leadsCases, ...tasksCases, ...collabCases,
    ...notifCases, ...searchCases, ...filesCases, ...fieldCases, ...navCases,
  ];
  console.log(`📊  Total test cases: ${allCases.length}`);
  console.log(`    P1 Critical: ${allCases.filter(t=>t.pri==='P1').length}`);
  console.log(`    P2 Important: ${allCases.filter(t=>t.pri==='P2').length}`);
  console.log(`    P3 Nice-to-have: ${allCases.filter(t=>t.pri==='P3').length}`);
}).catch(e => {
  console.error('❌', e.message);
});
