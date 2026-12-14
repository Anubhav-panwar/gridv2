'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Grid V2 Mobile M02';
  wb.created = new Date();

  const ws = wb.addWorksheet('M02 Navigation');

  ws.columns = [
    { header: 'Test ID',         key: 'id',       width: 12 },
    { header: 'Platform',        key: 'platform',  width: 14 },
    { header: 'Scenario',        key: 'scenario',  width: 40 },
    { header: 'Preconditions',   key: 'pre',       width: 36 },
    { header: 'Steps',           key: 'steps',     width: 50 },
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

  const rows = [
    // Automated — role helper unit tests
    ['M02-A01','Both','canUseFieldActivity returns true for MEMBER','roles.ts loaded','1. Call canUseFieldActivity("MEMBER")','returns true','PASS','Automated','jest'],
    ['M02-A02','Both','canUseFieldActivity returns false for ADMIN','roles.ts loaded','1. Call canUseFieldActivity("ADMIN")','returns false','PASS','Automated','jest'],
    ['M02-A03','Both','canUseFieldActivity returns false for MANAGER','roles.ts loaded','1. Call canUseFieldActivity("MANAGER")','returns false','PASS','Automated','jest'],
    ['M02-A04','Both','canUseFieldActivity returns false for unknown role','roles.ts loaded','1. Call canUseFieldActivity("GUEST")','returns false','PASS','Automated','jest'],
    ['M02-A05','Both','canManageTeam returns true for ADMIN','roles.ts loaded','1. Call canManageTeam("ADMIN")','returns true','PASS','Automated','jest'],
    ['M02-A06','Both','canManageTeam returns true for MANAGER','roles.ts loaded','1. Call canManageTeam("MANAGER")','returns true','PASS','Automated','jest'],
    ['M02-A07','Both','canManageTeam returns false for MEMBER','roles.ts loaded','1. Call canManageTeam("MEMBER")','returns false','PASS','Automated','jest'],
    ['M02-A08','Both','canEditMasters returns true for ADMIN only','roles.ts loaded','1. Call canEditMasters for each role','true for ADMIN; false for MANAGER, MEMBER','PASS','Automated','jest'],
    ['M02-A09','Both','hasMemberFeatures returns true for MEMBER only','roles.ts loaded','1. Call hasMemberFeatures for each role','true for MEMBER; false for ADMIN, MANAGER','PASS','Automated','jest'],
    ['M02-A10','Both','All 5 tabs are present in layout','tab list constant','1. Check tabs array','today, tasks, leads, vendors, more all present','PASS','Automated','jest'],
    ['M02-A11','Both','More screen shows field section only for MEMBER','role helpers','1. canUseFieldActivity per role','MEMBER=true; ADMIN=false; MANAGER=false','PASS','Automated','jest'],
    ['M02-A12','Both','More screen shows management section for ADMIN + MANAGER','role helpers','1. canManageTeam per role','ADMIN=true; MANAGER=true; MEMBER=false','PASS','Automated','jest'],
    ['M02-A13','Both','More screen shows admin section only for ADMIN','role helpers','1. canEditMasters per role','ADMIN=true; MANAGER=false; MEMBER=false','PASS','Automated','jest'],
    ['M02-A14','Both','Auth guard: redirect when user=null, isLoading=false','store state','1. shouldRedirectToLogin(null, false)','returns true','PASS','Automated','jest'],
    ['M02-A15','Both','Auth guard: no redirect when user is set','store state','1. shouldRedirectToLogin({id:"1"}, false)','returns false','PASS','Automated','jest'],
    ['M02-A16','Both','Auth guard: no redirect while loading (restoreSession)','store state','1. shouldRedirectToLogin(null, true)','returns false (wait for restore)','PASS','Automated','jest'],
    ['M02-A17','Both','Index route href:null — hidden from tab bar','layout config','1. Check index options.href','href is null','PASS','Automated','jest'],
    // Manual — Android
    ['M02-M01','Android','5 tabs render after login','User is signed in','1. Sign in\n2. Observe bottom tab bar','5 tabs visible: Today, Tasks, Leads, Vendors, More with icons and labels','Not Run','Manual',''],
    ['M02-M02','Android','Tab switching — Today','Signed in; on another tab','1. Tap Today tab','Today screen shown; active dot appears under Today icon','Not Run','Manual',''],
    ['M02-M03','Android','Tab switching — Tasks','Signed in','1. Tap Tasks tab','Tasks placeholder screen shown with correct title','Not Run','Manual',''],
    ['M02-M04','Android','Tab switching — Leads','Signed in','1. Tap Leads tab','Leads placeholder screen shown with correct title','Not Run','Manual',''],
    ['M02-M05','Android','Tab switching — Vendors','Signed in','1. Tap Vendors tab','Vendors placeholder screen shown with correct title','Not Run','Manual',''],
    ['M02-M06','Android','Tab switching — More','Signed in','1. Tap More tab','More screen shown with profile card and menu rows','Not Run','Manual',''],
    ['M02-M07','Android','More screen — profile card','Signed in as Admin','1. Open More tab','Avatar circle with initials, display name, role name visible','Not Run','Manual',''],
    ['M02-M08','Android','More screen — ADMIN sees management + admin sections','Signed in as Admin','1. Open More tab','Management section (Dashboard, People) and Administration section visible; Field section hidden','Not Run','Manual',''],
    ['M02-M09','Android','More screen — MEMBER sees field section only','Signed in as MEMBER user','1. Open More tab','Field section visible (Leave, Reporting times, Field Activity); Management and Administration hidden','Not Run','Manual',''],
    ['M02-M10','Android','More screen — MANAGER sees management, not admin','Signed in as Manager','1. Open More tab','Management section visible; Administration section hidden; Field section hidden','Not Run','Manual',''],
    ['M02-M11','Android','Sign out via More screen','Signed in','1. Tap More\n2. Tap Sign out\n3. Tap Sign out in alert','Confirmation alert shown; on confirm, app navigates to login screen','Not Run','Manual',''],
    ['M02-M12','Android','Sign out cancel stays on app','Signed in','1. Tap More\n2. Tap Sign out\n3. Tap Cancel','Alert dismissed; user stays on More screen, still signed in','Not Run','Manual',''],
    ['M02-M13','Android','Today screen — MEMBER sees Field Activity card','Signed in as MEMBER','1. Open Today tab','Field Activity card visible with Start/End my day button','Not Run','Manual',''],
    ['M02-M14','Android','Today screen — ADMIN sees basic workspace','Signed in as ADMIN','1. Open Today tab','Name and role shown; no Field Activity card','Not Run','Manual',''],
    ['M02-M15','Android','Back press on tab root','Signed in; on Tasks tab','1. Press Android back','App stays in task list (no crash/exit)','Not Run','Manual',''],
    ['M02-M16','Android','Session restored — tabs load on reopen','User previously signed in','1. Kill app\n2. Reopen','Loading spinner briefly, then 5-tab shell with correct user','Not Run','Manual',''],
    // Manual — iOS
    ['M02-M17','iOS','5 tabs render on iOS after login','Signed in','1. Sign in\n2. Observe tab bar','5 tabs visible with icons and labels; safe area respected','Not Run','Manual',''],
    ['M02-M18','iOS','More screen — sign out on iOS','Signed in','1. Tap More\n2. Tap Sign out\n3. Confirm','Alert uses iOS action sheet style; on confirm navigates to login','Not Run','Manual',''],
    ['M02-M19','iOS','Tab bar height on iPhone with home indicator','iPhone with home bar','1. Observe tab bar','Tab bar extends below safe area; icons not clipped','Not Run','Manual',''],
    ['M02-M20','iOS','Session restored on iOS reopen','User previously signed in','1. Kill from app switcher\n2. Reopen','Loading then correct 5-tab shell','Not Run','Manual',''],
  ];

  for (const [id, platform, scenario, pre, steps, expected, actual, status, remarks] of rows) {
    const row = ws.addRow({ id, platform, scenario, pre, steps, expected, actual, status, remarks });
    row.eachCell(cell => { cell.alignment = { wrapText: true, vertical: 'top' }; });

    const statusCell = row.getCell('status');
    if (status === 'PASS') {
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD4EDDA' } };
      statusCell.font = { color: { argb: 'FF155724' }, bold: true };
    } else {
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F9FA' } };
      statusCell.font = { color: { argb: 'FF6C757D' }, bold: true };
    }
  }

  ws.views = [{ state: 'frozen', ySplit: 1 }];

  const outPath = 'd:/CODEPLACED/grid/docs/testing/mobile/M02_Navigation_Testing.xlsx';
  await wb.xlsx.writeFile(outPath);
  console.log('Written:', outPath);
}

generate().catch(err => { console.error(err); process.exit(1); });
