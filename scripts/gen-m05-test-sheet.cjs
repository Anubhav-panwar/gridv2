'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');
const fs = require('fs');

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Grid V2 Mobile M05';
  wb.created = new Date();

  const ws = wb.addWorksheet('M05 Follow-ups');

  ws.columns = [
    { header: 'Test ID',         key: 'id',       width: 12 },
    { header: 'Platform',        key: 'platform',  width: 14 },
    { header: 'Scenario',        key: 'scenario',  width: 44 },
    { header: 'Preconditions',   key: 'pre',       width: 36 },
    { header: 'Steps',           key: 'steps',     width: 50 },
    { header: 'Expected Result', key: 'expected',  width: 44 },
    { header: 'Actual Result',   key: 'actual',    width: 32 },
    { header: 'Status',          key: 'status',    width: 12 },
    { header: 'Remarks',         key: 'remarks',   width: 30 },
  ];

  ws.getRow(1).eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF004E8C' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { wrapText: true, vertical: 'middle' };
  });
  ws.getRow(1).height = 32;

  // id | platform | scenario | preconditions | steps | expected | actual | status | remarks
  const rows = [
    // ── Automated — isFollowUpOverdue ───────────────────────────────────────
    ['M05-A01','Both','isFollowUpOverdue: past dueAt, no completedAt → true','utils loaded','1. isFollowUpOverdue(2 days ago, null)','returns true','PASS','Automated','jest'],
    ['M05-A02','Both','isFollowUpOverdue: future dueAt → false','utils loaded','1. isFollowUpOverdue(2 days future, null)','returns false','PASS','Automated','jest'],
    ['M05-A03','Both','isFollowUpOverdue: past dueAt but completedAt set → false','utils loaded','1. isFollowUpOverdue(past, now)','returns false (completed)','PASS','Automated','jest'],
    ['M05-A04','Both','isFollowUpOverdue: future dueAt, no completedAt → false','utils loaded','1. isFollowUpOverdue(future, null)','returns false','PASS','Automated','jest'],

    // ── Automated — isFollowUpDueToday ──────────────────────────────────────
    ['M05-A05','Both','isFollowUpDueToday: today noon → true','utils loaded','1. isFollowUpDueToday(today noon, null)','returns true','PASS','Automated','jest'],
    ['M05-A06','Both','isFollowUpDueToday: yesterday → false','utils loaded','1. isFollowUpDueToday(yesterday, null)','returns false','PASS','Automated','jest'],
    ['M05-A07','Both','isFollowUpDueToday: tomorrow → false','utils loaded','1. isFollowUpDueToday(tomorrow, null)','returns false','PASS','Automated','jest'],
    ['M05-A08','Both','isFollowUpDueToday: today but completedAt set → false','utils loaded','1. isFollowUpDueToday(todayNoon, now)','returns false','PASS','Automated','jest'],

    // ── Automated — followUpDueLabel ────────────────────────────────────────
    ['M05-A09','Both','followUpDueLabel: past pending → "Overdue"','utils loaded','1. followUpDueLabel(2 days ago, null)','returns "Overdue"','PASS','Automated','jest'],
    ['M05-A10','Both','followUpDueLabel: today pending → "Due today"','utils loaded','1. followUpDueLabel(today 23:59, null)','returns "Due today"','PASS','Automated','jest'],
    ['M05-A11','Both','followUpDueLabel: future pending → formatted date','utils loaded','1. followUpDueLabel(10 days future, null)','returns non-null, not Overdue or Due today','PASS','Automated','jest'],
    ['M05-A12','Both','followUpDueLabel: completedAt set → "Completed …"','utils loaded','1. followUpDueLabel(past, now)','starts with "Completed "','PASS','Automated','jest'],
    ['M05-A13','Both','followUpDueLabel: completed label contains month name','utils loaded','1. followUpDueLabel(past, "2026-11-15T10:00:00Z")','contains "Nov"','PASS','Automated','jest'],

    // ── Automated — formatFollowUpDate ──────────────────────────────────────
    ['M05-A14','Both','formatFollowUpDate: contains "Dec" and "2026"','utils loaded','1. formatFollowUpDate("2026-12-25T00:00:00Z")','contains "Dec" and "2026"','PASS','Automated','jest'],
    ['M05-A15','Both','formatFollowUpDate: returns non-empty string','utils loaded','1. formatFollowUpDate("2026-01-01T00:00:00Z")','length > 0','PASS','Automated','jest'],

    // ── Automated — leadTypeBadgeColor ──────────────────────────────────────
    ['M05-A16','Both','leadTypeBadgeColor: INDUSTRIAL → #1B5E3F','utils loaded','1. leadTypeBadgeColor("INDUSTRIAL")','returns "#1B5E3F"','PASS','Automated','jest'],
    ['M05-A17','Both','leadTypeBadgeColor: RETAIL → #7C4D00','utils loaded','1. leadTypeBadgeColor("RETAIL")','returns "#7C4D00"','PASS','Automated','jest'],
    ['M05-A18','Both','leadTypeBadgeColor: TEAAS → #004E8C','utils loaded','1. leadTypeBadgeColor("TEAAS")','returns "#004E8C"','PASS','Automated','jest'],
    ['M05-A19','Both','leadTypeBadgeColor: unknown → grey fallback','utils loaded','1. leadTypeBadgeColor("OTHER")','returns "#6B746F"','PASS','Automated','jest'],
    ['M05-A20','Both','leadTypeBadgeColor: all types return valid hex','utils loaded','1. leadTypeBadgeColor for INDUSTRIAL/RETAIL/TEAAS','each matches /^#[0-9A-Fa-f]{6}$/','PASS','Automated','jest'],

    // ── Automated — leadTypeBadgeBg ─────────────────────────────────────────
    ['M05-A21','Both','leadTypeBadgeBg: INDUSTRIAL → #E8F5E9','utils loaded','1. leadTypeBadgeBg("INDUSTRIAL")','returns "#E8F5E9"','PASS','Automated','jest'],
    ['M05-A22','Both','leadTypeBadgeBg: RETAIL → #FFF3E0','utils loaded','1. leadTypeBadgeBg("RETAIL")','returns "#FFF3E0"','PASS','Automated','jest'],
    ['M05-A23','Both','leadTypeBadgeBg: TEAAS → #E3F2FD','utils loaded','1. leadTypeBadgeBg("TEAAS")','returns "#E3F2FD"','PASS','Automated','jest'],
    ['M05-A24','Both','leadTypeBadgeBg: all types return valid hex','utils loaded','1. leadTypeBadgeBg for INDUSTRIAL/RETAIL/TEAAS','each matches /^#[0-9A-Fa-f]{6}$/','PASS','Automated','jest'],
    ['M05-A25','Both','leadTypeBadgeBg differs from leadTypeBadgeColor for all types','utils loaded','1. bg !== color for each type','bg ≠ color for all three types','PASS','Automated','jest'],

    // ── Automated — leadTypeLabel ────────────────────────────────────────────
    ['M05-A26','Both','leadTypeLabel: INDUSTRIAL → "Industrial"','utils loaded','1. leadTypeLabel("INDUSTRIAL")','returns "Industrial"','PASS','Automated','jest'],
    ['M05-A27','Both','leadTypeLabel: RETAIL → "Retail"','utils loaded','1. leadTypeLabel("RETAIL")','returns "Retail"','PASS','Automated','jest'],
    ['M05-A28','Both','leadTypeLabel: TEAAS → "TEaaS"','utils loaded','1. leadTypeLabel("TEAAS")','returns "TEaaS"','PASS','Automated','jest'],
    ['M05-A29','Both','leadTypeLabel: unknown → unchanged','utils loaded','1. leadTypeLabel("OTHER")','returns "OTHER"','PASS','Automated','jest'],

    // ── Automated — stageLabel ───────────────────────────────────────────────
    ['M05-A30','Both','stageLabel: NEW → "New"','utils loaded','1. stageLabel("NEW")','returns "New"','PASS','Automated','jest'],
    ['M05-A31','Both','stageLabel: CONTACTED → "Contacted"','utils loaded','1. stageLabel("CONTACTED")','returns "Contacted"','PASS','Automated','jest'],
    ['M05-A32','Both','stageLabel: WON → "Won"','utils loaded','1. stageLabel("WON")','returns "Won"','PASS','Automated','jest'],
    ['M05-A33','Both','stageLabel: LOST → "Lost"','utils loaded','1. stageLabel("LOST")','returns "Lost"','PASS','Automated','jest'],
    ['M05-A34','Both','stageLabel: unknown → unchanged','utils loaded','1. stageLabel("CUSTOM")','returns "CUSTOM"','PASS','Automated','jest'],

    // ── Automated — statusFilterLabel ────────────────────────────────────────
    ['M05-A35','Both','statusFilterLabel: all → "All"','utils loaded','1. statusFilterLabel("all")','returns "All"','PASS','Automated','jest'],
    ['M05-A36','Both','statusFilterLabel: overdue → "Overdue"','utils loaded','1. statusFilterLabel("overdue")','returns "Overdue"','PASS','Automated','jest'],
    ['M05-A37','Both','statusFilterLabel: today → "Today"','utils loaded','1. statusFilterLabel("today")','returns "Today"','PASS','Automated','jest'],
    ['M05-A38','Both','statusFilterLabel: pending → "Pending"','utils loaded','1. statusFilterLabel("pending")','returns "Pending"','PASS','Automated','jest'],
    ['M05-A39','Both','statusFilterLabel: completed → "Completed"','utils loaded','1. statusFilterLabel("completed")','returns "Completed"','PASS','Automated','jest'],

    // ── Automated — leadTypeFilterLabel ─────────────────────────────────────
    ['M05-A40','Both','leadTypeFilterLabel: all → "All Types"','utils loaded','1. leadTypeFilterLabel("all")','returns "All Types"','PASS','Automated','jest'],
    ['M05-A41','Both','leadTypeFilterLabel: INDUSTRIAL → "Industrial"','utils loaded','1. leadTypeFilterLabel("INDUSTRIAL")','returns "Industrial"','PASS','Automated','jest'],
    ['M05-A42','Both','leadTypeFilterLabel: RETAIL → "Retail"','utils loaded','1. leadTypeFilterLabel("RETAIL")','returns "Retail"','PASS','Automated','jest'],
    ['M05-A43','Both','leadTypeFilterLabel: TEAAS → "TEaaS"','utils loaded','1. leadTypeFilterLabel("TEAAS")','returns "TEaaS"','PASS','Automated','jest'],

    // ── Automated — statusFilterToParam ─────────────────────────────────────
    ['M05-A44','Both','statusFilterToParam: "all" → undefined','utils loaded','1. statusFilterToParam("all")','returns undefined (no query param)','PASS','Automated','jest'],
    ['M05-A45','Both','statusFilterToParam: "overdue" → "overdue"','utils loaded','1. statusFilterToParam("overdue")','returns "overdue"','PASS','Automated','jest'],
    ['M05-A46','Both','statusFilterToParam: "today" → "today"','utils loaded','1. statusFilterToParam("today")','returns "today"','PASS','Automated','jest'],
    ['M05-A47','Both','statusFilterToParam: "pending" → "pending"','utils loaded','1. statusFilterToParam("pending")','returns "pending"','PASS','Automated','jest'],
    ['M05-A48','Both','statusFilterToParam: "completed" → "completed"','utils loaded','1. statusFilterToParam("completed")','returns "completed"','PASS','Automated','jest'],

    // ── Automated — leadTypeFilterToParam ───────────────────────────────────
    ['M05-A49','Both','leadTypeFilterToParam: "all" → undefined','utils loaded','1. leadTypeFilterToParam("all")','returns undefined (no query param)','PASS','Automated','jest'],
    ['M05-A50','Both','leadTypeFilterToParam: "INDUSTRIAL" → "INDUSTRIAL"','utils loaded','1. leadTypeFilterToParam("INDUSTRIAL")','returns "INDUSTRIAL"','PASS','Automated','jest'],
    ['M05-A51','Both','leadTypeFilterToParam: "RETAIL" → "RETAIL"','utils loaded','1. leadTypeFilterToParam("RETAIL")','returns "RETAIL"','PASS','Automated','jest'],
    ['M05-A52','Both','leadTypeFilterToParam: "TEAAS" → "TEAAS"','utils loaded','1. leadTypeFilterToParam("TEAAS")','returns "TEAAS"','PASS','Automated','jest'],

    // ── Automated — API contract ─────────────────────────────────────────────
    ['M05-A53','Both','All status filter params match backend enum values','utils loaded','1. statusFilterToParam for all 5 filters','each is undefined or one of overdue/today/pending/completed','PASS','Automated','jest'],
    ['M05-A54','Both','All lead type filter params match backend enum values','utils loaded','1. leadTypeFilterToParam for all 4 filters','each is undefined or INDUSTRIAL/RETAIL/TEAAS','PASS','Automated','jest'],
    ['M05-A55','Both','"all" filters produce no query params (clean URL)','utils loaded','1. statusFilterToParam("all") and leadTypeFilterToParam("all")','both undefined','PASS','Automated','jest'],

    // ── Automated — Edge cases ───────────────────────────────────────────────
    ['M05-A56','Both','Completed follow-up is never overdue (even if very old)','utils loaded','1. isFollowUpOverdue("2000-01-01", now)','returns false','PASS','Automated','jest'],
    ['M05-A57','Both','followUpDueLabel: completed never shows "Overdue"','utils loaded','1. followUpDueLabel(yesterday, now)','result ≠ "Overdue"','PASS','Automated','jest'],
    ['M05-A58','Both','leadTypeBadgeColor returns valid hex for empty/unknown input','utils loaded','1. leadTypeBadgeColor(""), leadTypeBadgeColor("UNKNOWN")','each matches /^#[0-9A-Fa-f]{6}$/','PASS','Automated','jest'],
    ['M05-A59','Both','stageLabel: all 9 known stages produce human-readable labels','utils loaded','1. stageLabel for each of 9 known stages','each result ≠ original uppercase key','PASS','Automated','jest'],

    // ── Automated — IST boundary (added in final verification) ──────────────
    ['M05-A60','Both','istStartOfToday: 2026-12-12T10:00Z → IST midnight = 2026-12-11T18:30Z','utils loaded','1. istStartOfToday(new Date("2026-12-12T10:00:00Z"))','returns Date with ISO = "2026-12-11T18:30:00.000Z"','PASS','Automated','jest'],
    ['M05-A61','Both','istStartOfToday: at exactly IST midnight advances to next IST day','utils loaded','1. istStartOfToday(new Date("2026-12-12T18:30:00Z"))','returns "2026-12-12T18:30:00.000Z"','PASS','Automated','jest'],
    ['M05-A62','Both','istStartOfToday: 1 ms before IST midnight stays on previous day','utils loaded','1. istStartOfToday(new Date("2026-12-12T18:29:59.999Z"))','returns "2026-12-11T18:30:00.000Z"','PASS','Automated','jest'],
    ['M05-A63','Both','istEndOfToday is exactly 24h after istStartOfToday','utils loaded','1. istEndOfToday(now) - istStartOfToday(now)','equals 86_400_000 ms','PASS','Automated','jest'],
    ['M05-A64','Both','istStartOfToday matches backend formula for a known date','utils loaded','1. Compare to UTC(y,m,d) - IST_OFFSET for 2026-12-12T10:00Z','values equal','PASS','Automated','jest'],
    ['M05-A65','Both','isFollowUpOverdue: dueAt at IST midnight is NOT overdue','utils loaded','1. isFollowUpOverdue using IST midnight boundary check','new Date(dueAt) < startOfToday → false at exact boundary','PASS','Automated','jest'],
    ['M05-A66','Both','isFollowUpOverdue: 1 ms before IST midnight IS overdue','utils loaded','1. 1 ms before IST midnight boundary check','new Date(dueAt) < startOfToday → true','PASS','Automated','jest'],
    ['M05-A67','Both','isFollowUpOverdue: completedAt=null required for overdue result','utils loaded','1. isFollowUpOverdue(past, null) vs isFollowUpOverdue(past, now)','null → true; set → false','PASS','Automated','jest'],
    ['M05-A68','Both','isFollowUpDueToday: dueAt within IST window returns true','utils loaded','1. isFollowUpDueToday(istStart + 6h, null)','returns true','PASS','Automated','jest'],
    ['M05-A69','Both','isFollowUpDueToday: dueAt before IST window returns false','utils loaded','1. isFollowUpDueToday(istStart - 1ms, null)','returns false','PASS','Automated','jest'],
    ['M05-A70','Both','isFollowUpDueToday: dueAt at istEndOfToday returns false','utils loaded','1. isFollowUpDueToday(istEnd, null)','returns false (exclusive upper bound)','PASS','Automated','jest'],
    ['M05-A71','Both','isFollowUpDueToday: completedAt set always false','utils loaded','1. isFollowUpDueToday(withinToday, now)','returns false','PASS','Automated','jest'],
    ['M05-A72','Both','followUpDueLabel: dueAt at IST midnight is "Due today"','utils loaded','1. followUpDueLabel(istStart.toISO(), null)','returns "Due today" (not "Overdue")','PASS','Automated','jest'],
    ['M05-A73','Both','followUpDueLabel: 1 ms before IST midnight is "Overdue"','utils loaded','1. followUpDueLabel(istStart-1ms.toISO(), null)','returns "Overdue"','PASS','Automated','jest'],
    ['M05-A74','Both','followUpDueLabel: at istEndOfToday is a date string (not "Due today")','utils loaded','1. followUpDueLabel(istEnd.toISO(), null)','returns formatted date string','PASS','Automated','jest'],

    // ── Manual — Android ─────────────────────────────────────────────────────
    ['M05-M01','Android','Follow-ups screen loads from Today → Follow-up row tap','Signed in; follow-ups exist in backend; Today screen visible','1. Open app to Today screen\n2. Tap any follow-up row','App navigates to Follow-ups screen; list loads with cards','Not Run','Manual',''],
    ['M05-M02','Android','Follow-ups list shows company name, lead type badge and due label','Signed in; follow-ups exist','1. Open Follow-ups screen','Each card: company name bold, coloured type badge, due label','Not Run','Manual',''],
    ['M05-M03','Android','Overdue follow-up shows "Overdue" in red','Signed in; at least one follow-up with past dueAt','1. Open Follow-ups screen\n2. Locate overdue item','Due label reads "Overdue" in red; card not faded','Not Run','Manual',''],
    ['M05-M04','Android','Completed follow-up shows "Done" badge and faded card','Signed in; at least one completed follow-up','1. Open Follow-ups screen (All filter)','Completed item has green "Done" badge; card at 65% opacity','Not Run','Manual',''],
    ['M05-M05','Android','Status filter "Overdue" shows only overdue pending follow-ups','Signed in; mixed follow-ups','1. Tap "Overdue" filter chip','Only overdue follow-ups shown; completed ones absent','Not Run','Manual',''],
    ['M05-M06','Android','Status filter "Today" shows only follow-ups due today','Signed in','1. Tap "Today" filter chip','Only follow-ups due today; none from past or future days','Not Run','Manual',''],
    ['M05-M07','Android','Status filter "Pending" shows all incomplete follow-ups','Signed in','1. Tap "Pending" filter chip','All pending (overdue + today + future); none completed','Not Run','Manual',''],
    ['M05-M08','Android','Status filter "Completed" shows only completed follow-ups','Signed in','1. Tap "Completed" filter chip','Only follow-ups with completedAt set; none pending','Not Run','Manual',''],
    ['M05-M09','Android','Lead type filter "Industrial" shows only Industrial follow-ups','Signed in; mixed lead types','1. Tap "Industrial" chip','All cards show green Industrial badge; no Retail/TEaaS','Not Run','Manual',''],
    ['M05-M10','Android','Lead type filter "Retail" shows only Retail follow-ups','Signed in; Retail leads exist','1. Tap "Retail" chip','All cards show orange Retail badge','Not Run','Manual',''],
    ['M05-M11','Android','Lead type filter "TEaaS" shows only TEaaS follow-ups','Signed in; TEaaS leads exist','1. Tap "TEaaS" chip','All cards show blue TEaaS badge','Not Run','Manual',''],
    ['M05-M12','Android','Combined status + lead type filter works','Signed in; mixed data','1. Tap "Overdue"\n2. Tap "Industrial"','Shows only overdue Industrial follow-ups','Not Run','Manual',''],
    ['M05-M13','Android','Active filter chip visually highlighted','Signed in','1. Tap "Today" chip\n2. Observe chip appearance','Active chip shows white text on green background','Not Run','Manual',''],
    ['M05-M14','Android','"Mark Done" button visible on pending follow-up','Signed in; pending follow-up visible','1. Scroll to pending follow-up card','Card footer shows green "Mark Done" button','Not Run','Manual',''],
    ['M05-M15','Android','"Mark Done" shows confirmation alert','Signed in; pending follow-up','1. Tap "Mark Done" on a card','Alert: "Mark as Done" with Cancel and Mark Done buttons','Not Run','Manual',''],
    ['M05-M16','Android','"Mark Done" cancellation leaves follow-up unchanged','Confirmation alert shown','1. Tap Cancel in the alert','Follow-up remains pending; no API call made','Not Run','Manual',''],
    ['M05-M17','Android','Mark Done success — card updates to Done badge','Signed in; pending follow-up; backend running','1. Tap "Mark Done"\n2. Confirm in alert','Card immediately shows Done badge (green); button disappears','Not Run','Manual',''],
    ['M05-M18','Android','Completed follow-up has no "Mark Done" button','Signed in; completed follow-up visible','1. Open Follow-ups → All filter','Completed cards show Done badge only; no Mark Done button','Not Run','Manual',''],
    ['M05-M19','Android','Result count label shows correct total','Signed in','1. Open Follow-ups screen','Label below filters shows "N follow-up(s)" matching total','Not Run','Manual',''],
    ['M05-M20','Android','Pull-to-refresh updates the list','Follow-ups loaded','1. Pull down on the list','Spinner shows; list reloads with fresh data from API','Not Run','Manual',''],
    ['M05-M21','Android','Focus refresh — list auto-refreshes on return','On another tab; complete a follow-up via web','1. Navigate away from Follow-ups\n2. Navigate back','List refreshes automatically on screen focus','Not Run','Manual',''],
    ['M05-M22','Android','Pagination — load more on scroll','More than 20 follow-ups in backend','1. Scroll to bottom of list','Next page loads; cards append to list','Not Run','Manual',''],
    ['M05-M23','Android','End-of-list indicator shown when all loaded','All follow-ups loaded','1. Scroll to bottom after last item','Shows "All follow-ups loaded" text','Not Run','Manual',''],
    ['M05-M24','Android','Empty state for no follow-ups','Signed in; no follow-ups match current filter','1. Apply filter with no matching follow-ups','Shows phone-missed icon + "No follow-ups found" message','Not Run','Manual',''],
    ['M05-M25','Android','Empty state hint changes by filter','No follow-ups for specific filter','1. Tap "Overdue" filter with no overdue items','Subtitle: "Try changing filters."','Not Run','Manual',''],
    ['M05-M26','Android','Error state shown on network failure','Device offline / server down','1. Turn airplane mode on\n2. Open Follow-ups screen','Shows wifi-off icon + error message + Retry button','Not Run','Manual',''],
    ['M05-M27','Android','Retry reloads after error','Error state shown; device back online','1. Tap Retry','New request made; list loads if online','Not Run','Manual',''],
    ['M05-M28','Android','Owner name shown in card footer','Signed in; follow-up with assigned owner','1. Open Follow-ups screen','Card footer: user icon + owner display name','Not Run','Manual',''],
    ['M05-M29','Android','Linked task shown in card footer when present','Follow-up linked to a task','1. Open Follow-ups screen','Card footer: check-square icon + task title (truncated)','Not Run','Manual',''],
    ['M05-M30','Android','Role: MEMBER sees only own follow-ups','Signed in as MEMBER; other users have follow-ups','1. Sign in as MEMBER\n2. Open Follow-ups','Only follow-ups for own leads shown (backend enforces)','Not Run','Manual',''],
    ['M05-M31','Android','Role: MANAGER sees own + team follow-ups','Signed in as MANAGER','1. Sign in as MANAGER\n2. Open Follow-ups','Follow-ups from own leads + direct report leads shown','Not Run','Manual',''],
    ['M05-M32','Android','Role: ADMIN sees all follow-ups','Signed in as ADMIN','1. Sign in as ADMIN\n2. Open Follow-ups','All follow-ups across all users visible','Not Run','Manual',''],
    ['M05-M33','Android','Mark Done API failure shows error alert','Signed in; backend returns 5xx','1. Tap Mark Done\n2. Confirm\n3. Backend fails','Alert: "Error" + error message; card stays pending','Not Run','Manual',''],
    // Manual — iOS
    ['M05-M34','iOS','Follow-ups screen loads correctly on iOS','Signed in on iOS device; follow-ups exist','1. Sign in\n2. Navigate to Today\n3. Tap follow-up row','Follow-ups screen loads; list renders without layout issues','Not Run','Manual',''],
    ['M05-M35','iOS','Filter chip scrolling works on iOS','Follow-ups screen loaded','1. Swipe horizontally on filter chips','Chips scroll smoothly; correct chip highlights on tap','Not Run','Manual',''],
    ['M05-M36','iOS','Pull-to-refresh uses iOS spinner','Follow-ups loaded on iOS','1. Pull down on list','iOS native rubber-band + spinner; list refreshes','Not Run','Manual',''],
    ['M05-M37','iOS','Safe area padding at bottom on iOS','iOS device with home indicator','1. Scroll to end of list','Last card not hidden behind home indicator','Not Run','Manual',''],
    ['M05-M38','iOS','Mark Done confirmation alert on iOS','Pending follow-up on iOS','1. Tap Mark Done on iOS','iOS-style alert with Cancel and Mark Done buttons','Not Run','Manual',''],
    ['M05-M39','iOS','Completed card fades at 65% opacity on iOS','Completed follow-up visible','1. Open All filter on iOS','Completed cards clearly faded vs pending cards','Not Run','Manual',''],
    ['M05-M40','iOS','Today → Follow-ups navigation on iOS','Today screen loaded on iOS','1. Tap a follow-up row on Today','Navigates to Follow-ups screen; header shows "Follow-ups"','Not Run','Manual',''],
  ];

  for (const [id, platform, scenario, pre, steps, expected, actual, status, remarks] of rows) {
    const row = ws.addRow({ id, platform, scenario, pre, steps, expected, actual, status, remarks });
    row.eachCell(cell => { cell.alignment = { wrapText: true, vertical: 'top' }; });

    const statusCell = row.getCell('status');
    if (status === 'PASS') {
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD4EDDA' } };
      statusCell.font = { color: { argb: 'FF155724' }, bold: true };
    } else if (status === 'FAIL') {
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8D7DA' } };
      statusCell.font = { color: { argb: 'FF721C24' }, bold: true };
    } else {
      // Not Run
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F9FA' } };
      statusCell.font = { color: { argb: 'FF6C757D' }, bold: true };
    }
  }

  ws.views = [{ state: 'frozen', ySplit: 1 }];

  // Output inside the mobile directory as required by M05 spec
  const outDir = path.join(__dirname, '..', 'docs', 'testing');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'M05_Followups_Testing.xlsx');
  await wb.xlsx.writeFile(outPath);
  console.log('Written:', outPath);
}

generate().catch(err => { console.error(err); process.exit(1); });
