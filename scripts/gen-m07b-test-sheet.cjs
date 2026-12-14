'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');
const fs = require('fs');

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Grid V2 Mobile M07B';
  wb.created = new Date();

  const ws = wb.addWorksheet('M07B Retail Leads');

  ws.columns = [
    { header: 'Test ID',         key: 'id',       width: 14 },
    { header: 'Platform',        key: 'platform',  width: 14 },
    { header: 'Scenario',        key: 'scenario',  width: 46 },
    { header: 'Preconditions',   key: 'pre',       width: 36 },
    { header: 'Steps',           key: 'steps',     width: 50 },
    { header: 'Expected Result', key: 'expected',  width: 44 },
    { header: 'Actual Result',   key: 'actual',    width: 32 },
    { header: 'Status',          key: 'status',    width: 12 },
    { header: 'Remarks',         key: 'remarks',   width: 30 },
  ];

  ws.getRow(1).eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { wrapText: true, vertical: 'middle' };
  });
  ws.getRow(1).height = 32;

  const rows = [
    // ── Automated R01–R05: RETAIL_STAGE_LABEL ────────────────────────────────
    ['M07B-R01a','Both','RETAIL_STAGE_LABEL.WON → "Supplying"','utils loaded','1. RETAIL_STAGE_LABEL.WON','returns "Supplying"','PASS','Automated','jest'],
    ['M07B-R01b','Both','RETAIL_STAGE_LABEL.NEW → "New"','utils loaded','1. RETAIL_STAGE_LABEL.NEW','returns "New"','PASS','Automated','jest'],
    ['M07B-R01c','Both','RETAIL_STAGE_LABEL.LOST → "Lost"','utils loaded','1. RETAIL_STAGE_LABEL.LOST','returns "Lost"','PASS','Automated','jest'],
    ['M07B-R01d','Both','RETAIL_STAGE_LABEL — all 9 stages have labels','utils loaded','1. all LEAD_STAGES have entries','all truthy','PASS','Automated','jest'],
    ['M07B-R01e','Both','RETAIL_STAGE_LABEL.WON differs from industrial (Won)','utils loaded','1. compare WON label','not "Won"','PASS','Automated','jest'],

    // ── Automated R06–R10: retailStageLabel() ────────────────────────────────
    ['M07B-R06a','Both','retailStageLabel("WON") → "Supplying"','utils loaded','1. retailStageLabel("WON")','returns "Supplying"','PASS','Automated','jest'],
    ['M07B-R06b','Both','retailStageLabel("CONTACTED") → "Contacted"','utils loaded','1. retailStageLabel("CONTACTED")','returns "Contacted"','PASS','Automated','jest'],
    ['M07B-R06c','Both','retailStageLabel: unknown string passthrough','utils loaded','1. retailStageLabel("UNKNOWN_STAGE")','returns "UNKNOWN_STAGE"','PASS','Automated','jest'],
    ['M07B-R06d','Both','retailStageLabel("ON_HOLD") → "On Hold"','utils loaded','1. retailStageLabel("ON_HOLD")','returns "On Hold"','PASS','Automated','jest'],
    ['M07B-R06e','Both','retailStageLabel("PROPOSAL_SENT") → "Proposal Sent"','utils loaded','1. retailStageLabel("PROPOSAL_SENT")','returns "Proposal Sent"','PASS','Automated','jest'],

    // ── Automated R11–R14: RETAIL_STAGE_FILTER_OPTIONS ───────────────────────
    ['M07B-R11a','Both','RETAIL_STAGE_FILTER_OPTIONS[0] is All with empty value','utils loaded','1. check first entry','{ label: "All", value: "" }','PASS','Automated','jest'],
    ['M07B-R11b','Both','WON option has label "Supplying"','utils loaded','1. find WON option','label = "Supplying"','PASS','Automated','jest'],
    ['M07B-R11c','Both','10 filter options (All + 9 stages)','utils loaded','1. length check','10','PASS','Automated','jest'],
    ['M07B-R11d','Both','All 9 lead stages present in filter options','utils loaded','1. check each stage present','all found','PASS','Automated','jest'],

    // ── Automated R15–R20: formatCylinders() ─────────────────────────────────
    ['M07B-R15a','Both','formatCylinders(null) → "—"','utils loaded','1. formatCylinders(null)','returns "—"','PASS','Automated','jest'],
    ['M07B-R15b','Both','formatCylinders(0) → "—"','utils loaded','1. formatCylinders(0)','returns "—"','PASS','Automated','jest'],
    ['M07B-R15c','Both','formatCylinders(125) → "125 cyl/mo"','utils loaded','1. formatCylinders(125)','returns "125 cyl/mo"','PASS','Automated','jest'],
    ['M07B-R15d','Both','formatCylinders(1) → "1 cyl/mo"','utils loaded','1. formatCylinders(1)','returns "1 cyl/mo"','PASS','Automated','jest'],
    ['M07B-R15e','Both','formatCylinders(10000) → "10000 cyl/mo"','utils loaded','1. formatCylinders(10000)','returns "10000 cyl/mo"','PASS','Automated','jest'],
    ['M07B-R15f','Both','formatCylinders(-5) → "—"','utils loaded','1. formatCylinders(-5)','returns "—"','PASS','Automated','jest'],

    // ── Automated R21–R26: formatCylinderQty() ───────────────────────────────
    ['M07B-R21a','Both','formatCylinderQty(null) → "—"','utils loaded','1. formatCylinderQty(null)','returns "—"','PASS','Automated','jest'],
    ['M07B-R21b','Both','formatCylinderQty("") → "—"','utils loaded','1. formatCylinderQty("")','returns "—"','PASS','Automated','jest'],
    ['M07B-R21c','Both','formatCylinderQty("50.0000") → "50"','utils loaded','1. formatCylinderQty("50.0000")','returns "50"','PASS','Automated','jest'],
    ['M07B-R21d','Both','formatCylinderQty("12.5000") → "12.50"','utils loaded','1. formatCylinderQty("12.5000")','returns "12.50"','PASS','Automated','jest'],
    ['M07B-R21e','Both','formatCylinderQty("abc") → "—"','utils loaded','1. formatCylinderQty("abc")','returns "—"','PASS','Automated','jest'],
    ['M07B-R21f','Both','formatCylinderQty("0.0000") → "0"','utils loaded','1. formatCylinderQty("0.0000")','returns "0"','PASS','Automated','jest'],

    // ── Automated R27–R32: formatPrice() ─────────────────────────────────────
    ['M07B-R27a','Both','formatPrice(null) → "—"','utils loaded','1. formatPrice(null)','returns "—"','PASS','Automated','jest'],
    ['M07B-R27b','Both','formatPrice("") → "—"','utils loaded','1. formatPrice("")','returns "—"','PASS','Automated','jest'],
    ['M07B-R27c','Both','formatPrice includes ₹ prefix','utils loaded','1. formatPrice("1000.0000")','contains "₹"','PASS','Automated','jest'],
    ['M07B-R27d','Both','formatPrice 2 decimal places','utils loaded','1. formatPrice("850.0000")','contains "850.00"','PASS','Automated','jest'],
    ['M07B-R27e','Both','formatPrice non-numeric → "—"','utils loaded','1. formatPrice("N/A")','returns "—"','PASS','Automated','jest'],
    ['M07B-R27f','Both','formatPrice("0.0000") includes ₹ (zero is valid price)','utils loaded','1. formatPrice("0.0000")','contains "₹"','PASS','Automated','jest'],

    // ── Automated R33–R38: formatDealValueYear() ─────────────────────────────
    ['M07B-R33a','Both','formatDealValueYear(null) → "—"','utils loaded','1. formatDealValueYear(null)','returns "—"','PASS','Automated','jest'],
    ['M07B-R33b','Both','formatDealValueYear("0.0000") → "—"','utils loaded','1. formatDealValueYear("0.0000")','returns "—"','PASS','Automated','jest'],
    ['M07B-R33c','Both','Large value uses L/yr','utils loaded','1. formatDealValueYear("200000.0000")','contains "L/yr"','PASS','Automated','jest'],
    ['M07B-R33d','Both','Small value uses /yr','utils loaded','1. formatDealValueYear("50000.0000")','contains "/yr"','PASS','Automated','jest'],
    ['M07B-R33e','Both','formatDealValueYear includes ₹','utils loaded','1. formatDealValueYear("50000.0000")','contains "₹"','PASS','Automated','jest'],
    ['M07B-R33f','Both','formatDealValueYear non-numeric → "—"','utils loaded','1. formatDealValueYear("invalid")','returns "—"','PASS','Automated','jest'],

    // ── Automated R39–R43: formatMarginMonth() ───────────────────────────────
    ['M07B-R39a','Both','formatMarginMonth(null) → "—"','utils loaded','1. formatMarginMonth(null)','returns "—"','PASS','Automated','jest'],
    ['M07B-R39b','Both','formatMarginMonth(undefined) → "—"','utils loaded','1. formatMarginMonth(undefined)','returns "—"','PASS','Automated','jest'],
    ['M07B-R39c','Both','formatMarginMonth("0") → "—"','utils loaded','1. formatMarginMonth("0")','returns "—"','PASS','Automated','jest'],
    ['M07B-R39d','Both','formatMarginMonth positive value returns ₹ label','utils loaded','1. formatMarginMonth("15000")','contains "₹"','PASS','Automated','jest'],
    ['M07B-R39e','Both','formatMarginMonth large value uses L/mo','utils loaded','1. formatMarginMonth("200000")','contains "L/mo"','PASS','Automated','jest'],

    // ── Automated R44–R48: URL building ──────────────────────────────────────
    ['M07B-R44a','Both','List URL — no filters','utils logic','1. build /leads/retail?page=1&limit=20','/leads/retail?page=1&limit=20','PASS','Automated','jest'],
    ['M07B-R44b','Both','List URL — search term appended','utils logic','1. add search param','URL contains search=acme','PASS','Automated','jest'],
    ['M07B-R44c','Both','List URL — stage filter appended','utils logic','1. add stage=WON','URL contains stage=WON','PASS','Automated','jest'],
    ['M07B-R44d','Both','List URL — page 2 pagination','utils logic','1. page=2','URL contains page=2','PASS','Automated','jest'],
    ['M07B-R44e','Both','List URL — search whitespace trimmed','utils logic','1. trim "  acme  "','URL contains search=acme not spaces','PASS','Automated','jest'],

    // ── Automated R49–R52: Stage change DTO ──────────────────────────────────
    ['M07B-R49a','Both','Stage change DTO — stage only when no note','API shape','1. build DTO with empty note','note key absent','PASS','Automated','jest'],
    ['M07B-R49b','Both','Stage change DTO — note included when provided','API shape','1. build DTO with note','note present','PASS','Automated','jest'],
    ['M07B-R49c','Both','Stage change DTO — whitespace-only note excluded','API shape','1. whitespace note','note key absent','PASS','Automated','jest'],
    ['M07B-R49d','Both','Stage change DTO — note trimmed','API shape','1. padded note','note is trimmed','PASS','Automated','jest'],

    // ── Automated R53–R56: RetailLeadListResponse type ───────────────────────
    ['M07B-R53a','Both','RetailLeadListResponse default shape','types contract','1. make default response','valid shape','PASS','Automated','jest'],
    ['M07B-R53b','Both','RetailLeadListResponse.total reflects count','types contract','1. total=42','total=42','PASS','Automated','jest'],
    ['M07B-R53c','Both','RetailLeadListResponse data array holds items','types contract','1. item in data','companyName/cylindersPerMonth correct','PASS','Automated','jest'],
    ['M07B-R53d','Both','RetailLeadListItem.stageLabel for WON is "Supplying"','types contract','1. stageLabel on WON item','"Supplying"','PASS','Automated','jest'],

    // ── Automated R57–R60: RetailCylinderLine type ───────────────────────────
    ['M07B-R57a','Both','RetailCylinderLine — required fields present','types contract','1. make cylinder','cylinderType/quantityPerMonth correct','PASS','Automated','jest'],
    ['M07B-R57b','Both','RetailCylinderLine — Decimal fields are strings','types contract','1. check typeof priceIncludingGst','string','PASS','Automated','jest'],
    ['M07B-R57c','Both','RetailCylinderLine — brand nullable','types contract','1. brand=null','null','PASS','Automated','jest'],
    ['M07B-R57d','Both','RetailCylinderLine — ourPrice nullable','types contract','1. ourPrice=null','null','PASS','Automated','jest'],

    // ── Automated R61–R64: pagination guard ──────────────────────────────────
    ['M07B-R61a','Both','hasMore: items < total → true','pagination logic','1. 20 < 42','true','PASS','Automated','jest'],
    ['M07B-R61b','Both','hasMore: items === total → false','pagination logic','1. 20 === 20','false','PASS','Automated','jest'],
    ['M07B-R61c','Both','hasMore: items > total → false','pagination logic','1. 21 > 20','false','PASS','Automated','jest'],
    ['M07B-R61d','Both','hasMore: 0 total → false','pagination logic','1. 0 === 0','false','PASS','Automated','jest'],

    // ── Automated R65–R68: validateNoteBody ──────────────────────────────────
    ['M07B-R65a','Both','validateNoteBody: empty → error','utils loaded','1. validateNoteBody("")','not null','PASS','Automated','jest'],
    ['M07B-R65b','Both','validateNoteBody: single char → error','utils loaded','1. validateNoteBody("a")','not null','PASS','Automated','jest'],
    ['M07B-R65c','Both','validateNoteBody: valid body → null','utils loaded','1. validateNoteBody("Good note")','null','PASS','Automated','jest'],
    ['M07B-R65d','Both','validateNoteBody: 10001 chars → error','utils loaded','1. 10001 chars','not null','PASS','Automated','jest'],

    // ── Automated R69–R72: validateStageNote ─────────────────────────────────
    ['M07B-R69a','Both','validateStageNote: empty → valid (optional)','utils loaded','1. validateStageNote("")','null','PASS','Automated','jest'],
    ['M07B-R69b','Both','validateStageNote: short note → valid','utils loaded','1. validateStageNote("Stage moved")','null','PASS','Automated','jest'],
    ['M07B-R69c','Both','validateStageNote: 2001 chars → error','utils loaded','1. 2001 chars','not null','PASS','Automated','jest'],
    ['M07B-R69d','Both','validateStageNote: exactly 2000 chars → valid','utils loaded','1. 2000 chars','null','PASS','Automated','jest'],

    // ── Automated R73–R76: RetailCalcRecord Admin-only ────────────────────────
    ['M07B-R73a','Both','RetailCalcRecord.retailMarginAmount undefined for non-Admin','types contract','1. omit field','undefined','PASS','Automated','jest'],
    ['M07B-R73b','Both','RetailCalcRecord.retailMarginAmount string for Admin','types contract','1. set field to string','typeof string','PASS','Automated','jest'],
    ['M07B-R73c','Both','RetailCalcRecord.priceBasisSnapshot can be null','types contract','1. priceBasisSnapshot=null','null','PASS','Automated','jest'],
    ['M07B-R73d','Both','RetailCalcSnapshot shape','types contract','1. make snapshot','totalCylinders=500','PASS','Automated','jest'],

    // ── Automated R77–R80: scoreBarColor / badges ────────────────────────────
    ['M07B-R77a','Both','scoreBarColor(70) → green','utils loaded','1. scoreBarColor(70)','#16A34A','PASS','Automated','jest'],
    ['M07B-R77b','Both','scoreBarColor(50) → amber','utils loaded','1. scoreBarColor(50)','#D97706','PASS','Automated','jest'],
    ['M07B-R77c','Both','scoreBarColor(30) → red','utils loaded','1. scoreBarColor(30)','#DC2626','PASS','Automated','jest'],
    ['M07B-R77d','Both','scoreBarColor(null) → gray','utils loaded','1. scoreBarColor(null)','#D1D5DB','PASS','Automated','jest'],
    ['M07B-R77e','Both','stageBadgeStyle("WON") has colors','utils loaded','1. stageBadgeStyle("WON")','truthy bg/text','PASS','Automated','jest'],
    ['M07B-R77f','Both','priorityBadgeStyle("HIGH") + priorityLabel("HIGH")','utils loaded','1. both calls','truthy bg, "High" label','PASS','Automated','jest'],

    // ── Automated R81–R84: D-SNAP1 regression — totalCylinders Decimal string ─
    ['M07B-R81a','Both','parseFloat("500.000") → 500 (D-SNAP1)','fix applied','1. parseFloat("500.000")','500','PASS','Automated','jest'],
    ['M07B-R81b','Both','parseFloat(String(500)) → 500 numeric fallback','fix applied','1. parseFloat(String(500))','500','PASS','Automated','jest'],
    ['M07B-R81c','Both','formatCylinders(parseFloat("500.000")) → "500 cyl/mo"','fix applied','1. parseFloat then formatCylinders','"500 cyl/mo"','PASS','Automated','jest'],
    ['M07B-R81d','Both','formatCylinders after fix avoids "1000.000 cyl/mo"','fix applied','1. parseFloat("1000.000") then format','"1000 cyl/mo"','PASS','Automated','jest'],

    // ── Manual M01–M07: Leads Hub ─────────────────────────────────────────────
    ['M07B-M01','iOS + Android','Retail card shows live count in Leads Hub','Logged in, retail leads exist','1. Navigate to Leads tab','Card shows count number','','Not Run',''],
    ['M07B-M02','iOS + Android','Retail card shows — when API fails','Network unavailable','1. Navigate to Leads tab','— displayed on card','','Not Run',''],
    ['M07B-M03','iOS + Android','Tap Retail card navigates to list','Logged in','1. Tap Retail Leads card','List screen opens','','Not Run',''],
    ['M07B-M04','iOS + Android','Retail card has green accent bar','Logged in','1. View Leads Hub','Green left border on Retail card','','Not Run',''],
    ['M07B-M05','iOS + Android','Retail card is pressable (not disabled stub)','Logged in','1. Attempt tap','Navigates; no disabled state','','Not Run',''],
    ['M07B-M06','iOS + Android','Industrial and Retail counts load in parallel','Logged in','1. Navigate to Leads tab','Both counts appear, loading spinner removed','','Not Run',''],
    ['M07B-M07','iOS + Android','Pull-to-refresh updates Retail count','Leads exist','1. Pull down on Hub','Count refreshes','','Not Run',''],

    // ── Manual M08–M15: List screen ───────────────────────────────────────────
    ['M07B-M08','iOS + Android','List shows lead cards with company name + stage badge','Retail leads exist','1. Open Retail Leads list','Cards visible; stage uses Supplying for WON','','Not Run',''],
    ['M07B-M09','iOS + Android','WON stage shows "Supplying" badge','WON lead exists','1. Find WON lead in list','Badge text = "Supplying"','','Not Run',''],
    ['M07B-M10','iOS + Android','Stage filter chip — All selected by default','List loaded','1. View chip row','All chip active','','Not Run',''],
    ['M07B-M11','iOS + Android','Stage filter WON chip shows "Supplying"','List loaded','1. View chip row','Chip label = "Supplying"','','Not Run',''],
    ['M07B-M12','iOS + Android','Tapping stage chip filters list','Leads in multiple stages','1. Tap Supplying chip','Only WON leads shown; count updates','','Not Run',''],
    ['M07B-M13','iOS + Android','Search bar filters by company name','Leads exist','1. Type company name, tap Go','Filtered results','','Not Run',''],
    ['M07B-M14','iOS + Android','Cylinder count chip shown when cylindersPerMonth > 0','Lead with cylinders','1. View lead card','Chip shows "N cyl/mo"','','Not Run',''],
    ['M07B-M15','iOS + Android','Deal value chip shown when dealValuePerYear set','Lead with deal value','1. View lead card','Chip shows ₹ /yr value','','Not Run',''],

    // ── Manual M16–M22: List screen (continued) ───────────────────────────────
    ['M07B-M16','iOS + Android','Overdue follow-up text shown in red','Lead with overdue follow-up','1. View lead card','Red text with clock icon','','Not Run',''],
    ['M07B-M17','iOS + Android','Pagination loads more on scroll','> 20 leads','1. Scroll to bottom','Next page loads; spinner visible during load','','Not Run',''],
    ['M07B-M18','iOS + Android','Pull-to-refresh resets to page 1','List loaded','1. Pull down','List refreshes from start','','Not Run',''],
    ['M07B-M19','iOS + Android','Empty state shown when no results','No matching leads','1. Search non-existent company','Inbox icon + "No leads found"','','Not Run',''],
    ['M07B-M20','iOS + Android','Return from detail preserves search & filter','Active search + filter','1. Open detail, tap Back','Search term and filter chip still active','','Not Run',''],
    ['M07B-M21','iOS + Android','Error banner on page-load failure after data visible','List loaded, then network lost','1. Trigger load more failure','Error banner with Retry at bottom','','Not Run',''],
    ['M07B-M22','iOS + Android','Back navigation from list to Leads Hub','On list screen','1. Tap Back','Returns to Leads Hub','','Not Run',''],

    // ── Manual M23–M32: Detail screen — header / overview ─────────────────────
    ['M07B-M23','iOS + Android','Header shows company name dynamically (D3 pattern)','Detail loaded','1. Open detail','Header title = company name','','Not Run',''],
    ['M07B-M24','iOS + Android','Stage badge shows Supplying for WON lead','WON lead detail','1. Open detail','Large stage badge text = "Supplying"','','Not Run',''],
    ['M07B-M25','iOS + Android','Change Stage button visible on detail','Detail loaded','1. View header card','Change Stage button with repeat icon','','Not Run',''],
    ['M07B-M26','iOS + Android','Overview section shows city, state, source','Lead has these fields','1. View Overview section','Fields rendered','','Not Run',''],
    ['M07B-M27','iOS + Android','Overview section shows GSTIN, PAN when present','Lead has GSTIN/PAN','1. View Overview section','GSTIN and PAN rows rendered','','Not Run',''],
    ['M07B-M28','iOS + Android','Remarks shown in overview','Lead has remarks','1. View Overview section','Remarks text visible','','Not Run',''],
    ['M07B-M29','iOS + Android','Owner and dates shown in overview','Lead has owner','1. View Overview section','Owner name, Created, Updated','','Not Run',''],
    ['M07B-M30','iOS + Android','Score bar fills proportionally','Lead with score 75','1. View header card','Score bar ~75% filled green','','Not Run',''],

    // ── Manual M33–M38: Detail — Contacts / Retail data ───────────────────────
    ['M07B-M33','iOS + Android','Contacts section shows contact names','Lead has contacts','1. View Contacts section','Names and designations visible','','Not Run',''],
    ['M07B-M34','iOS + Android','Primary contact badge shown','Primary contact set','1. View Contacts section','"Primary" badge on contact','','Not Run',''],
    ['M07B-M35','iOS + Android','Retail Data section shows businessType and vendorName','Retail data set','1. View Retail Data section','Business Type and Vendor rows','','Not Run',''],
    ['M07B-M36','iOS + Android','Cylinders table shows type, qty, MRP, our price','Cylinders set','1. View Retail Data section','Cylinder rows with all fields','','Not Run',''],
    ['M07B-M37','iOS + Android','Cylinder total row shown at bottom','Multiple cylinders','1. View cylinder table','Total cyl/mo shown','','Not Run',''],
    ['M07B-M38','iOS + Android','Admin sees marginAmount in Retail Data','Admin role','1. Open detail as Admin','Margin Amount row visible','','Not Run',''],

    // ── Manual M39–M44: Detail — Calculations / Follow-ups ────────────────────
    ['M07B-M39','iOS + Android','Calculations section shows deal value yr','Calc exists with snapshot','1. View Calculations section','Deal Value / yr row','','Not Run',''],
    ['M07B-M40','iOS + Android','Admin sees margin/yr and margin/mo in Calculations','Admin role + calc exists','1. View Calculations as Admin','Margin rows visible','','Not Run',''],
    ['M07B-M41','iOS + Android','Non-Admin does not see margin fields','Non-Admin role','1. View Calculations','No margin rows','','Not Run',''],
    ['M07B-M42','iOS + Android','Calculated at date shown in Calculations','Calc with timestamp','1. View Calculations section','Calculated at date/time row','','Not Run',''],
    ['M07B-M43','iOS + Android','Follow-ups section shows due dates','Lead has follow-ups','1. View Follow-ups section','Follow-up rows with dates','','Not Run',''],
    ['M07B-M44','iOS + Android','Completed follow-up shows check icon in green','Completed follow-up','1. View Follow-ups','Green check icon','','Not Run',''],

    // ── Manual M45–M52: Detail — Add Note / Change Stage ──────────────────────
    ['M07B-M45','iOS + Android','Notes section shows "No notes yet" when empty','Lead has no notes','1. View Notes section','"No notes yet" message','','Not Run',''],
    ['M07B-M46','iOS + Android','Add Note button opens modal sheet','Detail loaded','1. Tap Add button','Modal sheet slides up','','Not Run',''],
    ['M07B-M47','iOS + Android','Add Note validates empty body','Modal open','1. Tap Add Note without text','Validation error shown','','Not Run',''],
    ['M07B-M48','iOS + Android','Add Note saves and refreshes notes list','Note text entered','1. Tap Add Note','Note appears in list','','Not Run',''],
    ['M07B-M49','iOS + Android','Change Stage modal shows Supplying option for WON','Stage change modal open','1. View stage list','Supplying option present','','Not Run',''],
    ['M07B-M50','iOS + Android','Change Stage — current stage excluded from options','Detail loaded','1. Open change stage','Current stage not in list','','Not Run',''],
    ['M07B-M51','iOS + Android','Change Stage succeeds and updates header without reload (D2 pattern)','Detail loaded','1. Change to Supplying','Badge updates immediately; no spinner/reload','','Not Run',''],
    ['M07B-M52','iOS + Android','Change Stage with optional note saved','Modal with note','1. Enter note, change stage','Stage and note both saved','','Not Run',''],

    // ── Manual M53–M58: Detail — Stage history / Activities ───────────────────
    ['M07B-M53','iOS + Android','Stage history shows fromStage → toStage (D4 pattern)','Lead has multi-stage history','1. View Stage History section','fromStage → shown above badge','','Not Run',''],
    ['M07B-M54','iOS + Android','Stage history uses retail labels (Supplying not Won)','WON in history','1. View Stage History','"Supplying" label for WON','','Not Run',''],
    ['M07B-M55','iOS + Android','Stage history timeline connects multiple entries','Multi-step history','1. View Stage History','Connector lines between entries','','Not Run',''],
    ['M07B-M56','iOS + Android','Activity feed shows activity entries','Lead has activities','1. View Activity section','Activity summaries with dates','','Not Run',''],
    ['M07B-M57','iOS + Android','Pull-to-refresh on detail reloads data','Detail loaded','1. Pull down','Data refreshes','','Not Run',''],
    ['M07B-M58','iOS + Android','Error state shown when detail fetch fails','Network unavailable','1. Open detail','Error state with Try again button','','Not Run',''],
  ];

  // Add rows with alternating colours
  rows.forEach((row, i) => {
    const wsRow = ws.addRow(row);
    const isAuto = row[7] === 'Automated';
    const baseColor = isAuto ? 'FFF0FDF4' : 'FFFFFFFF';
    const altColor  = isAuto ? 'FFD1FAE5' : 'FFF9FAFB';
    wsRow.eachCell(cell => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i % 2 === 0 ? baseColor : altColor } };
      cell.alignment = { wrapText: true, vertical: 'top' };
      cell.font = { size: 10 };
    });

    // Status cell colour
    const statusCell = wsRow.getCell(8);
    if (row[7] === 'Automated') {
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
      statusCell.font = { color: { argb: 'FF059669' }, bold: true, size: 10 };
    } else if (row[7] === 'Not Run') {
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
      statusCell.font = { color: { argb: 'FF6B7280' }, bold: false, size: 10 };
    }
  });

  // Freeze header row
  ws.views = [{ state: 'frozen', ySplit: 1 }];

  // Summary sheet
  const summary = wb.addWorksheet('Summary');
  summary.columns = [
    { header: 'Category', key: 'cat', width: 36 },
    { header: 'Count', key: 'count', width: 12 },
  ];
  summary.getRow(1).eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  });
  const autoCount = rows.filter(r => r[7] === 'Automated').length;
  const notRunCount = rows.filter(r => r[7] === 'Not Run').length;
  [
    ['Total test cases', rows.length],
    ['Automated (jest) — all PASS', autoCount],
    ['Manual (device) — Not Run', notRunCount],
    ['R-series automated (inc. D-SNAP1 regression)', autoCount],
    ['Verified defects fixed', 1],
    ['tsc errors', 0],
  ].forEach(r => summary.addRow(r));

  // Write file
  const outDir = path.join(__dirname, '..', 'docs', 'testing', 'mobile');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'M07B_Retail_Leads_Testing.xlsx');
  await wb.xlsx.writeFile(outPath);
  console.log(`Written: ${outPath}`);
  console.log(`Total: ${rows.length} rows (${autoCount} automated PASS, ${notRunCount} manual Not Run)`);
}

generate().catch(err => { console.error(err); process.exit(1); });
