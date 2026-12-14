'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Grid V2 Mobile M03';
  wb.created = new Date();

  const ws = wb.addWorksheet('M03 Today Dashboard');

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
    // Automated — utility functions
    ['M03-A01','Both','greeting() — Good morning for IST 06:00','utils loaded','1. greeting(UTC 00:30)','returns "Good morning"','PASS','Automated','jest'],
    ['M03-A02','Both','greeting() — Good morning for IST 11:00','utils loaded','1. greeting(UTC 05:30)','returns "Good morning"','PASS','Automated','jest'],
    ['M03-A03','Both','greeting() — Good afternoon for IST 12:00','utils loaded','1. greeting(UTC 06:30)','returns "Good afternoon"','PASS','Automated','jest'],
    ['M03-A04','Both','greeting() — Good afternoon for IST 14:00','utils loaded','1. greeting(UTC 08:30)','returns "Good afternoon"','PASS','Automated','jest'],
    ['M03-A05','Both','greeting() — Good evening for IST 18:00','utils loaded','1. greeting(UTC 12:30)','returns "Good evening"','PASS','Automated','jest'],
    ['M03-A06','Both','greeting() — Good evening for IST 20:30','utils loaded','1. greeting(UTC 15:00)','returns "Good evening"','PASS','Automated','jest'],
    ['M03-A07','Both','greeting() — Good night for IST 22:00','utils loaded','1. greeting(UTC 16:30)','returns "Good night"','PASS','Automated','jest'],
    ['M03-A08','Both','formatDashboardDate — contains month, year, day','utils loaded','1. formatDashboardDate("2026-12-11")','contains "Dec", "2026", "11"','PASS','Automated','jest'],
    ['M03-A09','Both','formatDashboardDate — contains day of week (Friday)','utils loaded','1. formatDashboardDate("2026-12-11")','contains "Friday"','PASS','Automated','jest'],
    ['M03-A10','Both','formatTime — returns HH:MM AM/PM','utils loaded','1. formatTime("2026-12-11T08:30:00Z")','matches /\\d+:\\d+ (AM|PM)/i','PASS','Automated','jest'],
    ['M03-A11','Both','formatTime — returns non-empty string','utils loaded','1. formatTime(any ISO string)','length > 0','PASS','Automated','jest'],
    ['M03-A12','Both','taskDueLabel — null for null dueAt','utils loaded','1. taskDueLabel(null, from, to)','returns null','PASS','Automated','jest'],
    ['M03-A13','Both','taskDueLabel — Overdue for past date','utils loaded','1. taskDueLabel(yesterday, from, to)','returns "Overdue"','PASS','Automated','jest'],
    ['M03-A14','Both','taskDueLabel — Today HH:MM for today','utils loaded','1. taskDueLabel(midday, from, to)','starts with "Today "','PASS','Automated','jest'],
    ['M03-A15','Both','taskDueLabel — date string for future','utils loaded','1. taskDueLabel(nextWeek, from, to)','not null, not "Overdue", not "Today"','PASS','Automated','jest'],
    ['M03-A16','Both','isOverdue — true for before today','utils loaded','1. isOverdue(before, from)','returns true','PASS','Automated','jest'],
    ['M03-A17','Both','isOverdue — false for equals today start','utils loaded','1. isOverdue(from, from)','returns false','PASS','Automated','jest'],
    ['M03-A18','Both','isOverdue — false for future date','utils loaded','1. isOverdue(future, from)','returns false','PASS','Automated','jest'],
    ['M03-A19','Both','leadTypeLabel — INDUSTRIAL → Industrial','utils loaded','1. leadTypeLabel("INDUSTRIAL")','returns "Industrial"','PASS','Automated','jest'],
    ['M03-A20','Both','leadTypeLabel — RETAIL → Retail','utils loaded','1. leadTypeLabel("RETAIL")','returns "Retail"','PASS','Automated','jest'],
    ['M03-A21','Both','leadTypeLabel — TEAAS → TEaaS','utils loaded','1. leadTypeLabel("TEAAS")','returns "TEaaS"','PASS','Automated','jest'],
    ['M03-A22','Both','leadTypeLabel — unknown type passes through','utils loaded','1. leadTypeLabel("OTHER")','returns "OTHER"','PASS','Automated','jest'],
    ['M03-A23','Both','priorityLabel — HIGH → High','utils loaded','1. priorityLabel("HIGH")','returns "High"','PASS','Automated','jest'],
    ['M03-A24','Both','priorityLabel — NORMAL → Normal','utils loaded','1. priorityLabel("NORMAL")','returns "Normal"','PASS','Automated','jest'],
    ['M03-A25','Both','priorityLabel — LOW → Low','utils loaded','1. priorityLabel("LOW")','returns "Low"','PASS','Automated','jest'],
    ['M03-A26','Both','totalDueToday — sums tasks + follow-ups','utils loaded','1. totalDueToday(3, 2)','returns 5','PASS','Automated','jest'],
    ['M03-A27','Both','totalDueToday — returns 0 when both zero','utils loaded','1. totalDueToday(0, 0)','returns 0','PASS','Automated','jest'],
    ['M03-A28','Both','totalOverdue — sums overdue tasks + follow-ups','utils loaded','1. totalOverdue(1, 4)','returns 5','PASS','Automated','jest'],
    ['M03-A29','Both','totalOverdue — returns 0 when both zero','utils loaded','1. totalOverdue(0, 0)','returns 0','PASS','Automated','jest'],
    ['M03-A30','Both','istDayBoundsFromDate — from is midnight IST','utils loaded','1. istDayBoundsFromDate("2026-12-11").from','equals 2026-12-10T18:30:00.000Z','PASS','Automated','jest'],
    ['M03-A31','Both','istDayBoundsFromDate — to is exactly 24h after from','utils loaded','1. to - from','equals 86_400_000 ms','PASS','Automated','jest'],
    ['M03-A32','Both','istDayBoundsFromDate — midday within bounds','utils loaded','1. check 2026-12-11T06:00Z against bounds','returns true (in range)','PASS','Automated','jest'],
    ['M03-A33','Both','istDayBoundsFromDate — tomorrow outside bounds','utils loaded','1. check 2026-12-12T10:00Z against bounds','returns false (out of range)','PASS','Automated','jest'],
    ['M03-A34','Both','summary totals accumulate correctly','utils loaded','1. totalDueToday(2,2) + totalOverdue(1,1)','4 + 2 = 6','PASS','Automated','jest'],
    ['M03-A35','Both','empty summary results in all zeros','utils loaded','1. totalDueToday(0,0) + totalOverdue(0,0)','0 + 0 = 0','PASS','Automated','jest'],
    ['M03-A36','Both','all lead types mapped correctly','utils loaded','1. leadTypeLabel for INDUSTRIAL/RETAIL/TEAAS','Industrial / Retail / TEaaS','PASS','Automated','jest'],
    ['M03-A37','Both','all priority labels are human-readable','utils loaded','1. priorityLabel for HIGH/NORMAL/LOW','High / Normal / Low','PASS','Automated','jest'],
    // Manual — Android
    ['M03-M01','Android','Today screen loads after login','User signed in; backend running','1. Sign in\n2. Tap Today tab','Dashboard loads: date header, greeting, 4 summary cards visible','Not Run','Manual',''],
    ['M03-M02','Android','Greeting shows correct time-of-day message','Signed in; IST morning','1. Open Today tab between 5am-12pm IST','Greeting shows "Good morning, [FirstName]"','Not Run','Manual',''],
    ['M03-M03','Android','Summary cards show correct data','Signed in; tasks/follow-ups exist','1. Open Today tab\n2. Note summary card values','4 cards: Open Tasks, Due Today, Overdue, Site Visits all show correct counts','Not Run','Manual',''],
    ['M03-M04','Android','Overdue card is red when overdue items exist','Signed in; at least 1 overdue task or follow-up','1. Open Today tab','Overdue card value shown in red (#C8183A)','Not Run','Manual',''],
    ['M03-M05','Android','Overdue card is grey when nothing is overdue','No overdue items','1. Open Today tab','Overdue card value shown in muted grey color','Not Run','Manual',''],
    ['M03-M06','Android','My Tasks section shows active tasks','Signed in; tasks assigned to user','1. Open Today tab\n2. Scroll to My Tasks','Tasks displayed with title, priority badge, due label, lead name','Not Run','Manual',''],
    ['M03-M07','Android','My Tasks empty state','User has no tasks','1. Open Today tab','My Tasks section shows "No active tasks due today."','Not Run','Manual',''],
    ['M03-M08','Android','Follow-ups section shows pending follow-ups','Signed in; follow-ups due today','1. Open Today tab\n2. Scroll to Follow-ups','Follow-ups displayed with lead name, type, overdue/today label','Not Run','Manual',''],
    ['M03-M09','Android','Follow-ups empty state','User has no pending follow-ups','1. Open Today tab','Follow-ups section shows "No pending follow-ups due today."','Not Run','Manual',''],
    ['M03-M10','Android','Timeline section shows today\'s activity','Signed in; has tasks/visits today','1. Open Today tab\n2. Scroll to Timeline','Timeline items shown chronologically with time, icon, title','Not Run','Manual',''],
    ['M03-M11','Android','Timeline hidden when empty','No activities today','1. Open Today tab','Timeline section not rendered if no items','Not Run','Manual',''],
    ['M03-M12','Android','Field Activity strip — MEMBER with active session','Signed in as MEMBER; working day started','1. Open Today tab','Green strip: "Working day active · started HH:MM"','Not Run','Manual',''],
    ['M03-M13','Android','Field Activity strip — MEMBER without session','Signed in as MEMBER; no active session','1. Open Today tab','Muted strip: "Working day not started"','Not Run','Manual',''],
    ['M03-M14','Android','Field Activity strip hidden for ADMIN','Signed in as ADMIN','1. Open Today tab','No field activity strip visible','Not Run','Manual',''],
    ['M03-M15','Android','Attendance strip shows when checked in','Signed in; attendance checked in today','1. Open Today tab','Green strip: "Checked in · [Office] at HH:MM"','Not Run','Manual',''],
    ['M03-M16','Android','Pull-to-refresh updates data','Signed in; dashboard loaded','1. Pull down on screen\n2. Release','Loading spinner shown; data refreshes with latest from server','Not Run','Manual',''],
    ['M03-M17','Android','Focus refresh — data reloads on tab switch','Signed in; on another tab','1. Switch to another tab\n2. Switch back to Today','Dashboard automatically refreshes without manual pull','Not Run','Manual',''],
    ['M03-M18','Android','Error state shown on network failure','Device offline or server down','1. Turn on airplane mode\n2. Open Today tab','Error illustration with message and "Try again" button visible','Not Run','Manual',''],
    ['M03-M19','Android','Retry button reloads dashboard','Error state shown','1. Tap "Try again"','New network request made; loads if back online','Not Run','Manual',''],
    ['M03-M20','Android','Error banner on stale data refresh failure','Data previously loaded; now offline','1. Pull to refresh while offline','Stale data remains; error banner appears at bottom with Retry link','Not Run','Manual',''],
    ['M03-M21','Android','Loading state shows spinner','Fresh load or slow connection','1. Open Today tab on slow network','Spinner and "Loading your dashboard…" text shown while loading','Not Run','Manual',''],
    ['M03-M22','Android','Overdue task row shows red label','Task with past dueAt assigned to user','1. Open Today tab\n2. Find an overdue task','Due label reads "Overdue" in red','Not Run','Manual',''],
    ['M03-M23','Android','Task row shows lead company name','Task linked to a lead','1. Open Today tab\n2. Find a task with a lead','Lead company name and type shown below task title','Not Run','Manual',''],
    // Manual — iOS
    ['M03-M24','iOS','Today screen loads after login (iOS)','User signed in; backend running','1. Sign in\n2. Tap Today tab','Dashboard loads correctly on iOS','Not Run','Manual',''],
    ['M03-M25','iOS','Summary cards layout on iPhone','Signed in','1. Open Today tab','4 cards arranged in 2×2 grid; no overlap or overflow','Not Run','Manual',''],
    ['M03-M26','iOS','Pull-to-refresh on iOS','Signed in; dashboard loaded','1. Pull down on Today screen','iOS-style spinner; data refreshes','Not Run','Manual',''],
    ['M03-M27','iOS','Error state renders on iOS','Device offline','1. Open Today in airplane mode','Error state with "Try again" button visible and tappable','Not Run','Manual',''],
    ['M03-M28','iOS','Safe area respected on iPhone with notch','iPhone with notch/dynamic island','1. Open Today tab','Content not hidden behind notch; date/greeting fully visible','Not Run','Manual',''],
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

  const outPath = 'd:/CODEPLACED/grid/docs/testing/mobile/M03_Today_Dashboard_Testing.xlsx';
  await wb.xlsx.writeFile(outPath);
  console.log('Written:', outPath);
}

generate().catch(err => { console.error(err); process.exit(1); });
