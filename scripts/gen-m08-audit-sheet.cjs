'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');
const fs = require('fs');

// ─── Colour palette ──────────────────────────────────────────────────────────
const C = {
  darkGreen:   'FF1B5E3F',
  green:       'FF059669',
  lightGreen:  'FFD1FAE5',
  amber:       'FFD97706',
  lightAmber:  'FFFEF3C7',
  red:         'FFDC2626',
  lightRed:    'FFFEE2E2',
  blue:        'FF1D4ED8',
  lightBlue:   'FFDBEAFE',
  grey:        'FF6B7280',
  lightGrey:   'FFF3F4F6',
  white:       'FFFFFFFF',
  headerText:  'FFFFFFFF',
  black:       'FF111827',
};

function hdr(ws, fill = C.darkGreen) {
  ws.getRow(1).eachCell(cell => {
    cell.fill   = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
    cell.font   = { bold: true, color: { argb: C.headerText }, size: 11 };
    cell.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' };
  });
  ws.getRow(1).height = 30;
}

function statusFill(status) {
  switch (status) {
    case 'FULL':        return C.lightGreen;
    case 'PARTIAL':     return C.lightAmber;
    case 'MISSING':     return C.lightRed;
    case 'EXCL':        return C.lightGrey;
    case 'BLOCKED':     return C.lightRed;
    default:            return C.white;
  }
}

function statusFont(status) {
  switch (status) {
    case 'FULL':        return C.green;
    case 'PARTIAL':     return C.amber;
    case 'MISSING':     return C.red;
    case 'EXCL':        return C.grey;
    case 'BLOCKED':     return C.red;
    default:            return C.black;
  }
}

function colorRow(ws, rowNum, status) {
  const fill = statusFill(status);
  const fontColor = statusFont(status);
  ws.getRow(rowNum).eachCell({ includeEmpty: true }, cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
  });
  // Color the status cell
  const row = ws.getRow(rowNum);
  row.eachCell(cell => {
    if (cell.value === status) {
      cell.font = { bold: true, color: { argb: fontColor }, size: 10 };
    }
  });
}

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator  = 'Grid V2 Mobile M08 Audit';
  wb.created  = new Date('2026-12-12T00:00:00Z');
  wb.modified = new Date('2026-12-12T00:00:00Z');

  // ═══════════════════════════════════════════════════════════════════
  // SHEET 1 · Executive Summary
  // ═══════════════════════════════════════════════════════════════════
  const s1 = wb.addWorksheet('1 · Executive Summary');
  s1.columns = [
    { key: 'label', width: 30 },
    { key: 'value', width: 55 },
  ];

  s1.getRow(1).values = ['M08 — Phase 1 Scope Audit', 'Grid V2 Mobile'];
  s1.getRow(1).getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.darkGreen } };
  s1.getRow(1).getCell(1).font = { bold: true, color: { argb: C.white }, size: 14 };
  s1.getRow(1).getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.darkGreen } };
  s1.getRow(1).getCell(2).font = { bold: true, color: { argb: C.white }, size: 14 };
  s1.getRow(1).height = 36;

  const meta = [
    ['Audit Date',           '2026-12-12'],
    ['Scope source',         'docs/CONTRACT_SCOPE_EXTRACTED.md · docs/PHASE_1_TASKS.md'],
    ['Prototype reference',  'references/Grid V101 - Mobile App.html'],
    ['tsc',                  'CLEAN — 0 errors'],
    ['Jest',                 '616 / 616 PASS — 10 suites'],
    ['Platform',             'Expo SDK 58 · React Native 0.88.2 · expo-router ~58.0.35'],
    ['OS target',            'Android (primary) · iOS'],
  ];
  meta.forEach(([l, v], i) => {
    const r = s1.getRow(i + 2);
    r.values = [l, v];
    r.getCell(1).font = { bold: true, size: 10, color: { argb: C.darkGreen } };
    r.getCell(2).font = { size: 10 };
  });
  s1.getRow(meta.length + 2).values = [''];

  const summaryRows = [
    ['', ''],
    ['STATUS SUMMARY', ''],
    ['Modules fully implemented',   '5  (M01 Auth · M02 Shell · M03 Today · M04 Tasks · M05 Follow-ups)'],
    ['Modules partial',             '4  (M06 Field Activity · M07A Industrial · M07B Retail · M07C TEaaS)'],
    ['Features missing (mobile)',   '5  (Dashboard · Lead Create · Lead Edit · Priority Params R/O · Masters R/O)'],
    ['Features stub (menu only)',   '4  (My Profile · My Reporting Time · Offline Queue · Notifications inbox)'],
    ['Phase 2 excluded',            '7  (Vendors · Proposal Builder · Reports · Leave · People · Announcements · Push)'],
    ['Admin setup web-only',        'By contract — not on mobile'],
    ['', ''],
    ['TEST COUNTS', ''],
    ['Jest automated tests',        '616 (all PASS)'],
    ['XLSX total rows (all sheets)','1 038 across 9 test sheets (M01–M07C)'],
    ['XLSX automated rows',         '617 (PASS status)'],
    ['XLSX manual rows',            '421 (Not Run — pending device / visual verification)'],
    ['M07C reconciliation note',    '99 jest it() vs 100 XLSX auto rows — 1 extra XLSX row is a combined DV scenario summary; no test logic differs'],
  ];

  summaryRows.forEach(([l, v], i) => {
    const rowNum = meta.length + 3 + i;
    const r = s1.getRow(rowNum);
    r.values = [l, v];
    if (l === 'STATUS SUMMARY' || l === 'TEST COUNTS') {
      r.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.darkGreen } };
      r.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.darkGreen } };
      r.getCell(1).font = { bold: true, color: { argb: C.white }, size: 11 };
      r.height = 24;
    } else if (l) {
      r.getCell(1).font = { bold: true, size: 10, color: { argb: C.black } };
      r.getCell(2).font = { size: 10 };
    }
  });

  // ═══════════════════════════════════════════════════════════════════
  // SHEET 2 · Module Status
  // ═══════════════════════════════════════════════════════════════════
  const s2 = wb.addWorksheet('2 · Module Status');
  s2.columns = [
    { header: 'Module ID',       key: 'id',       width: 12 },
    { header: 'Module Name',     key: 'name',      width: 28 },
    { header: 'Phase',           key: 'phase',     width: 10 },
    { header: 'Backend',         key: 'be',        width: 12 },
    { header: 'Web',             key: 'web',       width: 12 },
    { header: 'Mobile',          key: 'mob',       width: 14 },
    { header: 'Overall Status',  key: 'status',    width: 14 },
    { header: 'Notes',           key: 'notes',     width: 55 },
  ];
  hdr(s2);

  const modules = [
    ['M01', 'Auth',                           'P1', '✅ Full', '✅ Full', '✅ Full',    'FULL',    'Login · logout · SecureStore · refresh · /me'],
    ['M02', 'Shell / Navigation',              'P1', '✅ Full', '✅ Full', '✅ Full',    'FULL',    'Tab bar · protected routes · role-aware More screen'],
    ['M03', 'Today',                           'P1', '✅ Full', '✅ Full', '✅ Full',    'FULL',    'Personal today feed · IST day bounds · task/follow-up timeline'],
    ['M04', 'Tasks',                           'P1', '✅ Full', '✅ Full', '✅ Full',    'FULL',    'List · create · detail · status change · comments'],
    ['M05', 'Follow-ups',                      'P1', '✅ Full', '✅ Full', '✅ Full',    'FULL',    'List (status + lead type filters) · mark done'],
    ['M06', 'Field Activity (Member)',          'P1', '✅ Full', '✅ Full', '⚠ Partial', 'PARTIAL', 'Check-in/out ✅ · GPS location ✅ · background tracking partial · Manager live map = web-only'],
    ['M07A','Industrial Leads',                'P1', '✅ Full', '✅ Full', '⚠ Partial', 'PARTIAL', 'List + detail ✅ · Add Note ✅ · Change Stage ✅ · Create lead ❌ · Edit lead ❌'],
    ['M07B','Retail Leads',                    'P1', '✅ Full', '✅ Full', '⚠ Partial', 'PARTIAL', 'List + detail ✅ · Add Note ✅ · Change Stage ✅ · Create ❌ · Edit ❌ · Margin Admin-only ✅'],
    ['M07C','TEaaS Leads',                     'P1', '✅ Full', '✅ Full', '⚠ Partial', 'PARTIAL', 'List + detail ✅ · Add Note ✅ · Change Stage ✅ · Create ❌ · Edit ❌ · WON="Active" ✅'],
    ['M08', 'Dashboard (Mobile)',              'P1', '✅ Full', '✅ Full', '❌ Missing', 'MISSING', 'V101 Mobile has dashboard · not implemented in mobile app'],
    ['M09', 'Priority Parameters (Read-Only)', 'P1', '✅ Full', '✅ Full', '⚠ Partial', 'PARTIAL', 'More menu item exists · no navigation/screen implemented'],
    ['M10', 'Masters (Read-Only)',             'P1', '✅ Full', '✅ Full', '⚠ Partial', 'PARTIAL', 'More menu item exists · no navigation/screen implemented'],
    ['M11', 'My Reporting Time',              'P1', '✅ Full', '✅ Full', '⚠ Partial', 'PARTIAL', 'More menu item exists · no navigation/screen implemented'],
    ['M12', 'My Profile',                     'P1', '✅ Full', '✅ Full', '⚠ Partial', 'PARTIAL', 'More menu item exists · no navigation/screen implemented'],
    ['M13', 'Offline Queue',                  'P1', 'N/A',    'N/A',    '⚠ Partial', 'PARTIAL', '"Offline drafts & sync" in More · no SQLite/queue implementation · tracking.ts exists as stub'],
    ['—',   'Vendors',                        'P2', '—',      '—',     'Placeholder','EXCL',    'Intentionally excluded from Phase 1 · placeholder screen in mobile'],
    ['—',   'Proposal Builder',               'P2', '—',      '—',     '—',          'EXCL',    'Explicitly excluded from Phase 1 by signed contract'],
    ['—',   'Reports & Analytics',            'P2', '—',      '—',     '—',          'EXCL',    'Confirmed Phase 2; prototype presence does not add scope'],
    ['—',   'Leave',                          'P2', '—',      '—',     '—',          'EXCL',    'Phase 2 — People/Leave module'],
    ['—',   'People',                         'P2', '—',      '—',     '—',          'EXCL',    'Phase 2'],
    ['—',   'Announcements',                  'P2', '—',      '—',     '—',          'EXCL',    'Phase 2 — Push/Announcements'],
    ['—',   'Push Notifications (FCM/APNs)',  'P2', '—',      '—',     '—',          'EXCL',    'Phase 2 infrastructure · in-app follow-up reminders are Phase 1 (bell on Today) ✅'],
    ['Web', 'Admin Setup',                    'Web-only', '✅ Full', '✅ Full', 'Web-only', 'EXCL', 'By contract: Settings · roles · offices · system activity = web-only'],
    ['Web', 'Trash',                          'Web-only', '✅ Full', '✅ Full', 'Web-only', 'EXCL', 'Web-only per DEVELOPMENT_PROGRESS.md'],
  ];

  modules.forEach((row, i) => {
    const r = s2.addRow(row);
    r.height = 20;
    const status = row[6];
    colorRow(s2, i + 2, status);
    r.eachCell(cell => {
      cell.alignment = { wrapText: true, vertical: 'middle' };
      cell.font = cell.font || { size: 10 };
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // SHEET 3 · Mobile Feature Audit
  // ═══════════════════════════════════════════════════════════════════
  const s3 = wb.addWorksheet('3 · Mobile Feature Audit');
  s3.columns = [
    { header: 'Module',          key: 'mod',      width: 10 },
    { header: 'Feature',         key: 'feat',     width: 32 },
    { header: 'V101 Reference',  key: 'v101',     width: 32 },
    { header: 'Contract Req.',   key: 'contract', width: 20 },
    { header: 'Mobile Status',   key: 'status',   width: 14 },
    { header: 'Screen / File',   key: 'file',     width: 40 },
    { header: 'Gap / Note',      key: 'gap',      width: 50 },
  ];
  hdr(s3, C.green);

  const features = [
    // M01
    ['M01', 'Login with email+password',   'Auth screen',                    'P1 Required', 'FULL',    'app/(auth)/login.tsx',                         ''],
    ['M01', 'Token refresh + SecureStore', 'Session persistence',             'P1 Required', 'FULL',    'src/auth/store.ts',                            ''],
    ['M01', 'Redirect unauthenticated',    'Auth guard on all app routes',   'P1 Required', 'FULL',    'app/(app)/_layout.tsx',                        ''],
    // M02
    ['M02', 'Tab bar: Today/Tasks/Leads/More', 'Bottom nav · Tab 1–5+',     'P1 Required', 'FULL',    'app/(app)/_layout.tsx',                        'Vendors tab shows placeholder'],
    ['M02', 'Role-aware More screen',      'App · Priority parameters',      'P1 Required', 'FULL',    'app/(app)/more.tsx',                           'Role sections render; items not yet navigable'],
    ['M02', 'Protected routes',            'Auth guard',                     'P1 Required', 'FULL',    'app/(app)/_layout.tsx',                        ''],
    // M03
    ['M03', 'Personal Today feed',         'Today · the day by the hour',   'P1 Required', 'FULL',    'app/(app)/today.tsx',                          ''],
    ['M03', 'Task rows with due labels',   'Today · overdue/due today',     'P1 Required', 'FULL',    'app/(app)/today.tsx',                          ''],
    ['M03', 'Follow-up rows in timeline',  'Today · follow-ups',            'P1 Required', 'FULL',    'app/(app)/today.tsx',                          ''],
    ['M03', 'IST day bounds',              'Today scoped to IST midnight',  'P1 Required', 'FULL',    'src/today/utils.ts · istDayBoundsFromDate()',   ''],
    // M04
    ['M04', 'Task list (status filter)',   'Tasks · filter by date…',       'P1 Required', 'FULL',    'app/(app)/tasks.tsx',                          ''],
    ['M04', 'Create task',                 'Tasks · new task',              'P1 Required', 'FULL',    'app/(app)/tasks.tsx · CreateTaskModal',         ''],
    ['M04', 'Task detail / status change', 'Tasks · task page',             'P1 Required', 'FULL',    'app/(app)/tasks.tsx · TaskDetailModal',         ''],
    ['M04', 'Task comments',               'Reminders & comments',          'P1 Required', 'FULL',    'app/(app)/tasks.tsx · CommentsModal',           ''],
    // M05
    ['M05', 'Follow-up list (all types)',  'Lead follow-ups',               'P1 Required', 'FULL',    'app/(app)/followups.tsx',                       ''],
    ['M05', 'Mark done action',            'Follow-ups · mark done',        'P1 Required', 'FULL',    'app/(app)/followups.tsx',                       ''],
    ['M05', 'Lead type filter chips',      'Follow-ups · INDUSTRIAL/RETAIL/TEaaS', 'P1 Required', 'FULL', 'app/(app)/followups.tsx',               ''],
    // M06
    ['M06', 'Start / end working day',     'Field Activity · on duty',      'P1 Required', 'FULL',    'app/(app)/checkins.tsx',                        ''],
    ['M06', 'Office attendance check-in',  'Field Activity · office check-in', 'P1 Required', 'FULL', 'app/(app)/checkins.tsx',                      'GPS foreground permission'],
    ['M06', 'Site visit check-in/out',     'Field Activity · site visit',   'P1 Required', 'FULL',    'app/(app)/checkins.tsx',                        ''],
    ['M06', 'Planned visit check-in',      'Field Activity · planned visit','P1 Required', 'FULL',    'app/(app)/checkins.tsx',                        ''],
    ['M06', 'GPS location capture',        'Check in · at the site',        'P1 Required', 'FULL',    'src/checkins/utils.ts · captureLocation()',      ''],
    ['M06', 'Background GPS tracking',     'Field Activity · tracking rules', 'P1 Required', 'PARTIAL', 'src/field-activity/tracking.ts (stub)',       'tracking.ts exists; no background task scheduler wired'],
    ['M06', 'Manager live map (phone)',    'Field Activity · Live map (phone)', 'P1 Required', 'PARTIAL', 'Not in mobile app',                         'V101 Mobile shows manager live map; web-only in current impl.'],
    // M07A
    ['M07A', 'Industrial leads list',       'Leads list · state & engineer', 'P1 Required', 'FULL',   'app/(app)/leads/industrial/index.tsx',          ''],
    ['M07A', 'Industrial lead detail',      'App · Lead page',              'P1 Required', 'FULL',    'app/(app)/leads/industrial/[id].tsx',           ''],
    ['M07A', 'Add note',                    'Lead page · notes',            'P1 Required', 'FULL',    'app/(app)/leads/industrial/[id].tsx',           ''],
    ['M07A', 'Change stage',               'Update stage (sheet)',          'P1 Required', 'FULL',    'app/(app)/leads/industrial/[id].tsx',           ''],
    ['M07A', 'Create industrial lead',     'New lead · 1 of 3',            'P1 Required', 'MISSING', '—',                                            '3-step new lead form not implemented in mobile'],
    ['M07A', 'Edit industrial lead',       'Lead page · Edit button',      'P1 Required', 'MISSING', '—',                                            'Edit lead not implemented in mobile'],
    // M07B
    ['M07B', 'Retail leads list',          'Leads list (retail)',           'P1 Required', 'FULL',    'app/(app)/leads/retail/index.tsx',              ''],
    ['M07B', 'Retail lead detail',         'App · Lead page (retail)',      'P1 Required', 'FULL',    'app/(app)/leads/retail/[id].tsx',               ''],
    ['M07B', 'Retail margin Admin-only',   'Brief §9.2 · contract',        'P1 Required', 'FULL',    'src/leads/retail/types.ts · marginAmount field', 'marginAmount stripped from non-Admin in API and in mobile display'],
    ['M07B', 'Create retail lead',         'New lead form',                'P1 Required', 'MISSING', '—',                                            'Create not implemented in mobile'],
    ['M07B', 'Edit retail lead',           'Lead page · Edit button',      'P1 Required', 'MISSING', '—',                                            'Edit not implemented in mobile'],
    // M07C
    ['M07C', 'TEaaS leads list',           'Leads list (TEaaS)',            'P1 Required', 'FULL',    'app/(app)/leads/teaas/index.tsx',               ''],
    ['M07C', 'TEaaS lead detail',          'App · Lead page (TEaaS)',       'P1 Required', 'FULL',    'app/(app)/leads/teaas/[id].tsx',                ''],
    ['M07C', 'TEaaS WON = "Active"',       'Stage Active label',           'P1 Required', 'FULL',    'src/leads/teaas/utils.ts · TEAAS_STAGE_LABEL',  ''],
    ['M07C', 'Create TEaaS lead',          'New lead form',                'P1 Required', 'MISSING', '—',                                            'Create not implemented in mobile'],
    ['M07C', 'Edit TEaaS lead',            'Lead page · Edit button',      'P1 Required', 'MISSING', '—',                                            'Edit not implemented in mobile'],
    // Dashboard
    ['M08', 'Dashboard on the phone',      'Dashboard · on the phone',     'P1 Required', 'MISSING', '—',                                            'V101 Mobile has full Dashboard section; not in mobile app'],
    // Priority Parameters
    ['M09', 'Priority parameters (R/O)',   'Priority parameters (read-only)', 'P1 Required', 'PARTIAL', 'More menu item (no onPress)',                'Screen shows rubric/score/price basis read-only; not implemented'],
    // Masters
    ['M10', 'Masters (read-only)',         'Masters (read-only)',           'P1 Required', 'PARTIAL', 'More menu item (no onPress)',                   'Masters (plant types, equipment, fuels) read-only; not implemented'],
    // Reporting Time
    ['M11', 'My Reporting Time',           'Reporting timings · for each person', 'P1 Required', 'PARTIAL', 'More menu item (no onPress)',            'Member view own reporting time/late-after; not implemented'],
    // Profile
    ['M12', 'My Profile',                  'More · profile photo tap',     'P1 Required', 'PARTIAL', 'More menu item (no onPress)',                   'Profile displayed in More card but no edit/detail screen'],
    // Offline
    ['M13', 'Offline queue',               'Sync & offline (annotation 7)', 'P1 Required', 'PARTIAL', 'More menu item (no onPress)',                  'tracking.ts exists; no SQLite/SQLCipher offline queue'],
    // Phase 2
    ['P2',  'Dashboard',                   '—',                            'Phase 2',     'EXCL',    '—',                                            'Reports & Analytics is Phase 2'],
    ['P2',  'Vendors',                     'App · Vendors',                'Phase 2',     'EXCL',    'app/(app)/vendors.tsx (placeholder)',           ''],
    ['P2',  'Leave',                       'Leave · appeal and re-approve','Phase 2',     'EXCL',    '—',                                            ''],
    ['P2',  'People',                      'People · directory',           'Phase 2',     'EXCL',    '—',                                            ''],
    ['P2',  'Announcements',               'Announcements · app',          'Phase 2',     'EXCL',    '—',                                            ''],
    ['P2',  'Push Notifications',          'Notifications · push (FCM/APNs)', 'Phase 2', 'EXCL',    '—',                                            'Follow-up bell on Today is P1 ✅; FCM/APNs inbox is P2'],
    ['P2',  'Proposal Builder',            'App · Proposal builder',       'Phase 2',     'EXCL',    '—',                                            'Explicitly excluded by contract'],
    ['P2',  'Reports & Analytics',         'App · Reports & analytics',    'Phase 2',     'EXCL',    '—',                                            ''],
  ];

  features.forEach((row, i) => {
    const r = s3.addRow(row);
    r.height = 20;
    const status = row[4];
    colorRow(s3, i + 2, status);
    r.eachCell(cell => {
      cell.alignment = { wrapText: true, vertical: 'middle' };
      if (!cell.font || !cell.font.bold) cell.font = { size: 10 };
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // SHEET 4 · Permission Audit
  // ═══════════════════════════════════════════════════════════════════
  const s4 = wb.addWorksheet('4 · Permission Audit');
  s4.columns = [
    { header: 'Feature',          key: 'feat',    width: 32 },
    { header: 'ADMIN',            key: 'admin',   width: 22 },
    { header: 'MANAGER',          key: 'mgr',     width: 22 },
    { header: 'MEMBER',           key: 'mem',     width: 22 },
    { header: 'Mobile Impl',      key: 'impl',    width: 14 },
    { header: 'Note',             key: 'note',    width: 44 },
  ];
  hdr(s4, C.blue);

  const perms = [
    ['Auth / Login',               'Own credentials', 'Own credentials', 'Own credentials', 'FULL',    ''],
    ['Today feed',                 'Own personal data', 'Own personal data', 'Own personal data', 'FULL', 'Token-derived scope'],
    ['Tasks — view',               'All org tasks',   'Own + team',       'Own assigned',     'FULL',    ''],
    ['Tasks — create',             'Yes',              'Yes',              'Yes',              'FULL',    ''],
    ['Follow-ups — view',          'All org',         'Own + direct reports', 'Own leads',   'FULL',    ''],
    ['Follow-ups — mark done',     'Yes',              'Yes',              'Own leads only',   'FULL',    ''],
    ['Industrial leads — view',    'All org',         'Own + team',       'Own leads',        'FULL',    ''],
    ['Industrial leads — create',  'Yes',              'Yes',              'Yes',              'MISSING', 'Create not implemented on mobile'],
    ['Industrial leads — edit',    'Yes',              'Yes',              'Own only',         'MISSING', 'Edit not implemented on mobile'],
    ['Retail leads — view',        'Full incl. margin', 'No margin',     'No margin',         'FULL',    'Margin Admin-only enforced in API + mobile display'],
    ['Retail leads — create',      'Yes',              'Yes',              'Yes',              'MISSING', 'Create not implemented on mobile'],
    ['TEaaS leads — view',         'All org',         'Own + team',       'Own leads',        'FULL',    ''],
    ['TEaaS leads — create',       'Yes',              'Yes',              'Yes',              'MISSING', 'Create not implemented on mobile'],
    ['Field Activity — start day', 'N/A',             'N/A',              'MEMBER only',      'FULL',    'canUseFieldActivity() guard'],
    ['Field Activity — check-in',  'N/A',             'N/A',              'MEMBER only',      'FULL',    ''],
    ['Field Activity — live map',  'Admin web-only',  'Manager web/phone', 'Own route',       'PARTIAL', 'V101 Mobile shows manager map; web-only in current mobile impl.'],
    ['Dashboard (mobile)',          'Full org view',  'Team view',        'Own if permitted', 'MISSING', 'Dashboard not implemented in mobile'],
    ['Priority Params (R/O)',       'Read + Write (web)', 'Read only',   'Read only',         'PARTIAL', 'Menu item exists; screen not implemented'],
    ['Masters (R/O)',               'Read + Write (web)', 'Read only',   'Read only',         'PARTIAL', 'Menu item exists; screen not implemented'],
    ['My Profile',                  'Yes',            'Yes',              'Yes',               'PARTIAL', 'More card shows name/role; no edit screen'],
    ['My Reporting Time',          'Admin web-edit', 'View own',          'View own',          'PARTIAL', 'Menu item exists; screen not implemented'],
    ['Admin Users/Masters (web)',   'Yes',            'Denied',           'Denied',            'EXCL',    'Web-only by contract'],
    ['Admin Offices (web)',         'Yes',            'Denied',           'Denied',            'EXCL',    'Web-only by contract'],
    ['Admin System Activity (web)', 'Yes',           'Denied',           'Denied',            'EXCL',    'Web-only by contract'],
    ['Custom role editor',          'BLOCKED',       '—',                '—',                 'BLOCKED', '6-level semantics undefined — awaiting client confirmation'],
  ];

  perms.forEach((row, i) => {
    const r = s4.addRow(row);
    r.height = 20;
    const impl = row[4];
    colorRow(s4, i + 2, impl);
    r.eachCell(cell => {
      cell.alignment = { wrapText: true, vertical: 'middle' };
      if (!cell.font || !cell.font.bold) cell.font = { size: 10 };
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // SHEET 5 · Test Coverage
  // ═══════════════════════════════════════════════════════════════════
  const s5 = wb.addWorksheet('5 · Test Coverage');
  s5.columns = [
    { header: 'Module',         key: 'mod',      width: 10 },
    { header: 'Jest File',      key: 'jfile',    width: 38 },
    { header: 'Jest Tests',     key: 'jcount',   width: 12 },
    { header: 'XLSX Sheet',     key: 'xfile',    width: 40 },
    { header: 'XLSX Total Rows', key: 'xtotal',  width: 14 },
    { header: 'Auto (PASS)',    key: 'xauto',    width: 12 },
    { header: 'Manual (Not Run)', key: 'xmanual', width: 14 },
    { header: 'Reconciled',     key: 'ok',       width: 12 },
    { header: 'Note',           key: 'note',     width: 50 },
  ];
  hdr(s5, C.darkGreen);

  const testRows = [
    ['M01', '__tests__/auth.store.test.ts',           15,  'docs/testing/mobile/M01_Authentication_Testing.xlsx', 37,   15,  22,  '✅ OK', '22 manual = device sign-in / biometric / network error cases'],
    ['M02', '__tests__/navigation.test.ts',           26,  'docs/testing/mobile/M02_Navigation_Testing.xlsx',    38,   26,  12,  '✅ OK', '12 manual = visual tab bar / redirect / back-gesture cases'],
    ['M03', '__tests__/today.test.ts',                37,  'docs/testing/mobile/M03_Today_Dashboard_Testing.xlsx', 66, 37,  29,  '✅ OK', '29 manual = scroll / greeting / timezone edge cases'],
    ['M04', '__tests__/tasks.test.ts',                62,  'docs/testing/mobile/M04_Tasks_Testing.xlsx',         89,   62,  27,  '✅ OK', '27 manual = modal UX / assignee picker / reminder'],
    ['M05', '__tests__/followups.test.ts',            74,  'mobile/docs/testing/M05_Followups_Testing.xlsx',     115,  74,  41,  '✅ OK', '41 manual = device mark-done / filter UX / pagination'],
    ['M06', '__tests__/checkins.test.ts',             78,  'mobile/docs/testing/M06_Checkins_Testing.xlsx',      119,  78,  41,  '✅ OK', '41 manual = GPS permission flows / location accuracy edge cases'],
    ['M07A','__tests__/industrial-leads.test.ts +\n__tests__/industrial-leads-api.test.ts', 139, 'mobile/docs/testing/M07A_Industrial_Leads_Testing.xlsx', 180, 139, 41, '✅ OK', '41 manual = UI detail sections / stage sheet UX'],
    ['M07B','__tests__/retail-leads.test.ts',         86,  'mobile/docs/testing/mobile/M07B_Retail_Leads_Testing.xlsx', 142, 86, 56, '✅ OK', '56 manual = Admin margin visibility / stage UX'],
    ['M07C','__tests__/teaas-leads.test.ts',          99,  'mobile/docs/testing/mobile/M07C_TEaaS_Leads_Testing.xlsx', 142, 100, 42, '⚠ Note', '100 auto rows vs 99 it() — 1 combined DV scenario row; no missing test logic'],
    ['—',   'TOTAL',                                 616,  '9 sheets',                                           1038, 617, 421, '',      '616 jest + 421 manual = 1 037 coverage points; 1 extra XLSX row is M07C DV split'],
  ];

  testRows.forEach((row, i) => {
    const r = s5.addRow(row);
    r.height = 24;
    const rec = row[7];
    if (rec === '✅ OK') {
      r.eachCell(cell => cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.lightGreen } });
    } else if (rec === '⚠ Note') {
      r.eachCell(cell => cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.lightAmber } });
    } else if (i === testRows.length - 1) {
      r.eachCell(cell => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.darkGreen } };
        cell.font = { bold: true, color: { argb: C.white }, size: 10 };
      });
    }
    r.eachCell(cell => {
      cell.alignment = { wrapText: true, vertical: 'middle' };
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // SHEET 6 · Outstanding Gaps
  // ═══════════════════════════════════════════════════════════════════
  const s6 = wb.addWorksheet('6 · Outstanding Gaps');
  s6.columns = [
    { header: 'Priority',       key: 'pri',    width: 10 },
    { header: 'Gap ID',         key: 'gid',    width: 10 },
    { header: 'Module',         key: 'mod',    width: 10 },
    { header: 'Gap Description', key: 'desc', width: 46 },
    { header: 'Contract Req.',  key: 'req',    width: 18 },
    { header: 'Effort',         key: 'effort', width: 10 },
    { header: 'Blocking Phase 1 Acceptance?', key: 'block', width: 22 },
    { header: 'Recommended Next Step',        key: 'next',  width: 46 },
  ];
  hdr(s6, C.red);

  const gaps = [
    // HIGH priority
    ['HIGH', 'G01', 'M07A/B/C', 'Lead Create — 3-step new lead form not implemented for any lead type',   'P1 Required', 'Large',   'YES', 'Implement Lead Create screens: 3-step form for Industrial, Retail, TEaaS (M09A)'],
    ['HIGH', 'G02', 'M07A/B/C', 'Lead Edit — no edit screen for any lead type on mobile',                  'P1 Required', 'Medium',  'YES', 'Implement Lead Edit screens for all 3 lead types (M09B)'],
    ['HIGH', 'G03', 'M08',      'Dashboard not implemented on mobile — V101 Mobile shows full Dashboard',   'P1 Required', 'Large',   'YES', 'Implement mobile Dashboard screen mirroring web GET /api/v1/dashboard/summary'],
    // MEDIUM priority
    ['MEDIUM','G04', 'M09',     'Priority Parameters read-only screen — menu item exists but no navigation','P1 Required', 'Small',   'YES', 'Create app/(app)/priority-params.tsx — read-only view of scoring rubric + price basis'],
    ['MEDIUM','G05', 'M10',     'Masters read-only screen — menu item exists but no navigation',            'P1 Required', 'Small',   'YES', 'Create app/(app)/masters.tsx — read-only plant types / equipment / fuels list'],
    ['MEDIUM','G06', 'M11',     'My Reporting Time — menu item exists but no navigation',                   'P1 Required', 'Small',   'YES', 'Create app/(app)/reporting-time.tsx — member reads own schedule + history'],
    ['MEDIUM','G07', 'M12',     'My Profile — More card shows info but no detail/edit screen',              'P1 Required', 'Small',   'YES', 'Create app/(app)/profile.tsx — view / edit own profile'],
    ['MEDIUM','G08', 'M06',     'Manager live map (phone) — Field Activity live map not on mobile',         'P1 Required', 'Large',   'YES', 'Implement Manager phone live map using expo-location + map SDK'],
    // LOW priority
    ['LOW',   'G09', 'M13',     'Offline queue — tracking.ts stub exists; no SQLite/SQLCipher queue wired',  'P1 Required', 'Large',   'YES', 'Implement SQLite retry queue for lead/task drafts (expo-sqlite)'],
    ['LOW',   'G10', 'M06',     'Background GPS tracking — tracking.ts stub; no Expo TaskManager wired',    'P1 Required', 'Medium',  'YES', 'Wire expo-task-manager background GPS via expo-location + TaskManager API'],
    // BLOCKED
    ['BLOCKED','G11', 'Auth',   'Custom role editor — 6-level permission semantics undefined by client',    'P1 Required', '—',       'BLOCKED', 'Await client definition of 6 access levels before implementing role CRUD'],
    // Info
    ['INFO',  'G12', 'M07A',    'Industrial lead detail: "Generate Proposal" button — Phase 1 or Phase 2?', 'Unclear',    'TBD',     'TBD', 'V101 Mobile shows Generate Proposal on lead page action row; Proposal Builder is Phase 2 — clarify with client'],
  ];

  gaps.forEach((row, i) => {
    const r = s6.addRow(row);
    r.height = 24;
    const pri = row[0];
    if (pri === 'HIGH') {
      r.eachCell(cell => cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.lightRed } });
      r.getCell(1).font = { bold: true, color: { argb: C.red }, size: 10 };
    } else if (pri === 'MEDIUM') {
      r.eachCell(cell => cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.lightAmber } });
      r.getCell(1).font = { bold: true, color: { argb: C.amber }, size: 10 };
    } else if (pri === 'LOW') {
      r.eachCell(cell => cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.lightBlue } });
      r.getCell(1).font = { bold: true, color: { argb: C.blue }, size: 10 };
    } else if (pri === 'BLOCKED') {
      r.eachCell(cell => cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.lightRed } });
      r.getCell(1).font = { bold: true, color: { argb: C.red }, size: 10 };
    }
    r.eachCell(cell => {
      cell.alignment = { wrapText: true, vertical: 'middle' };
    });
  });

  // ─── Write ────────────────────────────────────────────────────────
  const outDir = path.join(__dirname, '..', 'docs', 'testing', 'mobile');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'M08_Phase1_Scope_Audit.xlsx');
  await wb.xlsx.writeFile(outPath);
  console.log(`Generated: ${outPath}`);
  console.log(`  Sheet 1: Executive Summary`);
  console.log(`  Sheet 2: Module Status (${modules.length} modules)`);
  console.log(`  Sheet 3: Mobile Feature Audit (${features.length} features)`);
  console.log(`  Sheet 4: Permission Audit (${perms.length} role-feature pairs)`);
  console.log(`  Sheet 5: Test Coverage (${testRows.length} rows)`);
  console.log(`  Sheet 6: Outstanding Gaps (${gaps.length} gaps)`);
}

generate().catch(err => { console.error(err); process.exit(1); });
