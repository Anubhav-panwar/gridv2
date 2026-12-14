'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');
const fs = require('fs');

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Grid V2 Mobile M06';
  wb.created = new Date();

  const ws = wb.addWorksheet('M06 Check-ins');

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
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B5E3F' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { wrapText: true, vertical: 'middle' };
  });
  ws.getRow(1).height = 32;

  const rows = [
    // ── Automated — istTodayString ──────────────────────────────────────────
    ['M06-B01','Both','istTodayString: 2026-12-12T10:00Z → "2026-12-12"','utils loaded','1. istTodayString(new Date("2026-12-12T10:00:00Z"))','returns "2026-12-12"','PASS','Automated','jest'],
    ['M06-B02','Both','istTodayString: 2026-12-12T19:00Z rolls to 2026-12-13','utils loaded','1. istTodayString(new Date("2026-12-12T19:00:00Z"))','returns "2026-12-13"','PASS','Automated','jest'],
    ['M06-B03','Both','istTodayString: exactly IST midnight (UTC 18:30)','utils loaded','1. istTodayString(new Date("2026-12-11T18:30:00Z"))','returns "2026-12-12"','PASS','Automated','jest'],
    ['M06-B04','Both','istTodayString: 1 sec before IST midnight stays on previous IST day','utils loaded','1. istTodayString(new Date("2026-12-11T18:29:59Z"))','returns "2026-12-11"','PASS','Automated','jest'],
    ['M06-B05','Both','istTodayString: returns YYYY-MM-DD pattern','utils loaded','1. istTodayString()','matches /^\\d{4}-\\d{2}-\\d{2}$/','PASS','Automated','jest'],

    // ── Automated — istWorkDateUTC ──────────────────────────────────────────
    ['M06-B06','Both','istWorkDateUTC: 2026-12-12T10:00Z → "2026-12-12T00:00:00.000Z"','utils loaded','1. istWorkDateUTC(new Date("2026-12-12T10:00:00Z"))','returns "2026-12-12T00:00:00.000Z"','PASS','Automated','jest'],
    ['M06-B07','Both','istWorkDateUTC: rolls over at IST midnight','utils loaded','1. istWorkDateUTC(new Date("2026-12-12T19:00:00Z"))','returns "2026-12-13T00:00:00.000Z"','PASS','Automated','jest'],
    ['M06-B08','Both','istWorkDateUTC: ends in T00:00:00.000Z','utils loaded','1. istWorkDateUTC()','matches /T00:00:00\\.000Z$/','PASS','Automated','jest'],

    // ── Automated — formatTime ──────────────────────────────────────────────
    ['M06-B09','Both','formatTime: returns AM/PM string','utils loaded','1. formatTime("2026-12-12T04:30:00.000Z")','contains "AM" or "PM"','PASS','Automated','jest'],
    ['M06-B10','Both','formatTime: returns uppercase string','utils loaded','1. formatTime("2026-12-12T04:30:00.000Z")','result === result.toUpperCase()','PASS','Automated','jest'],

    // ── Automated — formatDate ──────────────────────────────────────────────
    ['M06-B11','Both','formatDate: contains year and month abbreviation','utils loaded','1. formatDate("2026-12-12T00:00:00.000Z")','contains "2026" and "Dec"','PASS','Automated','jest'],

    // ── Automated — durationMinutes ─────────────────────────────────────────
    ['M06-B12','Both','durationMinutes: same timestamps → 0','utils loaded','1. durationMinutes(t, t)','returns 0','PASS','Automated','jest'],
    ['M06-B13','Both','durationMinutes: 1-hour gap → 60','utils loaded','1. durationMinutes(10:00, 11:00)','returns 60','PASS','Automated','jest'],
    ['M06-B14','Both','durationMinutes: 45 seconds rounds to 1 min','utils loaded','1. durationMinutes(t, t+45s)','returns 1','PASS','Automated','jest'],
    ['M06-B15','Both','durationMinutes: 25 seconds rounds to 0','utils loaded','1. durationMinutes(t, t+25s)','returns 0','PASS','Automated','jest'],

    // ── Automated — formatDuration ──────────────────────────────────────────
    ['M06-B16','Both','formatDuration: 0 → "< 1 min"','utils loaded','1. formatDuration(0)','returns "< 1 min"','PASS','Automated','jest'],
    ['M06-B17','Both','formatDuration: 45 → "45 min"','utils loaded','1. formatDuration(45)','returns "45 min"','PASS','Automated','jest'],
    ['M06-B18','Both','formatDuration: 60 → "1 h"','utils loaded','1. formatDuration(60)','returns "1 h"','PASS','Automated','jest'],
    ['M06-B19','Both','formatDuration: 85 → "1 h 25 min"','utils loaded','1. formatDuration(85)','returns "1 h 25 min"','PASS','Automated','jest'],
    ['M06-B20','Both','formatDuration: 120 → "2 h"','utils loaded','1. formatDuration(120)','returns "2 h"','PASS','Automated','jest'],

    // ── Automated — outcomeLabel ────────────────────────────────────────────
    ['M06-B21','Both','outcomeLabel: TECHNICAL_AGREEMENT → "Technical Agreement"','utils loaded','1. outcomeLabel("TECHNICAL_AGREEMENT")','returns "Technical Agreement"','PASS','Automated','jest'],
    ['M06-B22','Both','outcomeLabel: READY_FOR_PROPOSAL → "Ready for Proposal"','utils loaded','1. outcomeLabel("READY_FOR_PROPOSAL")','returns "Ready for Proposal"','PASS','Automated','jest'],
    ['M06-B23','Both','outcomeLabel: NEUTRAL → "Neutral"','utils loaded','1. outcomeLabel("NEUTRAL")','returns "Neutral"','PASS','Automated','jest'],
    ['M06-B24','Both','outcomeLabel: CUSTOMER_UNAVAILABLE → "Customer Unavailable"','utils loaded','1. outcomeLabel("CUSTOMER_UNAVAILABLE")','returns "Customer Unavailable"','PASS','Automated','jest'],
    ['M06-B25','Both','outcomeLabel: NEGATIVE → "Negative"','utils loaded','1. outcomeLabel("NEGATIVE")','returns "Negative"','PASS','Automated','jest'],
    ['M06-B26','Both','outcomeLabel: OTHER → "Other"','utils loaded','1. outcomeLabel("OTHER")','returns "Other"','PASS','Automated','jest'],

    // ── Automated — outcomeShort ────────────────────────────────────────────
    ['M06-B27','Both','outcomeShort: TECHNICAL_AGREEMENT → "Tech. Agreement"','utils loaded','1. outcomeShort("TECHNICAL_AGREEMENT")','returns "Tech. Agreement"','PASS','Automated','jest'],
    ['M06-B28','Both','outcomeShort: CUSTOMER_UNAVAILABLE → "Unavailable"','utils loaded','1. outcomeShort("CUSTOMER_UNAVAILABLE")','returns "Unavailable"','PASS','Automated','jest'],
    ['M06-B29','Both','outcomeShort: NEUTRAL → "Neutral" (unchanged)','utils loaded','1. outcomeShort("NEUTRAL")','returns "Neutral"','PASS','Automated','jest'],

    // ── Automated — plannedStatusLabel ─────────────────────────────────────
    ['M06-B30','Both','plannedStatusLabel: PLANNED → "Planned"','utils loaded','1. plannedStatusLabel("PLANNED")','returns "Planned"','PASS','Automated','jest'],
    ['M06-B31','Both','plannedStatusLabel: IN_PROGRESS → "In Progress"','utils loaded','1. plannedStatusLabel("IN_PROGRESS")','returns "In Progress"','PASS','Automated','jest'],
    ['M06-B32','Both','plannedStatusLabel: COMPLETED → "Completed"','utils loaded','1. plannedStatusLabel("COMPLETED")','returns "Completed"','PASS','Automated','jest'],
    ['M06-B33','Both','plannedStatusLabel: CANCELLED → "Cancelled"','utils loaded','1. plannedStatusLabel("CANCELLED")','returns "Cancelled"','PASS','Automated','jest'],

    // ── Automated — attendanceStatusLabel ──────────────────────────────────
    ['M06-B34','Both','attendanceStatusLabel: PRESENT → "Present"','utils loaded','1. attendanceStatusLabel("PRESENT")','returns "Present"','PASS','Automated','jest'],
    ['M06-B35','Both','attendanceStatusLabel: LATE → "Late"','utils loaded','1. attendanceStatusLabel("LATE")','returns "Late"','PASS','Automated','jest'],
    ['M06-B36','Both','attendanceStatusLabel: ABSENT → "Absent"','utils loaded','1. attendanceStatusLabel("ABSENT")','returns "Absent"','PASS','Automated','jest'],
    ['M06-B37','Both','attendanceStatusLabel: HALF_DAY → "Half Day"','utils loaded','1. attendanceStatusLabel("HALF_DAY")','returns "Half Day"','PASS','Automated','jest'],
    ['M06-B38','Both','attendanceStatusLabel: unknown passes through','utils loaded','1. attendanceStatusLabel("CUSTOM")','returns "CUSTOM"','PASS','Automated','jest'],

    // ── Automated — isCheckedIn / isCheckedOut ──────────────────────────────
    ['M06-B39','Both','isCheckedIn: null record → false','utils loaded','1. isCheckedIn(null)','returns false','PASS','Automated','jest'],
    ['M06-B40','Both','isCheckedIn: record with null checkInAt → false','utils loaded','1. isCheckedIn({checkInAt: null})','returns false','PASS','Automated','jest'],
    ['M06-B41','Both','isCheckedIn: record with checkInAt set → true','utils loaded','1. isCheckedIn({checkInAt: "2026-12-12T04:00Z"})','returns true','PASS','Automated','jest'],
    ['M06-B42','Both','isCheckedOut: null record → false','utils loaded','1. isCheckedOut(null)','returns false','PASS','Automated','jest'],
    ['M06-B43','Both','isCheckedOut: record with null checkOutAt → false','utils loaded','1. isCheckedOut({checkOutAt: null})','returns false','PASS','Automated','jest'],
    ['M06-B44','Both','isCheckedOut: record with checkOutAt set → true','utils loaded','1. isCheckedOut({checkOutAt: "2026-12-12T10:00Z"})','returns true','PASS','Automated','jest'],

    // ── Automated — validateNextStep ────────────────────────────────────────
    ['M06-B45','Both','validateNextStep: empty string → error','utils loaded','1. validateNextStep("")','returns non-null error','PASS','Automated','jest'],
    ['M06-B46','Both','validateNextStep: whitespace-only → error','utils loaded','1. validateNextStep("   ")','returns non-null error','PASS','Automated','jest'],
    ['M06-B47','Both','validateNextStep: 2-char string → error (< 3)','utils loaded','1. validateNextStep("ab")','returns non-null error','PASS','Automated','jest'],
    ['M06-B48','Both','validateNextStep: 3-char string → valid','utils loaded','1. validateNextStep("abc")','returns null','PASS','Automated','jest'],
    ['M06-B49','Both','validateNextStep: 501-char string → error','utils loaded','1. validateNextStep("a".repeat(501))','returns non-null error','PASS','Automated','jest'],
    ['M06-B50','Both','validateNextStep: 500-char string → valid','utils loaded','1. validateNextStep("a".repeat(500))','returns null','PASS','Automated','jest'],
    ['M06-B51','Both','validateNextStep: trims before length check','utils loaded','1. validateNextStep("   abc   ")','returns null','PASS','Automated','jest'],

    // ── Automated — validateFollowUpDate ────────────────────────────────────
    ['M06-B52','Both','validateFollowUpDate: empty → null (optional)','utils loaded','1. validateFollowUpDate("")','returns null','PASS','Automated','jest'],
    ['M06-B53','Both','validateFollowUpDate: whitespace → null (optional)','utils loaded','1. validateFollowUpDate("   ")','returns null','PASS','Automated','jest'],
    ['M06-B54','Both','validateFollowUpDate: DD/MM/YYYY → error','utils loaded','1. validateFollowUpDate("12/12/2026")','returns non-null error','PASS','Automated','jest'],
    ['M06-B55','Both','validateFollowUpDate: invalid ISO date (month 13) → error','utils loaded','1. validateFollowUpDate("2026-13-01")','returns non-null error','PASS','Automated','jest'],
    ['M06-B56','Both','validateFollowUpDate: valid YYYY-MM-DD → null','utils loaded','1. validateFollowUpDate("2026-12-12")','returns null','PASS','Automated','jest'],
    ['M06-B57','Both','validateFollowUpDate: partial date → error','utils loaded','1. validateFollowUpDate("2026-12")','returns non-null error','PASS','Automated','jest'],

    // ── Automated — validateLeadSearch ─────────────────────────────────────
    ['M06-B58','Both','validateLeadSearch: empty → error','utils loaded','1. validateLeadSearch("")','returns non-null error','PASS','Automated','jest'],
    ['M06-B59','Both','validateLeadSearch: single char → error','utils loaded','1. validateLeadSearch("a")','returns non-null error','PASS','Automated','jest'],
    ['M06-B60','Both','validateLeadSearch: 2-char string → null','utils loaded','1. validateLeadSearch("ab")','returns null','PASS','Automated','jest'],
    ['M06-B61','Both','validateLeadSearch: normal query → null','utils loaded','1. validateLeadSearch("Acme Corp")','returns null','PASS','Automated','jest'],

    // ── Automated — leadTypeLabel ───────────────────────────────────────────
    ['M06-B62','Both','leadTypeLabel: INDUSTRIAL → "Industrial"','utils loaded','1. leadTypeLabel("INDUSTRIAL")','returns "Industrial"','PASS','Automated','jest'],
    ['M06-B63','Both','leadTypeLabel: RETAIL → "Retail"','utils loaded','1. leadTypeLabel("RETAIL")','returns "Retail"','PASS','Automated','jest'],
    ['M06-B64','Both','leadTypeLabel: TEAAS → "TEaaS"','utils loaded','1. leadTypeLabel("TEAAS")','returns "TEaaS"','PASS','Automated','jest'],
    ['M06-B65','Both','leadTypeLabel: unknown → unchanged','utils loaded','1. leadTypeLabel("OTHER")','returns "OTHER"','PASS','Automated','jest'],

    // ── Automated — VISIT_OUTCOMES constant ────────────────────────────────
    ['M06-B66','Both','VISIT_OUTCOMES has exactly 6 entries','types loaded','1. VISIT_OUTCOMES.length','equals 6','PASS','Automated','jest'],
    ['M06-B67','Both','VISIT_OUTCOMES contains TECHNICAL_AGREEMENT','types loaded','1. check contains','true','PASS','Automated','jest'],
    ['M06-B68','Both','VISIT_OUTCOMES contains READY_FOR_PROPOSAL','types loaded','1. check contains','true','PASS','Automated','jest'],
    ['M06-B69','Both','VISIT_OUTCOMES contains NEUTRAL','types loaded','1. check contains','true','PASS','Automated','jest'],
    ['M06-B70','Both','VISIT_OUTCOMES contains CUSTOMER_UNAVAILABLE','types loaded','1. check contains','true','PASS','Automated','jest'],
    ['M06-B71','Both','VISIT_OUTCOMES contains NEGATIVE','types loaded','1. check contains','true','PASS','Automated','jest'],
    ['M06-B72','Both','VISIT_OUTCOMES contains OTHER','types loaded','1. check contains','true','PASS','Automated','jest'],

    // ── Automated — attendance history query params ─────────────────────────
    ['M06-B73','Both','istWorkDateUTC: same value used for from= and to= (attendance history)','utils loaded','1. Build URL with from=X and to=X where X=istWorkDateUTC()','URL contains both same date params','PASS','Automated','jest'],
    ['M06-B74','Both','istWorkDateUTC: late-night UTC rolls to next IST day for history query','utils loaded','1. istWorkDateUTC(new Date("2026-12-12T19:30:00Z"))','returns "2026-12-13T00:00:00.000Z"','PASS','Automated','jest'],

    // ── Automated — validateFollowUpDate overflow (D5 fix) ──────────────────
    ['M06-B75','Both','validateFollowUpDate: overflow date 2026-02-30 → error (calendar round-trip)','utils loaded','1. validateFollowUpDate("2026-02-30")','returns non-null error','PASS','Automated','jest'],
    ['M06-B76','Both','validateFollowUpDate: month 13 → error','utils loaded','1. validateFollowUpDate("2026-13-01")','returns non-null error','PASS','Automated','jest'],
    ['M06-B77','Both','validateFollowUpDate: Feb 29 on leap year 2028 → null','utils loaded','1. validateFollowUpDate("2028-02-29")','returns null','PASS','Automated','jest'],
    ['M06-B78','Both','validateFollowUpDate: Feb 29 on non-leap year 2026 → error','utils loaded','1. validateFollowUpDate("2026-02-29")','returns non-null error','PASS','Automated','jest'],

    // ── Manual — Android ────────────────────────────────────────────────────
    ['M06-M01','Android','Check-ins screen accessible from Today field activity strip (MEMBER)','Signed in as MEMBER; Today screen loaded','1. Tap field activity strip on Today screen','Navigates to Check-ins screen; header shows "Check-ins"','Not Run','Manual',''],
    ['M06-M02','Android','Check-ins screen accessible from Site Visits summary card (MEMBER)','Signed in as MEMBER; Today screen loaded','1. Tap "Site Visits" summary card on Today','Navigates to Check-ins screen','Not Run','Manual',''],
    ['M06-M03','Android','Working Day section visible for MEMBER only','Signed in as MEMBER','1. Open Check-ins screen','Working Day section with status and button is visible','Not Run','Manual',''],
    ['M06-M04','Android','Working Day section NOT visible for non-MEMBER roles','Signed in as ADMIN or MANAGER','1. Open Check-ins screen','No Working Day section visible','Not Run','Manual',''],
    ['M06-M05','Android','Start Working Day button visible when day not started','MEMBER; no active session today','1. Open Check-ins → Working Day section','Shows "Start Working Day" green button','Not Run','Manual',''],
    ['M06-M06','Android','Start Working Day creates session and updates UI','MEMBER; no active session','1. Tap "Start Working Day"','Status changes to "Active · started HH:MM"; button changes to "End Working Day"','Not Run','Manual',''],
    ['M06-M07','Android','End Working Day shows confirmation alert','MEMBER; active session','1. Tap "End Working Day"','Alert: "End Working Day" with Cancel and End Day (destructive)','Not Run','Manual',''],
    ['M06-M08','Android','End Working Day cancellation preserves session','Active session; alert shown','1. Tap Cancel in alert','Session remains active; button unchanged','Not Run','Manual',''],
    ['M06-M09','Android','End Working Day records start–end times','MEMBER; active session','1. Tap "End Working Day" → confirm','Status shows "Ended · HH:MM – HH:MM"','Not Run','Manual',''],
    ['M06-M10','Android','Office Check In button visible when no attendance record','Any role; no attendance record today','1. Open Check-ins → Attendance section','Shows "No attendance record for today" + Check In button','Not Run','Manual',''],
    ['M06-M11','Android','Office Check In captures GPS and creates attendance record','Any role; GPS enabled; in-radius of office','1. Tap Check In\n2. Grant location permission','Attendance record created; status displayed (Present/Late)','Not Run','Manual',''],
    ['M06-M12','Android','Office Check In shows location permission prompt','No prior location permission','1. Tap Check In for first time','OS permission dialog appears asking for location access','Not Run','Manual',''],
    ['M06-M13','Android','Office Check Out button visible after check-in','Attendance record with checkInAt, no checkOutAt','1. Open Check-ins → Attendance section','Shows check-in time + Check Out button','Not Run','Manual',''],
    ['M06-M14','Android','Office Check Out captures GPS and records time','Checked in; GPS enabled','1. Tap Check Out','Check-out time recorded; button disappears','Not Run','Manual',''],
    ['M06-M15','Android','Attendance section shows office name after check-in','Checked in at a named office','1. View Attendance section','Check-in row shows "HH:MM  ·  Office Name"','Not Run','Manual',''],
    ['M06-M16','Android','Planned Visits section visible for MEMBER with planned visits','MEMBER; planned visits scheduled for today','1. Open Check-ins → Planned Visits section','Shows list of today\'s planned visits with company, type, time, status','Not Run','Manual',''],
    ['M06-M17','Android','Planned Visit Check In button requires active working day session','MEMBER; planned visit PLANNED; no active session','1. Open Check-ins → Planned Visits','No "Check In" button shown for planned visit (session required)','Not Run','Manual',''],
    ['M06-M18','Android','Planned Visit Check In opens Site Check-In modal pre-filled','MEMBER; planned visit PLANNED; active session','1. Tap "Check In" on a planned visit','Modal opens with lead pre-filled; no search bar; just GPS + Check In','Not Run','Manual',''],
    ['M06-M19','Android','Planned Visit status updates to IN_PROGRESS after check-in','MEMBER; planned visit PLANNED; active session','1. Check in via planned visit modal','Planned visit status pill shows "In Progress"','Not Run','Manual',''],
    ['M06-M20','Android','New Visit button opens Site Check-In modal with lead search','MEMBER; active session; no open visit','1. Tap "New Visit" in Site Visits header','Modal opens with lead search bar','Not Run','Manual',''],
    ['M06-M21','Android','New Visit button not shown when open visit exists','MEMBER; open (checked-in but not checked-out) visit','1. Open Check-ins → Site Visits section','No "New Visit" button visible (must check out first)','Not Run','Manual',''],
    ['M06-M22','Android','Site Check-In modal lead search returns results from all 3 lead types','MEMBER; leads exist for all 3 types','1. Open modal\n2. Enter company name\n3. Tap search','Results show Industrial, Retail, and TEaaS leads','Not Run','Manual',''],
    ['M06-M23','Android','Site Check-In: selecting lead shows selected lead chip','Lead search results shown','1. Tap a lead from results','Results collapse; selected lead chip shown with company + type','Not Run','Manual',''],
    ['M06-M24','Android','Site Check-In: GPS capture on submit creates site visit','Lead selected in modal','1. Tap "Capture GPS & Check In"','OS asks for location; site visit created; modal closes; visit appears in list','Not Run','Manual',''],
    ['M06-M25','Android','Site Visit list shows "In progress" for open visit','Open site visit (no checkOutAt)','1. View Today\'s Site Visits section','Card shows "In: HH:MM  ·  In progress" and Check Out button','Not Run','Manual',''],
    ['M06-M26','Android','Site Check-Out modal requires outcome selection','Open site visit; tap Check Out','1. Tap "Capture GPS & Check Out" without selecting outcome','Error shown: "Select a visit outcome."','Not Run','Manual',''],
    ['M06-M27','Android','Site Check-Out modal requires Next Step text','Open site visit; outcome selected','1. Leave Next Step empty\n2. Tap Check Out','Error shown: "Next step is required."','Not Run','Manual',''],
    ['M06-M28','Android','Site Check-Out validates Next Step minimum 3 characters','Outcome selected; 2-char next step','1. Enter "ab" in Next Step\n2. Tap Check Out','Error: "Next step must be at least 3 characters."','Not Run','Manual',''],
    ['M06-M29','Android','Site Check-Out optional follow-up date validated as YYYY-MM-DD','Outcome + next step valid; date invalid','1. Enter "12/12/2026" in Follow-up Date\n2. Tap Check Out','Error: "Use YYYY-MM-DD format."','Not Run','Manual',''],
    ['M06-M30','Android','Site Check-Out success records outcome and closes modal','All fields valid; GPS enabled','1. Select outcome\n2. Enter next step\n3. Tap Check Out','GPS captured; visit updated with outcome; visit card shows outcome label','Not Run','Manual',''],
    ['M06-M31','Android','Pull-to-refresh reloads all sections','Check-ins data loaded','1. Pull down on Check-ins screen','All sections refresh; latest data from API','Not Run','Manual',''],
    ['M06-M32','Android','Error state shown for initial load failure','Offline or server down','1. Turn airplane mode on\n2. Open Check-ins screen','Shows wifi-off icon + error message + Retry button','Not Run','Manual',''],
    ['M06-M33','Android','Retry button re-attempts load','Error state shown; device back online','1. Tap Retry','Data loads; screen shows content','Not Run','Manual',''],
    ['M06-M34','Android','GPS denied shows user-friendly alert','User denies location permission','1. Deny location permission on Check In','Alert: "Location Error" + instruction to allow in settings','Not Run','Manual',''],
    // Manual — iOS
    ['M06-M35','iOS','Check-ins screen navigates correctly on iOS','Signed in as MEMBER on iOS','1. Open Today\n2. Tap field activity strip','Navigates to Check-ins screen with correct header','Not Run','Manual',''],
    ['M06-M36','iOS','Working Day section renders correctly on iOS','MEMBER; iOS device','1. Open Check-ins screen','Working Day section visible; buttons properly sized','Not Run','Manual',''],
    ['M06-M37','iOS','Modals use pageSheet presentation on iOS','MEMBER; active session','1. Open Site Check-In modal','Modal slides up as iOS page sheet (can dismiss by swipe)','Not Run','Manual',''],
    ['M06-M38','iOS','KeyboardAvoidingView pushes modal footer on iOS','Modal open; keyboard shown','1. Tap Next Step input in Check-Out modal','Footer button stays above keyboard on iOS','Not Run','Manual',''],
    ['M06-M39','iOS','Location permission dialog matches iOS style','No prior location permission; iOS','1. Tap Check In button','iOS-style location permission alert shown','Not Run','Manual',''],
    ['M06-M40','iOS','Pull-to-refresh uses iOS spinner','Check-ins loaded on iOS','1. Pull down on Check-ins screen','iOS rubber-band + native spinner; content reloads','Not Run','Manual',''],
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
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F9FA' } };
      statusCell.font = { color: { argb: 'FF6C757D' }, bold: true };
    }
  }

  ws.views = [{ state: 'frozen', ySplit: 1 }];

  const outDir = path.join(__dirname, '..', 'docs', 'testing');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'M06_Checkins_Testing.xlsx');
  await wb.xlsx.writeFile(outPath);
  console.log('Written:', outPath);
}

generate().catch(err => { console.error(err); process.exit(1); });
