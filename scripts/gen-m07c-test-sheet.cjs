'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');
const fs = require('fs');

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Grid V2 Mobile M07C';
  wb.created = new Date();

  const ws = wb.addWorksheet('M07C TEaaS Leads');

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
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF59E0B' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { wrapText: true, vertical: 'middle' };
  });
  ws.getRow(1).height = 32;

  const rows = [
    // ── Automated T01–T05: TEAAS_STAGE_LABEL ─────────────────────────────────
    ['M07C-T01a','Both','TEAAS_STAGE_LABEL.WON → "Active"','utils loaded','1. TEAAS_STAGE_LABEL.WON','returns "Active"','PASS','Automated','jest'],
    ['M07C-T01b','Both','TEAAS_STAGE_LABEL.NEW → "New"','utils loaded','1. TEAAS_STAGE_LABEL.NEW','returns "New"','PASS','Automated','jest'],
    ['M07C-T01c','Both','TEAAS_STAGE_LABEL.LOST → "Lost"','utils loaded','1. TEAAS_STAGE_LABEL.LOST','returns "Lost"','PASS','Automated','jest'],
    ['M07C-T01d','Both','TEAAS_STAGE_LABEL — all 9 stages have labels','utils loaded','1. all LEAD_STAGES have entries','all truthy','PASS','Automated','jest'],
    ['M07C-T01e','Both','TEaaS WON differs from retail (Supplying) and industrial (Won)','utils loaded','1. compare WON label','not "Won" or "Supplying"','PASS','Automated','jest'],

    // ── Automated T06–T09: teaasStageLabel() ──────────────────────────────────
    ['M07C-T06a','Both','teaasStageLabel("WON") → "Active"','utils loaded','1. teaasStageLabel("WON")','returns "Active"','PASS','Automated','jest'],
    ['M07C-T06b','Both','teaasStageLabel("CONTACTED") → "Contacted"','utils loaded','1. teaasStageLabel("CONTACTED")','returns "Contacted"','PASS','Automated','jest'],
    ['M07C-T06c','Both','teaasStageLabel: unknown string passthrough','utils loaded','1. teaasStageLabel("UNKNOWN_STAGE")','returns "UNKNOWN_STAGE"','PASS','Automated','jest'],
    ['M07C-T06d','Both','teaasStageLabel("SITE_SURVEY") → "Site Survey"','utils loaded','1. teaasStageLabel("SITE_SURVEY")','returns "Site Survey"','PASS','Automated','jest'],

    // ── Automated T07a–T07d: TEAAS_STAGE_FILTER_OPTIONS ───────────────────────
    ['M07C-T07a','Both','TEAAS_STAGE_FILTER_OPTIONS[0] is All with empty value','utils loaded','1. check first entry','{ label: "All", value: "" }','PASS','Automated','jest'],
    ['M07C-T07b','Both','10 filter options (All + 9 stages)','utils loaded','1. length check','10','PASS','Automated','jest'],
    ['M07C-T07c','Both','WON option has label "Active"','utils loaded','1. find WON option','label = "Active"','PASS','Automated','jest'],
    ['M07C-T07d','Both','All 9 lead stages present in filter options','utils loaded','1. check each stage present','all found','PASS','Automated','jest'],

    // ── Automated T08a–T08g: formatGcal() ────────────────────────────────────
    ['M07C-T08a','Both','formatGcal(null) → "—"','utils loaded','1. formatGcal(null)','returns "—"','PASS','Automated','jest'],
    ['M07C-T08b','Both','formatGcal("") → "—"','utils loaded','1. formatGcal("")','returns "—"','PASS','Automated','jest'],
    ['M07C-T08c','Both','formatGcal("0.0000") → "—"','utils loaded','1. formatGcal("0.0000")','returns "—"','PASS','Automated','jest'],
    ['M07C-T08d','Both','formatGcal positive value includes GCal/mo suffix','utils loaded','1. formatGcal("12.5000")','contains "GCal/mo"','PASS','Automated','jest'],
    ['M07C-T08e','Both','formatGcal rounds to 2 decimal places','utils loaded','1. formatGcal("12.5000")','returns "12.50 GCal/mo"','PASS','Automated','jest'],
    ['M07C-T08f','Both','formatGcal("0.5000") → "0.50 GCal/mo"','utils loaded','1. formatGcal("0.5000")','returns "0.50 GCal/mo"','PASS','Automated','jest'],
    ['M07C-T08g','Both','formatGcal("invalid") → "—"','utils loaded','1. formatGcal("invalid")','returns "—"','PASS','Automated','jest'],

    // ── Automated T15a–T15e: formatSteamTonnes() ─────────────────────────────
    ['M07C-T15a','Both','formatSteamTonnes(null) → "—"','utils loaded','1. formatSteamTonnes(null)','returns "—"','PASS','Automated','jest'],
    ['M07C-T15b','Both','formatSteamTonnes(undefined) → "—"','utils loaded','1. formatSteamTonnes(undefined)','returns "—"','PASS','Automated','jest'],
    ['M07C-T15c','Both','formatSteamTonnes("0") → "—"','utils loaded','1. formatSteamTonnes("0")','returns "—"','PASS','Automated','jest'],
    ['M07C-T15d','Both','formatSteamTonnes positive includes T/mo suffix','utils loaded','1. formatSteamTonnes("150.000000")','contains "T/mo"','PASS','Automated','jest'],
    ['M07C-T15e','Both','formatSteamTonnes rounds to 2 decimal places','utils loaded','1. formatSteamTonnes("150.000000")','returns "150.00 T/mo"','PASS','Automated','jest'],

    // ── Automated T21a–T21e: formatTariff() ──────────────────────────────────
    ['M07C-T21a','Both','formatTariff(null, "T") → "—"','utils loaded','1. formatTariff(null, "T")','returns "—"','PASS','Automated','jest'],
    ['M07C-T21b','Both','formatTariff("0", "T") → "—"','utils loaded','1. formatTariff("0","T")','returns "—"','PASS','Automated','jest'],
    ['M07C-T21c','Both','formatTariff steam includes ₹ and /T','utils loaded','1. formatTariff("3500.0000","T")','contains ₹ and /T','PASS','Automated','jest'],
    ['M07C-T21d','Both','formatTariff kcal includes /MKcal','utils loaded','1. formatTariff("1200.0000","MKcal")','contains /MKcal','PASS','Automated','jest'],
    ['M07C-T21e','Both','formatTariff formats to 2 decimal places','utils loaded','1. formatTariff("3500.0000","T")','contains "3,500.00"','PASS','Automated','jest'],

    // ── Automated T27a–T27e: formatBillMonth() ───────────────────────────────
    ['M07C-T27a','Both','formatBillMonth(null) → "—"','utils loaded','1. formatBillMonth(null)','returns "—"','PASS','Automated','jest'],
    ['M07C-T27b','Both','formatBillMonth("0") → "—"','utils loaded','1. formatBillMonth("0")','returns "—"','PASS','Automated','jest'],
    ['M07C-T27c','Both','formatBillMonth large value uses L/mo','utils loaded','1. formatBillMonth("500000.0000")','contains "L/mo"','PASS','Automated','jest'],
    ['M07C-T27d','Both','formatBillMonth small value uses /mo (not L)','utils loaded','1. formatBillMonth("50000.0000")','contains /mo, not L/mo','PASS','Automated','jest'],
    ['M07C-T27e','Both','formatBillMonth 100000 becomes L/mo','utils loaded','1. formatBillMonth("100000")','contains "L/mo"','PASS','Automated','jest'],

    // ── Automated T33a–T33f: formatSavingMonth() ─────────────────────────────
    ['M07C-T33a','Both','formatSavingMonth(null) → "—"','utils loaded','1. formatSavingMonth(null)','returns "—"','PASS','Automated','jest'],
    ['M07C-T33b','Both','formatSavingMonth("0.0000") → "—"','utils loaded','1. formatSavingMonth("0.0000")','returns "—"','PASS','Automated','jest'],
    ['M07C-T33c','Both','formatSavingMonth("-5000") → "—"','utils loaded','1. formatSavingMonth("-5000")','returns "—"','PASS','Automated','jest'],
    ['M07C-T33d','Both','formatSavingMonth large value uses L/mo','utils loaded','1. formatSavingMonth("200000.0000")','contains "L/mo"','PASS','Automated','jest'],
    ['M07C-T33e','Both','formatSavingMonth small positive uses ₹ /mo','utils loaded','1. formatSavingMonth("50000")','contains ₹ and /mo','PASS','Automated','jest'],
    ['M07C-T33f','Both','formatSavingMonth "150000.0000" → L/mo','utils loaded','1. formatSavingMonth("150000.0000")','contains "L/mo"','PASS','Automated','jest'],

    // ── Automated T39a–T39d: formatEquipmentCount() ──────────────────────────
    ['M07C-T39a','Both','formatEquipmentCount(0) → "—"','utils loaded','1. formatEquipmentCount(0)','returns "—"','PASS','Automated','jest'],
    ['M07C-T39b','Both','formatEquipmentCount(1) → "1 unit"','utils loaded','1. formatEquipmentCount(1)','returns "1 unit"','PASS','Automated','jest'],
    ['M07C-T39c','Both','formatEquipmentCount(2) → "2 units"','utils loaded','1. formatEquipmentCount(2)','returns "2 units"','PASS','Automated','jest'],
    ['M07C-T39d','Both','formatEquipmentCount(5) → "5 units"','utils loaded','1. formatEquipmentCount(5)','returns "5 units"','PASS','Automated','jest'],

    // ── Automated T44a–T44g: URL building ────────────────────────────────────
    ['M07C-T44a','Both','List URL base path is /leads/teaas','utils loaded','1. check URL string','/leads/teaas','PASS','Automated','jest'],
    ['M07C-T44b','Both','List URL with pagination','utils loaded','1. URLSearchParams page+limit','contains page=1 and limit=20','PASS','Automated','jest'],
    ['M07C-T44c','Both','List URL with stage filter WON','utils loaded','1. URLSearchParams stage=WON','contains stage=WON','PASS','Automated','jest'],
    ['M07C-T44d','Both','List URL with search','utils loaded','1. URLSearchParams search=Acme','contains search=Acme','PASS','Automated','jest'],
    ['M07C-T44e','Both','Detail URL /:id','utils loaded','1. /leads/teaas/clxabc123','/leads/teaas/clxabc123','PASS','Automated','jest'],
    ['M07C-T44f','Both','Stage change URL /:id/stage','utils loaded','1. /leads/teaas/clxabc123/stage','/leads/teaas/clxabc123/stage','PASS','Automated','jest'],
    ['M07C-T44g','Both','Add note URL /:id/notes','utils loaded','1. /leads/teaas/clxabc123/notes','/leads/teaas/clxabc123/notes','PASS','Automated','jest'],

    // ── Automated T45a–T45c: Stage change DTO ────────────────────────────────
    ['M07C-T45a','Both','Stage-only DTO has stage field, no note','utils loaded','1. check DTO shape','has stage, no note key','PASS','Automated','jest'],
    ['M07C-T45b','Both','Stage + note DTO shape','utils loaded','1. check DTO shape','has stage and note','PASS','Automated','jest'],
    ['M07C-T45c','Both','Empty note stripped to undefined','utils loaded','1. trim whitespace and coerce','undefined','PASS','Automated','jest'],

    // ── Automated T51a–T51e: TeaasLeadListResponse type contract ─────────────
    ['M07C-T51a','Both','List response has correct shape (data/total/page/limit)','types loaded','1. construct response object','correct shape','PASS','Automated','jest'],
    ['M07C-T51b','Both','List item has required fields','types loaded','1. construct list item','correct shape','PASS','Automated','jest'],
    ['M07C-T51c','Both','stageLabel is Active when stage is WON','types loaded','1. set stage=WON stageLabel=Active','Active','PASS','Automated','jest'],
    ['M07C-T51d','Both','tariffSteam/tariffKcal are string (Decimal serialised)','types loaded','1. typeof tariffSteam','string','PASS','Automated','jest'],
    ['M07C-T51e','Both','savingPerMonth is string (Decimal serialised)','types loaded','1. typeof savingPerMonth','string','PASS','Automated','jest'],

    // ── Automated T58a–T58d: TeaasEquipmentLine type contract ────────────────
    ['M07C-T58a','Both','Boiler line: type=Boiler, steam=number, no kcal','types loaded','1. construct Boiler line','correct shape','PASS','Automated','jest'],
    ['M07C-T58b','Both','Non-Boiler line: kcal=number, no steam','types loaded','1. construct non-Boiler line','correct shape','PASS','Automated','jest'],
    ['M07C-T58c','Both','equipmentJson plain numbers (not Decimal)','types loaded','1. typeof steam','number','PASS','Automated','jest'],
    ['M07C-T58d','Both','TeaasEquipmentLine id is optional','types loaded','1. id absent','undefined','PASS','Automated','jest'],

    // ── Automated T65a–T65d: TeaasCalcSnapshot type contract ─────────────────
    ['M07C-T65a','Both','snapshot gcalPerMonth is string','types loaded','1. typeof gcalPerMonth','string','PASS','Automated','jest'],
    ['M07C-T65b','Both','steamTonnesPerMonth can be null','types loaded','1. null assignment','null','PASS','Automated','jest'],
    ['M07C-T65c','Both','tariffSteam string, tariffKcal null','types loaded','1. mixed types','pass','PASS','Automated','jest'],
    ['M07C-T65d','Both','TeaasCalcRecord savingPerMonth is string (Decimal)','types loaded','1. typeof savingPerMonth','string','PASS','Automated','jest'],

    // ── Automated T71a–T71d: Pagination guard ────────────────────────────────
    ['M07C-T71a','Both','hasMore if items < total','utils loaded','1. 10 < 20','true','PASS','Automated','jest'],
    ['M07C-T71b','Both','no more if items === total','utils loaded','1. 20 === 20','false','PASS','Automated','jest'],
    ['M07C-T71c','Both','page 2 skip = 20','utils loaded','1. (2-1)*20','20','PASS','Automated','jest'],
    ['M07C-T71d','Both','page 3 skip = 40','utils loaded','1. (3-1)*20','40','PASS','Automated','jest'],

    // ── Automated T72a–T72c: validateNoteBody ────────────────────────────────
    ['M07C-T72a','Both','validateNoteBody("") returns error','utils loaded','1. validateNoteBody("")','truthy error message','PASS','Automated','jest'],
    ['M07C-T72b','Both','validateNoteBody whitespace-only returns error','utils loaded','1. validateNoteBody("   ")','truthy error message','PASS','Automated','jest'],
    ['M07C-T72c','Both','validateNoteBody valid body returns null','utils loaded','1. validateNoteBody("Good note content")','null','PASS','Automated','jest'],

    // ── Automated T78a–T78g: re-exported industrial helpers ──────────────────
    ['M07C-T78a','Both','stageBadgeStyle returns bg/text/border','utils loaded','1. stageBadgeStyle("NEW")','has all 3 props','PASS','Automated','jest'],
    ['M07C-T78b','Both','priorityBadgeStyle HIGH returns non-empty bg','utils loaded','1. priorityBadgeStyle("HIGH")','truthy bg','PASS','Automated','jest'],
    ['M07C-T78c','Both','priorityLabel("HIGH") → "High"','utils loaded','1. priorityLabel("HIGH")','returns "High"','PASS','Automated','jest'],
    ['M07C-T78d','Both','scoreBarColor(null) returns a string','utils loaded','1. typeof scoreBarColor(null)','string','PASS','Automated','jest'],
    ['M07C-T78e','Both','scoreBarColor(75) returns truthy value','utils loaded','1. scoreBarColor(75)','truthy','PASS','Automated','jest'],
    ['M07C-T78f','Both','formatDate returns string with Dec','utils loaded','1. formatDate("2026-12-01T00:00:00.000Z")','contains Dec','PASS','Automated','jest'],
    ['M07C-T78g','Both','isOverdue returns true for past date','utils loaded','1. isOverdue("2020-01-01...",null)','true','PASS','Automated','jest'],

    // ── Automated T84a–T84e: TeaasData Decimal fields ────────────────────────
    ['M07C-T84a','Both','currentFuelQty is string (Decimal)','types loaded','1. typeof currentFuelQty','string','PASS','Automated','jest'],
    ['M07C-T84b','Both','tariffSteam is string (Decimal)','types loaded','1. typeof tariffSteam','string','PASS','Automated','jest'],
    ['M07C-T84c','Both','currentFuelBill is string (Decimal)','types loaded','1. typeof currentFuelBill','string','PASS','Automated','jest'],
    ['M07C-T84d','Both','suppliesGas is boolean (not Decimal)','types loaded','1. typeof suppliesGas','boolean','PASS','Automated','jest'],
    ['M07C-T84e','Both','equipmentJson is array (not Decimal)','types loaded','1. Array.isArray(equipmentJson)','true','PASS','Automated','jest'],

    // ── Automated T89a–T89d: gcalPerMonth computation ────────────────────────
    ['M07C-T89a','Both','Boiler kcalRate = steam * 600','utils loaded','1. 1000 * 600','600000','PASS','Automated','jest'],
    ['M07C-T89b','Both','Non-Boiler kcalRate = kcal','utils loaded','1. eq.kcal = 500000','500000','PASS','Automated','jest'],
    ['M07C-T89c','Both','gcalPerMonth = kcalRate * hrsPerDay * dpm / 1_000_000','utils loaded','1. 600000*16*25/1e6','240 (approx)','PASS','Automated','jest'],
    ['M07C-T89d','Both','formatGcal("240.0000") → "240.00 GCal/mo"','utils loaded','1. formatGcal("240.0000")','returns "240.00 GCal/mo"','PASS','Automated','jest'],

    // ── Automated D-V regressions (Final Verification fixes) ─────────────────
    ['M07C-DV1a','Both','D-V1: loadLead path URL is /leads/teaas/:id','fix: useFocusEffect','1. check URL template','/leads/teaas/clxabc123','PASS','Automated','jest'],
    ['M07C-DV1b','Both','D-V1: same id produces same reload URL','fix: useFocusEffect','1. buildUrl(id) twice','both equal','PASS','Automated','jest'],
    ['M07C-DV2a','Both','D-V2: note cleared on modal reopen','fix: useEffect reset','1. simulate reopen','note = ""','PASS','Automated','jest'],
    ['M07C-DV2b','Both','D-V2: error cleared on modal reopen','fix: useEffect reset','1. simulate reopen','error = ""','PASS','Automated','jest'],
    ['M07C-DV5a','Both','D-V5: selectedStage syncs to new currentStage after D2 change','fix: useEffect sync','1. currentStage=WON, trigger sync','selectedStage=WON','PASS','Automated','jest'],
    ['M07C-DV5b','Both','D-V5: selectedStage starts as currentStage value','fix: useState init','1. currentStage=QUALIFIED','selectedStage=QUALIFIED','PASS','Automated','jest'],
    ['M07C-DV3a','Both','D-V3: TeaasData has no marginAmount field','fix: removed user','1. check marginAmount absent','undefined','PASS','Automated','jest'],
    ['M07C-DV3b','Both','D-V3: TeaasLeadListItem has no marginPerMonth field','fix: no admin fields','1. check marginPerMonth absent','undefined','PASS','Automated','jest'],

    // ── Manual: Hub activation ────────────────────────────────────────────────
    ['M07C-HUB-01','Android','TEaaS card shows live count in Leads hub','Auth as any role','1. Navigate to Leads hub','TEaaS card shows integer count or —','Not Run','Manual',''],
    ['M07C-HUB-02','iOS','TEaaS card shows live count in Leads hub','Auth as any role','1. Navigate to Leads hub','TEaaS card shows integer count or —','Not Run','Manual',''],
    ['M07C-HUB-03','Android','Tapping TEaaS card navigates to list screen','Auth, TEaaS card visible','1. Tap TEaaS card','List screen opens with TEaaS Leads header','Not Run','Manual',''],
    ['M07C-HUB-04','iOS','Tapping TEaaS card navigates to list screen','Auth, TEaaS card visible','1. Tap TEaaS card','List screen opens with TEaaS Leads header','Not Run','Manual',''],

    // ── Manual: List screen ───────────────────────────────────────────────────
    ['M07C-LST-01','Android','List loads and shows lead cards','Auth, TEaaS leads in DB','1. Open list screen','Cards show company name, stage, GCal, saving','Not Run','Manual',''],
    ['M07C-LST-02','iOS','List loads and shows lead cards','Auth, TEaaS leads in DB','1. Open list screen','Cards show company name, stage, GCal, saving','Not Run','Manual',''],
    ['M07C-LST-03','Android','Search filters by company name','Auth, list visible','1. Type company name in search, tap Go','Filtered results shown','Not Run','Manual',''],
    ['M07C-LST-04','iOS','Search filters by company name','Auth, list visible','1. Type company name in search, tap Go','Filtered results shown','Not Run','Manual',''],
    ['M07C-LST-05','Android','Stage filter chip filters list','Auth, list visible','1. Tap "Active" chip','List shows only WON leads, label is Active','Not Run','Manual',''],
    ['M07C-LST-06','iOS','Stage filter chip filters list','Auth, list visible','1. Tap "Active" chip','List shows only WON leads, label is Active','Not Run','Manual',''],
    ['M07C-LST-07','Android','Pagination loads more leads on scroll','Auth, >20 TEaaS leads','1. Scroll to end of list','Next page appended, no duplicate cards','Not Run','Manual',''],
    ['M07C-LST-08','iOS','Pagination loads more leads on scroll','Auth, >20 TEaaS leads','1. Scroll to end of list','Next page appended, no duplicate cards','Not Run','Manual',''],
    ['M07C-LST-09','Android','Pull-to-refresh reloads list','Auth, list visible','1. Pull to refresh','List refreshes with latest data','Not Run','Manual',''],
    ['M07C-LST-10','Both','Empty state shown when no leads','Auth, no TEaaS leads','1. Open list','Empty state with message shown','Not Run','Manual',''],
    ['M07C-LST-11','Both','D1: returning from detail preserves search+filter','Auth, list visible','1. Search "Acme", tap result, go back','Search "Acme" and filter still applied','Not Run','Manual',''],
    ['M07C-LST-12','Android','GCal chip shown on card when present','Auth, lead with equipment','1. View card','GCal chip with amber color shown','Not Run','Manual',''],
    ['M07C-LST-13','Both','Overdue follow-up shown in red in card footer','Auth, overdue follow-up exists','1. View card','Follow-up text shows in red','Not Run','Manual',''],

    // ── Manual: Detail screen ─────────────────────────────────────────────────
    ['M07C-DTL-01','Android','Detail screen loads from list tap','Auth, TEaaS lead exists','1. Tap a card in list','Detail screen shows all sections','Not Run','Manual',''],
    ['M07C-DTL-02','iOS','Detail screen loads from list tap','Auth, TEaaS lead exists','1. Tap a card in list','Detail screen shows all sections','Not Run','Manual',''],
    ['M07C-DTL-03','Both','D3: Header title shows company name','Auth, detail loaded','1. View detail header','Navigation bar title = company name','Not Run','Manual',''],
    ['M07C-DTL-04','Both','Score bar visible when score present','Auth, lead with calc','1. View header card','Score bar and score/100 label visible','Not Run','Manual',''],
    ['M07C-DTL-05','Both','TEaaS Data section shows equipment lines','Auth, lead with equipment','1. Scroll to TEaaS Data','Equipment type, capacity, hrs/day, dpm shown','Not Run','Manual',''],
    ['M07C-DTL-06','Both','TEaaS Data section shows Boiler steam capacity','Auth, Boiler equipment','1. View TEaaS Data','Shows "X kg/hr steam"','Not Run','Manual',''],
    ['M07C-DTL-07','Both','TEaaS Data section shows non-Boiler kcal','Auth, TFH equipment','1. View TEaaS Data','Shows "X kcal/hr"','Not Run','Manual',''],
    ['M07C-DTL-08','Both','Calculations section shows last 5 calcs','Auth, lead with calcs','1. Scroll to Calculations','Up to 5 calc cards with date/score/snapshot','Not Run','Manual',''],
    ['M07C-DTL-09','Both','Calculation snapshot shows GCal and saving','Auth, lead with calcs','1. View calc snapshot','gcalPerMonth and savingPerMonth shown formatted','Not Run','Manual',''],
    ['M07C-DTL-10','Both','Follow-ups section shows pending and done','Auth, lead with follow-ups','1. Scroll to Follow-ups','Pending (clock) and done (check) shown','Not Run','Manual',''],
    ['M07C-DTL-11','Both','Overdue follow-up highlighted in red','Auth, overdue follow-up','1. View follow-ups','Overdue item has red background and text','Not Run','Manual',''],
    ['M07C-DTL-12','Both','Notes section shows existing notes','Auth, lead with notes','1. Scroll to Notes','Notes with body, timestamp, visibility shown','Not Run','Manual',''],
    ['M07C-DTL-13','Both','Add Note opens modal','Auth, detail visible','1. Tap Add Note button','Modal with text input appears','Not Run','Manual',''],
    ['M07C-DTL-14','Both','Add Note submits successfully','Auth, note modal open','1. Type note, tap Add Note','Note saved, list refreshed via silent reload','Not Run','Manual',''],
    ['M07C-DTL-15','Both','Add Note — empty input shows validation error','Auth, note modal open','1. Tap Add Note without text','Validation error message shown','Not Run','Manual',''],
    ['M07C-DTL-16','Both','Activities section shows activity log','Auth, lead with activities','1. Scroll to Activities','Activity items with summary + timestamp shown','Not Run','Manual',''],
    ['M07C-DTL-17','Both','D4: Stage History shows fromStage → label','Auth, lead with history','1. Scroll to Stage History','fromStage → toStage shown with TEaaS labels','Not Run','Manual',''],
    ['M07C-DTL-18','Both','Stage History uses "Active" for WON stage','Auth, WON lead','1. View Stage History','WON entry labeled "Active"','Not Run','Manual',''],
    ['M07C-DTL-19','Both','Pull-to-refresh reloads detail','Auth, detail visible','1. Pull to refresh','Detail reloads with latest data','Not Run','Manual',''],

    // ── Manual: Stage change ───────────────────────────────────────────────────
    ['M07C-STG-01','Android','Change Stage button opens modal','Auth, detail visible','1. Tap Change Stage button','Stage modal opens with all 9 stages','Not Run','Manual',''],
    ['M07C-STG-02','iOS','Change Stage button opens modal','Auth, detail visible','1. Tap Change Stage button','Stage modal opens with all 9 stages','Not Run','Manual',''],
    ['M07C-STG-03','Both','WON stage labeled "Active" in modal','Auth, stage modal open','1. View stage list','WON row shows "Active"','Not Run','Manual',''],
    ['M07C-STG-04','Both','Selecting same stage and saving dismisses modal','Auth, stage modal open','1. Keep current stage, tap Save','Modal dismisses, no API call needed','Not Run','Manual',''],
    ['M07C-STG-05','Both','D2: Stage change uses returned detail directly','Auth, stage modal','1. Change to Qualified, Save','Detail updated immediately without 2nd fetch','Not Run','Manual',''],
    ['M07C-STG-06','Both','Stage change with note saves correctly','Auth, stage modal','1. Select LOST, add note, Save','Stage changes, note visible in notes section','Not Run','Manual',''],
    ['M07C-STG-07','Both','Mandatory note validation for LOST/WON if required','Auth, stage modal','1. Select LOST, leave note empty, tap Save','Error message shown if note required','Not Run','Manual',''],
  ];

  for (const r of rows) {
    const row = ws.addRow({
      id: r[0], platform: r[1], scenario: r[2], pre: r[3],
      steps: r[4], expected: r[5], actual: r[6], status: r[7], remarks: r[8],
    });
    row.eachCell(cell => {
      cell.alignment = { wrapText: true, vertical: 'top' };
    });
    const statusCell = row.getCell('status');
    if (r[7] === 'PASS') {
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
      statusCell.font = { color: { argb: 'FF065F46' }, bold: true };
    } else if (r[7] === 'Not Run') {
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } };
      statusCell.font = { color: { argb: 'FF6B7280' } };
    }
    row.height = 36;
  }

  ws.autoFilter = 'A1:I1';
  ws.views = [{ state: 'frozen', ySplit: 1 }];

  const outDir = path.join(__dirname, '..', 'docs', 'testing', 'mobile');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'M07C_TEaaS_Leads_Testing.xlsx');
  await wb.xlsx.writeFile(outPath);
  console.log(`Generated: ${outPath} (${rows.length} rows)`);
}

generate().catch(err => { console.error(err); process.exit(1); });
