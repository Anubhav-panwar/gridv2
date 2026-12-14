'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Grid V2 Mobile M04';
  wb.created = new Date();

  const ws = wb.addWorksheet('M04 Tasks');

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
    ['M04-A01','Both','statusLabel OPEN → "To-Do"','utils loaded','1. statusLabel("OPEN")','returns "To-Do"','PASS','Automated','jest'],
    ['M04-A02','Both','statusLabel IN_PROGRESS → "In Progress"','utils loaded','1. statusLabel("IN_PROGRESS")','returns "In Progress"','PASS','Automated','jest'],
    ['M04-A03','Both','statusLabel COMPLETED → "Done"','utils loaded','1. statusLabel("COMPLETED")','returns "Done"','PASS','Automated','jest'],
    ['M04-A04','Both','statusLabel CANCELLED → "Cancelled"','utils loaded','1. statusLabel("CANCELLED")','returns "Cancelled"','PASS','Automated','jest'],
    ['M04-A05','Both','STATUS_LABEL covers all four statuses','utils loaded','1. Object.keys(STATUS_LABEL)','4 entries: OPEN, IN_PROGRESS, COMPLETED, CANCELLED','PASS','Automated','jest'],
    ['M04-A06','Both','priorityColor HIGH → error red','utils loaded','1. priorityColor("HIGH")','returns "#C8183A"','PASS','Automated','jest'],
    ['M04-A07','Both','priorityColor NORMAL → primary green','utils loaded','1. priorityColor("NORMAL")','returns "#1B5E3F"','PASS','Automated','jest'],
    ['M04-A08','Both','priorityColor LOW → muted grey','utils loaded','1. priorityColor("LOW")','returns "#6B746F"','PASS','Automated','jest'],
    ['M04-A09','Both','priorityLabel HIGH → "High"','utils loaded','1. priorityLabel("HIGH")','returns "High"','PASS','Automated','jest'],
    ['M04-A10','Both','priorityLabel NORMAL → "Normal"','utils loaded','1. priorityLabel("NORMAL")','returns "Normal"','PASS','Automated','jest'],
    ['M04-A11','Both','priorityLabel LOW → "Low"','utils loaded','1. priorityLabel("LOW")','returns "Low"','PASS','Automated','jest'],
    ['M04-A12','Both','statusActions OPEN → Start/Complete/Cancel','utils loaded','1. statusActions("OPEN").map(a=>a.next)','contains IN_PROGRESS, COMPLETED, CANCELLED','PASS','Automated','jest'],
    ['M04-A13','Both','statusActions IN_PROGRESS → Complete/Re-open/Cancel','utils loaded','1. statusActions("IN_PROGRESS").map(a=>a.next)','contains COMPLETED, OPEN, CANCELLED','PASS','Automated','jest'],
    ['M04-A14','Both','statusActions COMPLETED → Re-open only','utils loaded','1. statusActions("COMPLETED")','length 1; next=OPEN','PASS','Automated','jest'],
    ['M04-A15','Both','statusActions CANCELLED → Re-open only','utils loaded','1. statusActions("CANCELLED")','length 1; next=OPEN','PASS','Automated','jest'],
    ['M04-A16','Both','OPEN Start action style is "primary"','utils loaded','1. statusActions("OPEN") find Start','style="primary"','PASS','Automated','jest'],
    ['M04-A17','Both','OPEN Cancel action style is "danger"','utils loaded','1. statusActions("OPEN") find Cancel','style="danger"','PASS','Automated','jest'],
    ['M04-A18','Both','IN_PROGRESS Complete style is "primary"','utils loaded','1. statusActions("IN_PROGRESS") find Complete','style="primary"','PASS','Automated','jest'],
    ['M04-A19','Both','COMPLETED Re-open style is "secondary"','utils loaded','1. statusActions("COMPLETED")[0].style','returns "secondary"','PASS','Automated','jest'],
    ['M04-A20','Both','shortDueLabel returns null for null','utils loaded','1. shortDueLabel(null)','returns null','PASS','Automated','jest'],
    ['M04-A21','Both','shortDueLabel returns "Overdue" for past','utils loaded','1. shortDueLabel(yesterday)','returns "Overdue"','PASS','Automated','jest'],
    ['M04-A22','Both','shortDueLabel returns "Due today" within 24h','utils loaded','1. shortDueLabel(inTwoHours)','returns "Due today"','PASS','Automated','jest'],
    ['M04-A23','Both','shortDueLabel returns "Tomorrow" for 25-48h','utils loaded','1. shortDueLabel(tomorrow)','returns "Tomorrow"','PASS','Automated','jest'],
    ['M04-A24','Both','shortDueLabel returns date string for far future','utils loaded','1. shortDueLabel(nextMonth)','not null, not Overdue/Due today/Tomorrow','PASS','Automated','jest'],
    ['M04-A25','Both','isTaskOverdue true for OPEN with past dueAt','utils loaded','1. isTaskOverdue(yesterday, "OPEN")','returns true','PASS','Automated','jest'],
    ['M04-A26','Both','isTaskOverdue true for IN_PROGRESS with past dueAt','utils loaded','1. isTaskOverdue(yesterday, "IN_PROGRESS")','returns true','PASS','Automated','jest'],
    ['M04-A27','Both','isTaskOverdue false for COMPLETED even past','utils loaded','1. isTaskOverdue(yesterday, "COMPLETED")','returns false','PASS','Automated','jest'],
    ['M04-A28','Both','isTaskOverdue false for CANCELLED even past','utils loaded','1. isTaskOverdue(yesterday, "CANCELLED")','returns false','PASS','Automated','jest'],
    ['M04-A29','Both','isTaskOverdue false for null dueAt','utils loaded','1. isTaskOverdue(null, "OPEN")','returns false','PASS','Automated','jest'],
    ['M04-A30','Both','isTaskOverdue false for future dueAt','utils loaded','1. isTaskOverdue(tomorrow, "OPEN")','returns false','PASS','Automated','jest'],
    ['M04-A31','Both','validateTitle empty → error','utils loaded','1. validateTitle("")','returns non-null error string','PASS','Automated','jest'],
    ['M04-A32','Both','validateTitle whitespace → error','utils loaded','1. validateTitle("   ")','returns non-null error string','PASS','Automated','jest'],
    ['M04-A33','Both','validateTitle single char → error','utils loaded','1. validateTitle("A")','returns non-null error string','PASS','Automated','jest'],
    ['M04-A34','Both','validateTitle 2 chars → valid','utils loaded','1. validateTitle("AB")','returns null','PASS','Automated','jest'],
    ['M04-A35','Both','validateTitle > 200 chars → error','utils loaded','1. validateTitle("A".repeat(201))','returns non-null error string','PASS','Automated','jest'],
    ['M04-A36','Both','validateTitle exactly 200 chars → valid','utils loaded','1. validateTitle("A".repeat(200))','returns null','PASS','Automated','jest'],
    ['M04-A37','Both','validateDueDate empty → valid (optional)','utils loaded','1. validateDueDate("")','returns null','PASS','Automated','jest'],
    ['M04-A38','Both','validateDueDate wrong format → error','utils loaded','1. validateDueDate("11/12/2026")','returns non-null error','PASS','Automated','jest'],
    ['M04-A39','Both','validateDueDate valid YYYY-MM-DD → null','utils loaded','1. validateDueDate("2026-12-25")','returns null','PASS','Automated','jest'],
    ['M04-A40','Both','validateDueDate invalid calendar date → error','utils loaded','1. validateDueDate("2026-13-01")','returns non-null error','PASS','Automated','jest'],
    ['M04-A41','Both','assigneesLabel empty → "Unassigned"','utils loaded','1. assigneesLabel([])','returns "Unassigned"','PASS','Automated','jest'],
    ['M04-A42','Both','assigneesLabel single assignee → first name','utils loaded','1. assigneesLabel([{user:{displayName:"John Doe"}}])','returns "John"','PASS','Automated','jest'],
    ['M04-A43','Both','assigneesLabel two → joined first names','utils loaded','1. assigneesLabel([John, Jane])','returns "John, Jane"','PASS','Automated','jest'],
    ['M04-A44','Both','assigneesLabel 4 → 3 names + +1','utils loaded','1. assigneesLabel([A,B,C,D])','contains "+1"','PASS','Automated','jest'],
    ['M04-A45','Both','assigneesLabel exactly 3 → no overflow','utils loaded','1. assigneesLabel([A,B,C])','returns "Alice, Bob, Charlie" no "+"','PASS','Automated','jest'],
    ['M04-A46','Both','statusBadgeStyle returns bg+text for all statuses','utils loaded','1. statusBadgeStyle for each status','4 unique bg colors','PASS','Automated','jest'],
    ['M04-A47','Both','All status transitions use valid status values','utils loaded','1. statusActions for all statuses','all next values in OPEN/IN_PROGRESS/COMPLETED/CANCELLED','PASS','Automated','jest'],
    ['M04-A48','Both','All priorities return hex color strings','utils loaded','1. priorityColor for HIGH/NORMAL/LOW','each matches /^#[0-9A-Fa-f]{6}$/','PASS','Automated','jest'],
    ['M04-A49','Both','Every valid status has at least 1 action','utils loaded','1. statusActions for each status','length >= 1','PASS','Automated','jest'],
    ['M04-A50','Both','validateTitle trims before length check','utils loaded','1. validateTitle("  A  ")','error (1 real char); validateTitle("  AB  ") null','PASS','Automated','jest'],
    // Manual — Android
    ['M04-M01','Android','Tasks screen loads after login','User signed in; tasks exist in backend','1. Sign in\n2. Tap Tasks tab','Tasks list loads with task cards, search bar, filter chips','Not Run','Manual',''],
    ['M04-M02','Android','Task card shows title, status badge, priority bar','Signed in; at least one task','1. Open Tasks tab','Each card: left colored priority bar, title, status badge visible','Not Run','Manual',''],
    ['M04-M03','Android','Task card shows assignees and due label','Signed in; task with assignees and dueAt','1. Open Tasks tab','Card footer: user icon + name(s), clock + due label','Not Run','Manual',''],
    ['M04-M04','Android','Overdue task shows "Overdue" in red','Signed in; task with past dueAt in OPEN status','1. Open Tasks tab','Due label shows "Overdue" in red color','Not Run','Manual',''],
    ['M04-M05','Android','Filter chip — All shows all active tasks','Signed in','1. Tap "All" chip','All tasks shown; count label matches total','Not Run','Manual',''],
    ['M04-M06','Android','Filter chip — To-Do shows only OPEN tasks','Signed in','1. Tap "To-Do" chip','Only OPEN tasks; none with In Progress or Done badge','Not Run','Manual',''],
    ['M04-M07','Android','Filter chip — In Progress shows IN_PROGRESS','Signed in','1. Tap "In Progress" chip','Only In Progress tasks shown','Not Run','Manual',''],
    ['M04-M08','Android','Filter chip — Done shows COMPLETED','Signed in','1. Tap "Done" chip','Only Done tasks shown','Not Run','Manual',''],
    ['M04-M09','Android','Search filters tasks by title','Signed in; multiple tasks','1. Type part of a task title in search bar','List filters to matching tasks within ~400 ms','Not Run','Manual',''],
    ['M04-M10','Android','Search empty state when no matches','Signed in','1. Search for nonsense text','Shows "No matching tasks" empty state','Not Run','Manual',''],
    ['M04-M11','Android','Pull-to-refresh updates list','Signed in; dashboard loaded','1. Pull down on task list','Spinner shows; list refreshes with latest data','Not Run','Manual',''],
    ['M04-M12','Android','FAB opens create task modal','Signed in','1. Tap + FAB','New Task modal slides up with title field focused','Not Run','Manual',''],
    ['M04-M13','Android','Create task — title validation','Create modal open','1. Leave title blank\n2. Tap Create Task','Error "Title is required." shown; request not sent','Not Run','Manual',''],
    ['M04-M14','Android','Create task — 1-char title rejected','Create modal open','1. Enter "A" as title\n2. Tap Create Task','Error "Title must be at least 2 characters."','Not Run','Manual',''],
    ['M04-M15','Android','Create task — due date format validation','Create modal open','1. Enter "11/12/2026" for due date\n2. Submit','Error "Use YYYY-MM-DD format."','Not Run','Manual',''],
    ['M04-M16','Android','Create task — success flow','Signed in; backend running','1. Enter valid title\n2. Set priority\n3. Tap Create Task','Modal closes; task appears in list; toast/refresh','Not Run','Manual',''],
    ['M04-M17','Android','Create task — priority picker selects correctly','Create modal open','1. Tap High\n2. Tap Low\n3. Tap Normal','Selected priority chip shows accent color','Not Run','Manual',''],
    ['M04-M18','Android','Tap task card opens detail modal','Signed in; at least one task','1. Tap a task card','Detail modal slides up with task title and meta','Not Run','Manual',''],
    ['M04-M19','Android','Detail modal — shows all meta fields','Task with due, assignees, lead','1. Open task detail','Status, Priority, Due, Assigned to, Lead all visible','Not Run','Manual',''],
    ['M04-M20','Android','Detail modal — OPEN task shows Start action','Task with OPEN status','1. Open task detail','Start, Complete, Cancel action buttons visible','Not Run','Manual',''],
    ['M04-M21','Android','Detail modal — Start changes status to In Progress','Task OPEN; signed in','1. Open detail\n2. Tap Start','Status badge updates to In Progress; list refreshed','Not Run','Manual',''],
    ['M04-M22','Android','Detail modal — Complete changes status to Done','Task OPEN or IN_PROGRESS','1. Open detail\n2. Tap Complete','Status badge updates to Done','Not Run','Manual',''],
    ['M04-M23','Android','Detail modal — Cancel changes status to Cancelled','Task OPEN or IN_PROGRESS','1. Open detail\n2. Tap Cancel','Status badge updates to Cancelled','Not Run','Manual',''],
    ['M04-M24','Android','Detail modal — COMPLETED shows only Re-open','Task with COMPLETED status','1. Open task detail','Only Re-open button visible (no Start/Cancel)','Not Run','Manual',''],
    ['M04-M25','Android','Detail modal — Add comment','Task detail open','1. Type a comment\n2. Tap send button','Comment appears in list immediately','Not Run','Manual',''],
    ['M04-M26','Android','Detail modal — Send disabled when empty','Task detail open; empty comment field','1. Observe send button','Send button appears disabled (grey)','Not Run','Manual',''],
    ['M04-M27','Android','Detail modal — close returns to list','Task detail open','1. Tap X button','Modal closes; list visible and unchanged','Not Run','Manual',''],
    ['M04-M28','Android','Today → Tasks navigation','Signed in; Today screen showing tasks','1. Tap a task row on Today screen','App navigates to Tasks tab','Not Run','Manual',''],
    ['M04-M29','Android','Error state shown on network failure','Device offline','1. Turn airplane mode on\n2. Open Tasks tab','Error illustration with "Couldn\'t load tasks" and "Try again"','Not Run','Manual',''],
    ['M04-M30','Android','Retry reloads after error','Error state shown; device back online','1. Tap "Try again"','New request made; tasks load if online','Not Run','Manual',''],
    ['M04-M31','Android','Empty state for new user','Signed in; no tasks assigned','1. Open Tasks tab','Shows "No tasks yet" empty state with + hint','Not Run','Manual',''],
    ['M04-M32','Android','Focus refresh when switching back to Tasks tab','On another tab; new task created elsewhere','1. Navigate away from Tasks\n2. Navigate back','List auto-refreshes on tab focus','Not Run','Manual',''],
    // Manual — iOS
    ['M04-M33','iOS','Tasks screen loads on iOS','Signed in; backend running','1. Sign in\n2. Tap Tasks tab','Tasks list loads correctly on iOS','Not Run','Manual',''],
    ['M04-M34','iOS','Create task modal keyboard avoidance (iOS)','Create modal open; keyboard shown','1. Tap title field\n2. Keyboard slides up','Modal content scrolls up; submit button visible above keyboard','Not Run','Manual',''],
    ['M04-M35','iOS','Detail modal keyboard avoidance (iOS)','Detail modal open; comment field','1. Tap comment field\n2. Keyboard slides up','Comment input and send button remain visible','Not Run','Manual',''],
    ['M04-M36','iOS','Modal close on swipe down (iOS page sheet)','Modal open','1. Swipe down on modal','Modal dismisses; list visible','Not Run','Manual',''],
    ['M04-M37','iOS','Pull-to-refresh on iOS','Tasks loaded','1. Pull down on task list','iOS native spinner; list refreshes','Not Run','Manual',''],
    ['M04-M38','iOS','Status change reflects immediately on iOS','Task detail open','1. Tap a status action','Badge updates immediately without full reload','Not Run','Manual',''],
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

  const outPath = 'd:/CODEPLACED/grid/docs/testing/mobile/M04_Tasks_Testing.xlsx';
  await wb.xlsx.writeFile(outPath);
  console.log('Written:', outPath);
}

generate().catch(err => { console.error(err); process.exit(1); });
