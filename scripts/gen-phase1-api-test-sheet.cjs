#!/usr/bin/env node
/**
 * gen-phase1-api-test-sheet.cjs
 * Generates docs/testing/mobile/M10_Phase1_API_Testing.xlsx
 * Covers: Auth, Today/Dashboard, Leads module
 */

const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');
const fs = require('fs');

const OUT_DIR = path.join(__dirname, '..', 'docs', 'testing', 'mobile');
fs.mkdirSync(OUT_DIR, { recursive: true });
const OUT_FILE = path.join(OUT_DIR, 'M10_Phase1_API_Testing.xlsx');

const wb = new ExcelJS.Workbook();
wb.creator = 'Grid V2 Mobile';
wb.created = new Date();

// ─── Styles ───────────────────────────────────────────────────────────────────
const HDR = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B5E3F' } };
const HDR_FONT = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
const PASS = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD6EFDD' } };
const FAIL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE8E8' } };
const SKIP = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF3CD' } };
const BORDER = {
  top: { style: 'thin', color: { argb: 'FFCCC8BE' } },
  left: { style: 'thin', color: { argb: 'FFCCC8BE' } },
  bottom: { style: 'thin', color: { argb: 'FFCCC8BE' } },
  right: { style: 'thin', color: { argb: 'FFCCC8BE' } },
};

function makeSheet(name, columns, rows) {
  const ws = wb.addWorksheet(name);
  ws.columns = columns.map(c => ({ header: c.header, key: c.key, width: c.width || 20 }));

  // header row style
  ws.getRow(1).eachCell(cell => {
    cell.fill = HDR;
    cell.font = HDR_FONT;
    cell.alignment = { vertical: 'middle', wrapText: true };
    cell.border = BORDER;
  });
  ws.getRow(1).height = 28;

  rows.forEach((row, i) => {
    const r = ws.addRow(row);
    r.height = 22;
    r.eachCell(cell => {
      cell.alignment = { vertical: 'middle', wrapText: true };
      cell.border = BORDER;
      const v = String(cell.value || '');
      if (v === 'PASS') cell.fill = PASS;
      else if (v === 'FAIL') cell.fill = FAIL;
      else if (v === 'SKIP') cell.fill = SKIP;
    });
  });
  return ws;
}

// ══════════════════════════════════════════════════════════════════════════════
// Sheet 1 — Authentication APIs
// ══════════════════════════════════════════════════════════════════════════════
makeSheet(
  'Auth APIs',
  [
    { header: '#', key: 'num', width: 5 },
    { header: 'Test Case', key: 'test', width: 36 },
    { header: 'Endpoint', key: 'ep', width: 32 },
    { header: 'Method', key: 'method', width: 8 },
    { header: 'Input / Steps', key: 'input', width: 42 },
    { header: 'Expected Result', key: 'expected', width: 42 },
    { header: 'Mobile Service', key: 'service', width: 32 },
    { header: 'Result', key: 'result', width: 10 },
    { header: 'Notes', key: 'notes', width: 30 },
  ],
  [
    // Login
    { num: 1, test: 'Login — valid credentials', ep: '/auth/login', method: 'POST', input: 'email: valid@clearenergy.ai\npassword: correct (≥8 chars)', expected: '200 · { data: { user, csrfToken } }\nSession cookie set · CSRF stored in SecureStore\nRouter → /(app)', service: 'loginWithPassword()\nsrc/services/auth.ts', result: '', notes: '' },
    { num: 2, test: 'Login — wrong password', ep: '/auth/login', method: 'POST', input: 'email: valid@clearenergy.ai\npassword: wrongpass', expected: '401 · "Invalid credentials"\nError shown in login screen\nNo navigation', service: 'loginWithPassword()', result: '', notes: '' },
    { num: 3, test: 'Login — non-existent email', ep: '/auth/login', method: 'POST', input: 'email: nobody@clearenergy.ai\npassword: anypass', expected: '401 · "Invalid credentials"', service: 'loginWithPassword()', result: '', notes: '' },
    { num: 4, test: 'Login — empty email field', ep: '/auth/login', method: 'POST', input: 'email: (empty)\npassword: somepass', expected: 'Sign In button disabled (canSubmit = false)', service: 'UI validation in login.tsx', result: '', notes: '' },
    { num: 5, test: 'Login — password < 8 chars', ep: '/auth/login', method: 'POST', input: 'password: 1234567 (7 chars)', expected: 'Hint shown "Password must be at least 8 characters"\nButton disabled', service: 'UI validation', result: '', notes: '' },
    { num: 6, test: 'Login — loading state', ep: '/auth/login', method: 'POST', input: 'Submit valid credentials', expected: 'ActivityIndicator shown\nButton disabled while isLoading=true', service: 'useAuthStore.isLoading', result: '', notes: '' },
    { num: 7, test: 'Session restore — valid token', ep: '/auth/me', method: 'GET', input: 'App launch with CSRF stored in SecureStore', expected: '200 · user object returned\nuseAuthStore.user populated\nNavigates → /(app)', service: 'restoreSession()\nfetchCurrentUser()', result: '', notes: '' },
    { num: 8, test: 'Session restore — expired token', ep: '/auth/me', method: 'GET', input: 'App launch with invalid/expired CSRF', expected: '401 → CSRF cleared\nuseAuthStore.user = null\nNavigates → /(auth)/login', service: 'restoreSession()', result: '', notes: '' },
    { num: 9, test: 'Logout — signed-in user', ep: '/auth/logout', method: 'POST', input: 'Press Sign Out in profile', expected: '200 · { loggedOut: true }\nCSRF cleared · queryClient cleared\nNavigates → login', service: 'logoutSession()\nsignOut()', result: '', notes: '' },
    { num: 10, test: 'Get current user (/auth/me)', ep: '/auth/me', method: 'GET', input: 'User signed in', expected: '200 · { data: { id, email, fullName, roleCode, modulePermissions[] } }', service: 'fetchCurrentUser()', result: '', notes: '' },
    { num: 11, test: 'List sessions', ep: '/auth/sessions', method: 'GET', input: 'User signed in', expected: '200 · [ { id, createdAt, expiresAt } ]', service: 'listAuthSessions()', result: '', notes: '' },
    { num: 12, test: 'Revoke a session', ep: '/auth/sessions/:id', method: 'DELETE', input: 'Valid session id', expected: '200 · { revoked: true }', service: 'revokeAuthSession(id)', result: '', notes: '' },
    { num: 13, test: 'Forgot password — valid email', ep: '/auth/password/forgot', method: 'POST', input: 'email: valid@clearenergy.ai', expected: '200 · accepted: true\nInfo message shown\nStep → "reset"', service: 'requestPasswordForgot()', result: '', notes: '' },
    { num: 14, test: 'Forgot password — unknown email', ep: '/auth/password/forgot', method: 'POST', input: 'email: notexist@test.com', expected: '200 · accepted: true (backend never reveals account existence)', service: 'requestPasswordForgot()', result: '', notes: '' },
    { num: 15, test: 'Reset password — valid token', ep: '/auth/password/reset', method: 'POST', input: 'resetToken: valid one-time token\nnewPassword: NewPass123', expected: '200 · { reset: true }\nStep → "done" · navigate → login', service: 'confirmPasswordReset()', result: '', notes: '' },
    { num: 16, test: 'Reset password — invalid token', ep: '/auth/password/reset', method: 'POST', input: 'resetToken: badtoken', expected: '400 · "Reset token invalid or expired"\nError shown', service: 'confirmPasswordReset()', result: '', notes: '' },
    { num: 17, test: 'Change password — correct current', ep: '/auth/password/change', method: 'POST', input: 'currentPassword: correct\nnewPassword: NewPass123', expected: '200 · { changed: true }\nSessions cleared · navigate → login', service: 'changeCurrentPassword()', result: '', notes: '' },
    { num: 18, test: 'Change password — wrong current', ep: '/auth/password/change', method: 'POST', input: 'currentPassword: wrong', expected: '401 · "Current password is incorrect"', service: 'changeCurrentPassword()', result: '', notes: '' },
    { num: 19, test: 'Session expiry auto-logout', ep: 'Any protected API', method: 'ANY', input: 'Session cookie expired on server', expected: '401 → setUnauthorizedHandler fires\nuser=null, error="Your session has expired"\nNavigates → login', service: 'setUnauthorizedHandler() in api.ts', result: '', notes: '' },
    { num: 20, test: 'Password visibility toggle', ep: 'UI only', method: '—', input: 'Press Show / Hide on password field', expected: 'secureTextEntry toggles\nText "Show" / "Hide" updates', service: 'login.tsx showPassword state', result: '', notes: '' },
  ]
);

// ══════════════════════════════════════════════════════════════════════════════
// Sheet 2 — Today & Dashboard APIs
// ══════════════════════════════════════════════════════════════════════════════
makeSheet(
  'Today & Dashboard APIs',
  [
    { header: '#', key: 'num', width: 5 },
    { header: 'Test Case', key: 'test', width: 36 },
    { header: 'Endpoint', key: 'ep', width: 32 },
    { header: 'Method', key: 'method', width: 8 },
    { header: 'Expected Result', key: 'expected', width: 48 },
    { header: 'Mobile Service / Screen', key: 'service', width: 36 },
    { header: 'Result', key: 'result', width: 10 },
    { header: 'Notes', key: 'notes', width: 30 },
  ],
  [
    { num: 1, test: 'Today — load launchpad', ep: '/today', method: 'GET', expected: '200 · TodayPayload\nGreeting correct (morning/afternoon/evening IST)\nDate header correct\nAttendance subtitle populated', service: 'getToday()\napp/(app)/today.tsx ServerTodayScreen', result: '', notes: '' },
    { num: 2, test: 'Today — Needs You inbox', ep: '/today', method: 'GET', expected: 'buildTodayInbox() populates items\nLeave requests shown for mgr/admin\nLate attendance shown for mgr', service: 'buildTodayInbox()\ndashboard.ts', result: '', notes: '' },
    { num: 3, test: 'Today — member (own stats)', ep: '/today', method: 'GET', expected: 'Shows own: tasks due, follow-ups due, attendance %', service: 'ServerTodayScreen role=MEMBER', result: '', notes: '' },
    { num: 4, test: 'Today — admin (team stats)', ep: '/today', method: 'GET', expected: 'Shows team: 9 Need you, tasks, checkins', service: 'ServerTodayScreen role=ADMIN', result: '', notes: '' },
    { num: 5, test: 'Today — pull to refresh', ep: '/today', method: 'GET', expected: 'RefreshControl triggers query.refetch()\nData updated', service: 'todayQuery.refetch()', result: '', notes: '' },
    { num: 6, test: 'Today — By the hour tab', ep: '/tasks (window)', method: 'GET', expected: 'Hour-view tasks loaded\nDate strip shows dots for days with tasks', service: 'listTodayTasksWindow()\nmode=hour', result: '', notes: '' },
    { num: 7, test: 'Today — visit data by date', ep: '/visits?fromDate&toDate', method: 'GET', expected: 'Active visits shown for selected date', service: 'listVisitsByDate(date)', result: '', notes: '' },
    { num: 8, test: 'Dashboard — 6 month KPIs', ep: '/dashboard?range=6', method: 'GET', expected: '200 · DashboardPayload\nLeads created, Proposals, Won, Saving tiles populated', service: 'getDashboard("6")\napp/(app)/dashboard.tsx', result: '', notes: '' },
    { num: 9, test: 'Dashboard — range chip today', ep: '/dashboard?range=today', method: 'GET', expected: 'Period description shows "Today · ..."', service: 'getDashboard("today")', result: '', notes: '' },
    { num: 10, test: 'Dashboard — Pipeline by stage', ep: '/dashboard', method: 'GET', expected: 'pipelineByStage rendered as funnel bars', service: 'data.pipelineByStage', result: '', notes: '' },
    { num: 11, test: 'Dashboard — Sales engineers (mgr)', ep: '/dashboard', method: 'GET', expected: 'Team leaderboard visible for ADMIN/MANAGER\nNot shown for MEMBER', service: 'isManager check\ndata.team', result: '', notes: '' },
    { num: 12, test: 'Dashboard — Today ops (overdue tasks)', ep: '/dashboard', method: 'GET', expected: 'Red badge if tasksOverdue.count > 0', service: 'data.operations.tasksOverdue', result: '', notes: '' },
    { num: 13, test: 'Dashboard — attendance tile', ep: '/dashboard', method: 'GET', expected: '"X/Y" checked in · "Z late"', service: 'data.operations.attendance', result: '', notes: '' },
    { num: 14, test: 'Dashboard — approvals tile', ep: '/dashboard', method: 'GET', expected: 'Amber badge if approvals.total > 0', service: 'data.operations.approvals', result: '', notes: '' },
    { num: 15, test: 'Dashboard — error state', ep: '/dashboard', method: 'GET', expected: 'Network error shows "Unable to load Dashboard"\n"Try again" button visible', service: 'query.isError branch', result: '', notes: '' },
    { num: 16, test: 'Global search — query', ep: '/search?q=gas+filter', method: 'GET', expected: '200 · grouped results\nItems, Vendors, Leads sections visible', service: 'searchRecords()\napp/(app)/search.tsx', result: '', notes: '' },
    { num: 17, test: 'Global search — empty results', ep: '/search?q=xyznonexistent', method: 'GET', expected: 'Empty state shown per category', service: 'searchRecords()', result: '', notes: '' },
  ]
);

// ══════════════════════════════════════════════════════════════════════════════
// Sheet 3 — Leads Module APIs
// ══════════════════════════════════════════════════════════════════════════════
makeSheet(
  'Leads Module APIs',
  [
    { header: '#', key: 'num', width: 5 },
    { header: 'Test Case', key: 'test', width: 36 },
    { header: 'Endpoint', key: 'ep', width: 32 },
    { header: 'Method', key: 'method', width: 8 },
    { header: 'Expected Result', key: 'expected', width: 48 },
    { header: 'Mobile Service', key: 'service', width: 36 },
    { header: 'Result', key: 'result', width: 10 },
    { header: 'Notes', key: 'notes', width: 30 },
  ],
  [
    { num: 1,  test: 'List leads — Industrial', ep: '/leads?leadTypeId=...', method: 'GET', expected: '200 · { data: ServerLead[], meta }\nList renders in industrial screen', service: 'listLeads()\napp/(app)/leads/industrial/index.tsx', result: '', notes: '' },
    { num: 2,  test: 'List leads — Retail', ep: '/leads?leadTypeId=...', method: 'GET', expected: '200 · retail leads list', service: 'listLeads()\napp/(app)/leads/retail/index.tsx', result: '', notes: '' },
    { num: 3,  test: 'List leads — TEaaS', ep: '/leads?leadTypeId=...', method: 'GET', expected: '200 · TEaaS leads list', service: 'listLeads()\napp/(app)/leads/teaas/index.tsx', result: '', notes: '' },
    { num: 4,  test: 'Lead summary / KPI tiles', ep: '/leads/summary', method: 'GET', expected: '200 · { total, open, highPriority, followUpsDue }\nKPI tiles update', service: 'getLeadSummary()', result: '', notes: '' },
    { num: 5,  test: 'Form options load', ep: '/leads/form-options', method: 'GET', expected: '200 · { lead-types, lead-stages, lead-sources, fuels, units, ... }', service: 'getLeadOptions()', result: '', notes: '' },
    { num: 6,  test: 'Check duplicate', ep: '/leads/check-duplicate?companyName=...', method: 'GET', expected: '200 · { duplicate: bool, lead }', service: 'checkDuplicateLead()', result: '', notes: '' },
    { num: 7,  test: 'Get lead detail', ep: '/leads/:id', method: 'GET', expected: '200 · full ServerLead object\nAll fields shown in detail screen', service: 'getLead(id)', result: '', notes: '' },
    { num: 8,  test: 'Create industrial lead', ep: '/leads', method: 'POST', expected: '201 · new lead with id, code\nNavigates to detail', service: 'createLead(payload)', result: '', notes: '' },
    { num: 9,  test: 'Create retail lead', ep: '/leads', method: 'POST', expected: '201 · retail lead created', service: 'createLead(payload)', result: '', notes: '' },
    { num: 10, test: 'Create TEaaS lead', ep: '/leads', method: 'POST', expected: '201 · TEaaS lead created', service: 'createLead(payload)', result: '', notes: '' },
    { num: 11, test: 'Create lead — missing required fields', ep: '/leads', method: 'POST', expected: '400 · validation error\nError shown in form', service: 'createLead() → ApiError', result: '', notes: '' },
    { num: 12, test: 'Update lead', ep: '/leads/:id', method: 'PATCH', expected: '200 · updated ServerLead\nversion incremented', service: 'updateLead(id, payload)', result: '', notes: '' },
    { num: 13, test: 'Update lead — stale version', ep: '/leads/:id', method: 'PATCH', expected: '409 conflict · "version mismatch" error', service: 'updateLead()', result: '', notes: '' },
    { num: 14, test: 'Delete lead', ep: '/leads/:id', method: 'DELETE', expected: '200 · trash entry\nLead removed from list', service: 'deleteLead(id, version)', result: '', notes: '' },
    { num: 15, test: 'Change lead stage', ep: '/leads/:id/stage', method: 'PATCH', expected: '200 · updated lead with new stageId', service: 'updateLeadStage()', result: '', notes: '' },
    { num: 16, test: 'Reassign lead owner', ep: '/leads/:id/owner', method: 'PATCH', expected: '200 · updated lead.ownerId', service: 'updateLeadOwner()', result: '', notes: '' },
    { num: 17, test: 'Update follow-up date', ep: '/leads/:id/follow-up', method: 'PATCH', expected: '200 · updated lead.followUpDate', service: 'updateLeadFollowUp()', result: '', notes: '' },
    { num: 18, test: 'List follow-up history', ep: '/leads/:id/follow-ups', method: 'GET', expected: '200 · [ LeadFollowUpRecord ]', service: 'listLeadFollowUps()', result: '', notes: '' },
    { num: 19, test: 'Create follow-up log', ep: '/leads/:id/follow-ups', method: 'POST', expected: '200 · new LeadFollowUpRecord', service: 'createLeadFollowUp()', result: '', notes: '' },
    { num: 20, test: 'List contact logs', ep: '/leads/:id/contact-logs', method: 'GET', expected: '200 · [ LeadContactLogRecord ]', service: 'listLeadContactLogs()', result: '', notes: '' },
    { num: 21, test: 'Create contact log', ep: '/leads/:id/contact-logs', method: 'POST', expected: '200 · new LeadContactLogRecord', service: 'createLeadContactLog()', result: '', notes: '' },
    { num: 22, test: 'List lead tasks', ep: '/leads/:id/tasks', method: 'GET', expected: '200 · [ ServerLeadTask ]', service: 'listLeadTasks()', result: '', notes: '' },
    { num: 23, test: 'Lead timeline', ep: '/leads/:id/timeline', method: 'GET', expected: '200 · [ LeadTimelineEvent ] in reverse-chron order', service: 'getLeadTimeline()', result: '', notes: '' },
    { num: 24, test: 'Lead estimate (saved)', ep: '/leads/:id/estimate', method: 'GET', expected: '200 · LeadCalculation with savings/volume', service: 'getLeadEstimate()', result: '', notes: '' },
    { num: 25, test: 'Lead estimate (preview)', ep: '/leads/estimate-preview', method: 'POST', expected: '200 · LeadCalculation computed server-side', service: 'previewLeadEstimate()', result: '', notes: '' },
    { num: 26, test: 'Lead score', ep: '/leads/:id/score', method: 'GET', expected: '200 · { score, priorityBand, parts }', service: 'getLeadScore()', result: '', notes: '' },
    { num: 27, test: 'Update site location', ep: '/leads/:id/site-location', method: 'PUT', expected: '200 · updated lead with siteLatitude/siteLongitude', service: 'updateLeadSiteLocation()', result: '', notes: '' },
    { num: 28, test: 'List lead comments', ep: '/comments?entityType=leads&entityId=', method: 'GET', expected: '200 · [ ServerComment ]', service: 'listLeadComments()', result: '', notes: '' },
    { num: 29, test: 'Create lead comment', ep: '/comments', method: 'POST', expected: '201 · new ServerComment', service: 'createLeadComment()', result: '', notes: '' },
    { num: 30, test: 'Add comment reaction', ep: '/comments/:id/reactions', method: 'POST', expected: '200 · reaction added', service: 'addCommentReaction()', result: '', notes: '' },
    { num: 31, test: 'List lead reminders', ep: '/reminders?entityType=leads&entityId=', method: 'GET', expected: '200 · [ ServerReminder ]', service: 'listLeadReminders()', result: '', notes: '' },
    { num: 32, test: 'Create lead reminder', ep: '/reminders', method: 'POST', expected: '200 · new ServerReminder', service: 'createLeadReminder()', result: '', notes: '' },
    { num: 33, test: 'List lead visits', ep: '/visits?leadId=', method: 'GET', expected: '200 · [ ServerLeadVisit ]', service: 'listLeadVisits()', result: '', notes: '' },
    { num: 34, test: 'KPI tiles — Industrial segment', ep: '/leads + /leads/summary', method: 'GET', expected: 'Open leads, High priority, Follow-ups due, LPG/month, Savings/month, Won tiles correct', service: 'computeSegmentKpis(leads, options, "ind")', result: '', notes: '' },
    { num: 35, test: 'KPI tiles — Retail segment', ep: '/leads + /leads/summary', method: 'GET', expected: 'Annual deal value, Cylinders/mo tiles correct', service: 'computeSegmentKpis(leads, options, "retail")', result: '', notes: '' },
    { num: 36, test: 'KPI tiles — TEaaS segment', ep: '/leads + /leads/summary', method: 'GET', expected: 'Heat demand, Savings/mo, Contracted tiles correct', service: 'computeSegmentKpis(leads, options, "teaas")', result: '', notes: '' },
    { num: 37, test: 'Leads search / filter', ep: '/leads?search=&stageId=', method: 'GET', expected: 'Filter chip applies correct params\nResults refresh', service: 'buildLeadsQueryString()', result: '', notes: '' },
  ]
);

// ══════════════════════════════════════════════════════════════════════════════
// Sheet 4 — Summary
// ══════════════════════════════════════════════════════════════════════════════
const sumWs = wb.addWorksheet('Summary');
sumWs.columns = [
  { header: 'Module', key: 'mod', width: 30 },
  { header: 'Total Tests', key: 'total', width: 14 },
  { header: 'Pass', key: 'pass', width: 10 },
  { header: 'Fail', key: 'fail', width: 10 },
  { header: 'Skip', key: 'skip', width: 10 },
  { header: 'Status', key: 'status', width: 20 },
];
sumWs.getRow(1).eachCell(cell => {
  cell.fill = HDR; cell.font = HDR_FONT;
  cell.alignment = { vertical: 'middle' };
  cell.border = BORDER;
});
[
  { mod: 'Auth APIs', total: 20, pass: '', fail: '', skip: '', status: 'Pending' },
  { mod: 'Today & Dashboard APIs', total: 17, pass: '', fail: '', skip: '', status: 'Pending' },
  { mod: 'Leads Module APIs', total: 37, pass: '', fail: '', skip: '', status: 'Pending' },
  { mod: 'TOTAL', total: 74, pass: '', fail: '', skip: '', status: '' },
].forEach(row => {
  const r = sumWs.addRow(row);
  r.height = 22;
  r.eachCell(cell => { cell.alignment = { vertical: 'middle' }; cell.border = BORDER; });
  if (row.mod === 'TOTAL') r.font = { bold: true };
});

// ── Write file ─────────────────────────────────────────────────────────────
wb.xlsx.writeFile(OUT_FILE).then(() => {
  console.log('✅  Created:', OUT_FILE);
}).catch(err => {
  console.error('❌  Failed:', err.message);
});
