'use strict';
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');
const path = require('path');
const fs = require('fs');

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Grid V2 Mobile M07A';
  wb.created = new Date();

  const ws = wb.addWorksheet('M07A Industrial Leads');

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
    // ── Automated — STAGE_LABEL ──────────────────────────────────────────────
    ['M07A-C01','Both','STAGE_LABEL has 9 entries','utils loaded','1. Object.keys(STAGE_LABEL).length','equals 9','PASS','Automated','jest'],
    ['M07A-C02','Both','STAGE_LABEL.NEW → "New"','utils loaded','1. STAGE_LABEL.NEW','returns "New"','PASS','Automated','jest'],
    ['M07A-C03','Both','STAGE_LABEL.CONTACTED → "Contacted"','utils loaded','1. STAGE_LABEL.CONTACTED','returns "Contacted"','PASS','Automated','jest'],
    ['M07A-C04','Both','STAGE_LABEL.QUALIFIED → "Qualified"','utils loaded','1. STAGE_LABEL.QUALIFIED','returns "Qualified"','PASS','Automated','jest'],
    ['M07A-C05','Both','STAGE_LABEL.SITE_SURVEY → "Site Survey"','utils loaded','1. STAGE_LABEL.SITE_SURVEY','returns "Site Survey"','PASS','Automated','jest'],
    ['M07A-C06','Both','STAGE_LABEL.PROPOSAL_SENT → "Proposal Sent"','utils loaded','1. STAGE_LABEL.PROPOSAL_SENT','returns "Proposal Sent"','PASS','Automated','jest'],
    ['M07A-C07','Both','STAGE_LABEL.NEGOTIATION → "Negotiation"','utils loaded','1. STAGE_LABEL.NEGOTIATION','returns "Negotiation"','PASS','Automated','jest'],
    ['M07A-C08','Both','STAGE_LABEL.ON_HOLD → "On Hold"','utils loaded','1. STAGE_LABEL.ON_HOLD','returns "On Hold"','PASS','Automated','jest'],
    ['M07A-C09','Both','STAGE_LABEL.WON → "Won"','utils loaded','1. STAGE_LABEL.WON','returns "Won"','PASS','Automated','jest'],
    ['M07A-C10','Both','STAGE_LABEL.LOST → "Lost"','utils loaded','1. STAGE_LABEL.LOST','returns "Lost"','PASS','Automated','jest'],

    // ── Automated — stageLabel ───────────────────────────────────────────────
    ['M07A-C11','Both','stageLabel: returns mapped label for known stage','utils loaded','1. stageLabel("QUALIFIED")','returns "Qualified"','PASS','Automated','jest'],
    ['M07A-C12','Both','stageLabel: returns raw value for unknown stage','utils loaded','1. stageLabel("UNKNOWN_STAGE")','returns "UNKNOWN_STAGE"','PASS','Automated','jest'],

    // ── Automated — LEAD_STAGES ──────────────────────────────────────────────
    ['M07A-C13','Both','LEAD_STAGES contains 9 stages','types loaded','1. LEAD_STAGES.length','equals 9','PASS','Automated','jest'],
    ['M07A-C14','Both','LEAD_STAGES contains all standard stages','types loaded','1. check contains each stage','all 9 present','PASS','Automated','jest'],

    // ── Automated — stageBadgeStyle ──────────────────────────────────────────
    ['M07A-C15','Both','stageBadgeStyle: returns bg/text/border keys','utils loaded','1. stageBadgeStyle("NEW")','object with bg, text, border','PASS','Automated','jest'],
    ['M07A-C16','Both','stageBadgeStyle: WON has green-toned badge','utils loaded','1. stageBadgeStyle("WON").bg','contains "DCF"','PASS','Automated','jest'],
    ['M07A-C17','Both','stageBadgeStyle: LOST has red-toned badge','utils loaded','1. stageBadgeStyle("LOST").bg','contains "FEF2"','PASS','Automated','jest'],
    ['M07A-C18','Both','stageBadgeStyle: unknown stage returns neutral grey','utils loaded','1. stageBadgeStyle("WHATEVER").bg','equals "#F9FAFB"','PASS','Automated','jest'],

    // ── Automated — isActiveStage ────────────────────────────────────────────
    ['M07A-C19','Both','isActiveStage: NEW is active','utils loaded','1. isActiveStage("NEW")','returns true','PASS','Automated','jest'],
    ['M07A-C20','Both','isActiveStage: NEGOTIATION is active','utils loaded','1. isActiveStage("NEGOTIATION")','returns true','PASS','Automated','jest'],
    ['M07A-C21','Both','isActiveStage: WON is not active','utils loaded','1. isActiveStage("WON")','returns false','PASS','Automated','jest'],
    ['M07A-C22','Both','isActiveStage: LOST is not active','utils loaded','1. isActiveStage("LOST")','returns false','PASS','Automated','jest'],
    ['M07A-C23','Both','isActiveStage: ON_HOLD is not active','utils loaded','1. isActiveStage("ON_HOLD")','returns false','PASS','Automated','jest'],

    // ── Automated — priorityBadgeStyle / priorityLabel ───────────────────────
    ['M07A-C24','Both','priorityBadgeStyle: HIGH → red-toned','utils loaded','1. priorityBadgeStyle("HIGH").bg','contains "FEF2"','PASS','Automated','jest'],
    ['M07A-C25','Both','priorityBadgeStyle: MEDIUM → amber-toned','utils loaded','1. priorityBadgeStyle("MEDIUM").bg','contains "FFFB"','PASS','Automated','jest'],
    ['M07A-C26','Both','priorityBadgeStyle: LOW → grey','utils loaded','1. priorityBadgeStyle("LOW").bg','equals "#F3F4F6"','PASS','Automated','jest'],
    ['M07A-C27','Both','priorityBadgeStyle: null → grey','utils loaded','1. priorityBadgeStyle(null).bg','equals "#F3F4F6"','PASS','Automated','jest'],
    ['M07A-C28','Both','priorityLabel: HIGH → "High"','utils loaded','1. priorityLabel("HIGH")','returns "High"','PASS','Automated','jest'],
    ['M07A-C29','Both','priorityLabel: MEDIUM → "Medium"','utils loaded','1. priorityLabel("MEDIUM")','returns "Medium"','PASS','Automated','jest'],
    ['M07A-C30','Both','priorityLabel: LOW → "Low"','utils loaded','1. priorityLabel("LOW")','returns "Low"','PASS','Automated','jest'],
    ['M07A-C31','Both','priorityLabel: null → "—"','utils loaded','1. priorityLabel(null)','returns "—"','PASS','Automated','jest'],
    ['M07A-C32','Both','priorityLabel: unknown → "—"','utils loaded','1. priorityLabel("UNKNOWN")','returns "—"','PASS','Automated','jest'],

    // ── Automated — scoreBarColor ────────────────────────────────────────────
    ['M07A-C33','Both','scoreBarColor: null → grey','utils loaded','1. scoreBarColor(null)','returns "#D1D5DB"','PASS','Automated','jest'],
    ['M07A-C34','Both','scoreBarColor: 70+ → green','utils loaded','1. scoreBarColor(70)','returns "#16A34A"','PASS','Automated','jest'],
    ['M07A-C35','Both','scoreBarColor: 100 → green','utils loaded','1. scoreBarColor(100)','returns "#16A34A"','PASS','Automated','jest'],
    ['M07A-C36','Both','scoreBarColor: 45–69 → amber','utils loaded','1. scoreBarColor(45)','returns "#D97706"','PASS','Automated','jest'],
    ['M07A-C37','Both','scoreBarColor: 69 → amber','utils loaded','1. scoreBarColor(69)','returns "#D97706"','PASS','Automated','jest'],
    ['M07A-C38','Both','scoreBarColor: 0 → red','utils loaded','1. scoreBarColor(0)','returns "#DC2626"','PASS','Automated','jest'],
    ['M07A-C39','Both','scoreBarColor: 44 → red','utils loaded','1. scoreBarColor(44)','returns "#DC2626"','PASS','Automated','jest'],

    // ── Automated — formatSaving ─────────────────────────────────────────────
    ['M07A-C40','Both','formatSaving: null → "—"','utils loaded','1. formatSaving(null)','returns "—"','PASS','Automated','jest'],
    ['M07A-C41','Both','formatSaving: empty string → "—"','utils loaded','1. formatSaving("")','returns "—"','PASS','Automated','jest'],
    ['M07A-C42','Both','formatSaving: 0 → "—"','utils loaded','1. formatSaving(0)','returns "—"','PASS','Automated','jest'],
    ['M07A-C43','Both','formatSaving: 12345 → "₹ 12,345/mo"','utils loaded','1. formatSaving("12345")','returns "₹ 12,345/mo"','PASS','Automated','jest'],
    ['M07A-C44','Both','formatSaving: 123456 → "₹ 1.23 L/mo"','utils loaded','1. formatSaving("123456")','returns "₹ 1.23 L/mo"','PASS','Automated','jest'],
    ['M07A-C45','Both','formatSaving: numeric input works same as string','utils loaded','1. formatSaving(50000)','returns "₹ 50,000/mo"','PASS','Automated','jest'],
    ['M07A-C46','Both','formatSaving: Decimal string with decimals works','utils loaded','1. formatSaving("99999.9999")','returns "₹ 1,00,000/mo"','PASS','Automated','jest'],

    // ── Automated — formatKgMonth ────────────────────────────────────────────
    ['M07A-C47','Both','formatKgMonth: null → "—"','utils loaded','1. formatKgMonth(null)','returns "—"','PASS','Automated','jest'],
    ['M07A-C48','Both','formatKgMonth: 500 → "500 kg/mo"','utils loaded','1. formatKgMonth("500")','returns "500 kg/mo"','PASS','Automated','jest'],
    ['M07A-C49','Both','formatKgMonth: 1000 → "1.0 t/mo"','utils loaded','1. formatKgMonth("1000")','returns "1.0 t/mo"','PASS','Automated','jest'],
    ['M07A-C50','Both','formatKgMonth: 2500 → "2.5 t/mo"','utils loaded','1. formatKgMonth("2500")','returns "2.5 t/mo"','PASS','Automated','jest'],
    ['M07A-C51','Both','formatKgMonth: 0 → "—"','utils loaded','1. formatKgMonth(0)','returns "—"','PASS','Automated','jest'],

    // ── Automated — formatQty / formatDailyRange ─────────────────────────────
    ['M07A-C52','Both','formatQty: null → "—"','utils loaded','1. formatQty(null, null)','returns "—"','PASS','Automated','jest'],
    ['M07A-C53','Both','formatQty: integer with unit','utils loaded','1. formatQty("100", "kg")','returns "100 kg"','PASS','Automated','jest'],
    ['M07A-C54','Both','formatQty: decimal with unit','utils loaded','1. formatQty("100.50", "L")','returns "100.50 L"','PASS','Automated','jest'],
    ['M07A-C55','Both','formatQty: no unit omits unit','utils loaded','1. formatQty("200", null)','returns "200"','PASS','Automated','jest'],
    ['M07A-C56','Both','formatDailyRange: both null → "—"','utils loaded','1. formatDailyRange(null, null, null)','returns "—"','PASS','Automated','jest'],
    ['M07A-C57','Both','formatDailyRange: min == max shows single value','utils loaded','1. formatDailyRange("100", "100", "kg")','returns "100 kg/day"','PASS','Automated','jest'],
    ['M07A-C58','Both','formatDailyRange: different min/max shows range','utils loaded','1. formatDailyRange("50", "100", "kg")','returns "50 – 100 kg/day"','PASS','Automated','jest'],
    ['M07A-C59','Both','formatDailyRange: only max provided','utils loaded','1. formatDailyRange(null, "75", "L")','returns "75 L/day"','PASS','Automated','jest'],

    // ── Automated — followUpLabel / isOverdue ────────────────────────────────
    ['M07A-C60','Both','followUpLabel: completed shows "Done" prefix','utils loaded','1. followUpLabel(pastDate, completedAt)','starts with "Done"','PASS','Automated','jest'],
    ['M07A-C61','Both','followUpLabel: past due → "Overdue"','utils loaded','1. followUpLabel(pastDate, null)','returns "Overdue"','PASS','Automated','jest'],
    ['M07A-C62','Both','isOverdue: past dueAt no completedAt → true','utils loaded','1. isOverdue(pastDate, null)','returns true','PASS','Automated','jest'],
    ['M07A-C63','Both','isOverdue: future dueAt → false','utils loaded','1. isOverdue(futureDate, null)','returns false','PASS','Automated','jest'],
    ['M07A-C64','Both','isOverdue: past dueAt but completedAt → false','utils loaded','1. isOverdue(pastDate, completedAt)','returns false','PASS','Automated','jest'],

    // ── Automated — validateNoteBody ─────────────────────────────────────────
    ['M07A-C65','Both','validateNoteBody: empty → error','utils loaded','1. validateNoteBody("")','returns non-null','PASS','Automated','jest'],
    ['M07A-C66','Both','validateNoteBody: whitespace → error','utils loaded','1. validateNoteBody("   ")','returns non-null','PASS','Automated','jest'],
    ['M07A-C67','Both','validateNoteBody: 1 char → error','utils loaded','1. validateNoteBody("a")','returns non-null','PASS','Automated','jest'],
    ['M07A-C68','Both','validateNoteBody: 2 chars → valid','utils loaded','1. validateNoteBody("ab")','returns null','PASS','Automated','jest'],
    ['M07A-C69','Both','validateNoteBody: 10001 chars → error','utils loaded','1. validateNoteBody("a".repeat(10001))','returns non-null','PASS','Automated','jest'],
    ['M07A-C70','Both','validateNoteBody: 10000 chars → valid','utils loaded','1. validateNoteBody("a".repeat(10000))','returns null','PASS','Automated','jest'],
    ['M07A-C71','Both','validateNoteBody: normal note → valid','utils loaded','1. validateNoteBody("Visited site.")','returns null','PASS','Automated','jest'],

    // ── Automated — validateStageNote ───────────────────────────────────────
    ['M07A-C72','Both','validateStageNote: empty → null (optional)','utils loaded','1. validateStageNote("")','returns null','PASS','Automated','jest'],
    ['M07A-C73','Both','validateStageNote: whitespace → null (optional)','utils loaded','1. validateStageNote("   ")','returns null','PASS','Automated','jest'],
    ['M07A-C74','Both','validateStageNote: 2001 chars → error','utils loaded','1. validateStageNote("a".repeat(2001))','returns non-null','PASS','Automated','jest'],
    ['M07A-C75','Both','validateStageNote: 2000 chars → valid','utils loaded','1. validateStageNote("a".repeat(2000))','returns null','PASS','Automated','jest'],
    ['M07A-C76','Both','validateStageNote: normal text → valid','utils loaded','1. validateStageNote("Moving to survey.")','returns null','PASS','Automated','jest'],

    // ── Automated — STAGE_FILTER_OPTIONS ────────────────────────────────────
    ['M07A-C77','Both','STAGE_FILTER_OPTIONS has 10 entries','utils loaded','1. STAGE_FILTER_OPTIONS.length','equals 10','PASS','Automated','jest'],
    ['M07A-C78','Both','STAGE_FILTER_OPTIONS first entry is "All"','utils loaded','1. STAGE_FILTER_OPTIONS[0]','label="All", value=""','PASS','Automated','jest'],
    ['M07A-C79','Both','STAGE_FILTER_OPTIONS all values are valid stages or empty','utils loaded','1. check each value','all in LEAD_STAGES or ""','PASS','Automated','jest'],

    // ── Automated — formatDate ───────────────────────────────────────────────
    ['M07A-C80','Both','formatDate: contains year 2026','utils loaded','1. formatDate("2026-12-12T00:00:00Z")','contains "2026"','PASS','Automated','jest'],
    ['M07A-C81','Both','formatDate: contains "Dec"','utils loaded','1. formatDate("2026-12-12T00:00:00Z")','contains "Dec"','PASS','Automated','jest'],

    // ── Automated — API interaction and screen logic (D1–D4 regression + E-series) ──────
    ['M07A-E01','Both','buildListUrl: page 1 no filters','n/a','1. buildListUrl(1,20,"","")','"/leads/industrial?page=1&limit=20"','PASS','Automated','jest'],
    ['M07A-E02','Both','buildListUrl: page 2 appends correct number','n/a','1. buildListUrl(2,20,"","")','url contains "page=2"','PASS','Automated','jest'],
    ['M07A-E03','Both','buildListUrl: search query included','n/a','1. buildListUrl(1,20,"ABC Corp","")','url contains search param','PASS','Automated','jest'],
    ['M07A-E04','Both','buildListUrl: stage filter included','n/a','1. buildListUrl(1,20,"","CONTACTED")','url contains "stage=CONTACTED"','PASS','Automated','jest'],
    ['M07A-E05','Both','buildListUrl: search + stage combined','n/a','1. buildListUrl(1,20,"ABC","QUALIFIED")','url contains both params','PASS','Automated','jest'],
    ['M07A-E06','Both','buildListUrl: whitespace search omitted','n/a','1. buildListUrl(1,20,"   ","")','url does NOT contain "search"','PASS','Automated','jest'],
    ['M07A-E07','Both','buildListUrl: empty stage omitted','n/a','1. buildListUrl(1,20,"","")','url does NOT contain "stage"','PASS','Automated','jest'],
    ['M07A-E08','Both','buildListUrl: search is trimmed','n/a','1. buildListUrl(1,20,"  Acme  ","")','url contains "search=Acme" (no leading space)','PASS','Automated','jest'],
    ['M07A-E09','Both','buildListUrl: limit uses PAGE_SIZE=20','n/a','1. buildListUrl(1,20,"","")','url contains "limit=20"','PASS','Automated','jest'],
    ['M07A-E10','Both','buildStageChangeBody: stage-only omits note key','n/a','1. buildStageChangeBody("CONTACTED","")','{ stage:"CONTACTED" }, no note key','PASS','Automated','jest'],
    ['M07A-E11','Both','buildStageChangeBody: whitespace note omitted','n/a','1. buildStageChangeBody("QUALIFIED","   ")','no note key in payload','PASS','Automated','jest'],
    ['M07A-E12','Both','buildStageChangeBody: non-empty note included trimmed','n/a','1. buildStageChangeBody("PROPOSAL_SENT","  Moving  ")','note value trimmed','PASS','Automated','jest'],
    ['M07A-E13','Both','buildStageChangeBody: stage value UPPER_SNAKE_CASE verbatim','n/a','1. buildStageChangeBody("NEGOTIATION","")','stage="NEGOTIATION"','PASS','Automated','jest'],
    ['M07A-E14','Both','buildStageChangeBody: WON stage accepted','n/a','1. buildStageChangeBody("WON","Closed the deal")','stage="WON"; note present','PASS','Automated','jest'],
    ['M07A-E15','Both','buildStageChangeBody: LOST stage with note','n/a','1. buildStageChangeBody("LOST","reason")','stage="LOST"; note present','PASS','Automated','jest'],
    ['M07A-E16','Both','buildAddNoteBody: body is trimmed','n/a','1. buildAddNoteBody("  text  ")','{ body:"text" }','PASS','Automated','jest'],
    ['M07A-E17','Both','buildAddNoteBody: no visibility field (server defaults TEAM)','n/a','1. buildAddNoteBody("note")','no visibility key','PASS','Automated','jest'],
    ['M07A-E18','Both','buildAddNoteBody: JSON-serialisable','n/a','1. JSON.stringify(buildAddNoteBody("Note"))','no throw; body preserved','PASS','Automated','jest'],
    ['M07A-E19','Both','formatSavingYear: null → "—"','n/a','1. formatSaving(null).replace("/mo","/yr")','returns "—"','PASS','Automated','jest'],
    ['M07A-E20','Both','formatSavingYear: 0 → "—"','n/a','1. formatSaving("0").replace(...)','returns "—"','PASS','Automated','jest'],
    ['M07A-E21','Both','formatSavingYear: sub-lakh uses /yr suffix','n/a','1. formatSavingYear("50000")','contains "/yr" not "/mo"','PASS','Automated','jest'],
    ['M07A-E22','Both','formatSavingYear: lakh value uses L/yr suffix','n/a','1. formatSavingYear("250000")','contains "L/yr"','PASS','Automated','jest'],
    ['M07A-E23','Both','formatSavingYear: 12L yearly → "₹ 12.00 L/yr"','n/a','1. formatSavingYear("1200000")','equals "₹ 12.00 L/yr"','PASS','Automated','jest'],
    ['M07A-E24','Both','formatSavingYear: NaN string → "—"','n/a','1. formatSavingYear("not-a-number")','returns "—"','PASS','Automated','jest'],
    ['M07A-E25','Both','followUpLabel: 30 hrs future → "Due tomorrow"','n/a','1. followUpLabel(+30h, null)','returns "Due tomorrow"','PASS','Automated','jest'],
    ['M07A-E26','Both','followUpLabel: 1 hr future → "Due today"','n/a','1. followUpLabel(+1h, null)','returns "Due today"','PASS','Automated','jest'],
    ['M07A-E27','Both','followUpLabel: 3 days future → formatted date','n/a','1. followUpLabel(+3d, null)','returns date string (not Overdue/today/tomorrow)','PASS','Automated','jest'],
    ['M07A-E28','Both','followUpLabel: completedAt set → "Done ..." regardless of dueAt','n/a','1. followUpLabel(pastDate, futureDate)','starts with "Done"','PASS','Automated','jest'],
    ['M07A-E29','Both','followUpLabel: 10 min ago → "Overdue"','n/a','1. followUpLabel(-10min, null)','returns "Overdue"','PASS','Automated','jest'],
    ['M07A-E33','Both','staleReqGuard: first request is latest','n/a','1. guard.next(); guard.isLatest(id)','true','PASS','Automated','jest'],
    ['M07A-E34','Both','staleReqGuard: second request supersedes first','n/a','1. next(); id2=next(); isLatest(id1)','false','PASS','Automated','jest'],
    ['M07A-E35','Both','staleReqGuard: latest request wins','n/a','1. next(); id2=next(); isLatest(id2)','true','PASS','Automated','jest'],
    ['M07A-E36','Both','staleReqGuard: cancel invalidates current','n/a','1. next(); cancel(); isLatest(id)','false','PASS','Automated','jest'],
    ['M07A-E37','Both','staleReqGuard: monotonically increasing ids','n/a','1. next(); next(); next()','ids strictly increasing','PASS','Automated','jest'],
    ['M07A-E39','Both','hasMorePages: 0 of 0 → false','n/a','1. hasMorePages(0,0)','false','PASS','Automated','jest'],
    ['M07A-E40','Both','hasMorePages: 20 of 21 → true','n/a','1. hasMorePages(20,21)','true','PASS','Automated','jest'],
    ['M07A-E41','Both','hasMorePages: 20 of 20 → false (no more)','n/a','1. hasMorePages(20,20)','false','PASS','Automated','jest'],
    ['M07A-E42','Both','hasMorePages: 0 of 5 → true','n/a','1. hasMorePages(0,5)','true','PASS','Automated','jest'],
    ['M07A-E43','Both','hasMorePages: over-fetch → false','n/a','1. hasMorePages(100,99)','false','PASS','Automated','jest'],
    ['M07A-E44','Both','Stage picker: 8 stages offered when current is NEW','n/a','1. LEAD_STAGES.filter(s=>s!=="NEW")','length 8','PASS','Automated','jest'],
    ['M07A-E45','Both','Stage picker: current stage excluded from options','n/a','1. LEAD_STAGES.filter(s=>s!=="QUALIFIED")','does not contain "QUALIFIED"','PASS','Automated','jest'],
    ['M07A-E46','Both','Stage picker: all other stages present','n/a','1. filter WON; check remaining 8','all 8 present','PASS','Automated','jest'],
    ['M07A-E47','Both','Stage picker: stage labels all distinct','n/a','1. map to stageLabel; Set size','equals LEAD_STAGES.length','PASS','Automated','jest'],
    ['M07A-E51','Both','ListResponse wrapper has required keys','n/a','1. mock IndustrialLeadListResponse','has data, total, page, limit','PASS','Automated','jest'],
    ['M07A-E52','Both','ListResponse.data is an array','n/a','1. Array.isArray(resp.data)','true','PASS','Automated','jest'],
    ['M07A-E53','Both','Empty data + total 0 → no more pages','n/a','1. hasMorePages(0, 0)','false','PASS','Automated','jest'],
    ['M07A-E54','Both','Page 1 total 45 → more pages exist','n/a','1. hasMorePages(20, 45)','true','PASS','Automated','jest'],
    ['M07A-E55','Both','validateNoteBody: whitespace → error (API MinLength(1))','n/a','1. validateNoteBody("   ")','non-null error','PASS','Automated','jest'],
    ['M07A-E56','Both','validateNoteBody: 1 char → error (mobile ≥2 chars)','n/a','1. validateNoteBody("a")','non-null error','PASS','Automated','jest'],
    ['M07A-E57','Both','validateNoteBody: 10000 chars → valid (MaxLength(10000))','n/a','1. validateNoteBody("a"×10000)','null','PASS','Automated','jest'],
    ['M07A-E58','Both','validateNoteBody: 10001 chars → error (over MaxLength)','n/a','1. validateNoteBody("a"×10001)','non-null error','PASS','Automated','jest'],
    ['M07A-E59','Both','validateStageNote: empty → null (optional field)','n/a','1. validateStageNote("")','null','PASS','Automated','jest'],
    ['M07A-E60','Both','validateStageNote: 2000 chars → valid (MaxLength(2000))','n/a','1. validateStageNote("a"×2000)','null','PASS','Automated','jest'],
    ['M07A-E61','Both','validateStageNote: 2001 chars → error (over MaxLength)','n/a','1. validateStageNote("a"×2001)','non-null error','PASS','Automated','jest'],
    ['M07A-E62','Both','STAGE_FILTER_OPTIONS covers all LeadStage enum values','n/a','1. check every LEAD_STAGES value present','all present','PASS','Automated','jest'],
    ['M07A-E63','Both','STAGE_FILTER_OPTIONS no duplicate values','n/a','1. Set(values).size === values.length','true','PASS','Automated','jest'],
    ['M07A-E64','Both','STAGE_FILTER_OPTIONS stage values are UPPER_SNAKE_CASE','n/a','1. /^[A-Z_]+$/.test(each stage value)','all match','PASS','Automated','jest'],
    ['M07A-E65','Both','STAGE_FILTER_OPTIONS "All" has empty string value','n/a','1. STAGE_FILTER_OPTIONS[0].value','equals ""','PASS','Automated','jest'],

    // ── Manual — Android ────────────────────────────────────────────────────
    ['M07A-M01','Android','Leads tab navigates to hub screen','App installed; signed in','1. Tap "Leads" tab','Hub screen shown with Industrial / Retail (M07B) / TEaaS (M07C) cards','Not Run','Manual',''],
    ['M07A-M02','Android','Industrial Leads card shows live count','Leads hub open; Industrial leads exist','1. View hub screen','Industrial Leads card shows total count from API','Not Run','Manual',''],
    ['M07A-M03','Android','Retail and TEaaS cards show "M07B"/"M07C" stub badges','Leads hub open','1. View hub screen','Retail shows "M07B" badge; TEaaS shows "M07C" badge; not tappable','Not Run','Manual',''],
    ['M07A-M04','Android','Tapping Industrial Leads card navigates to list screen','Leads hub open','1. Tap Industrial Leads card','Navigates to Industrial Leads list with header "Industrial Leads"','Not Run','Manual',''],
    ['M07A-M05','Android','Industrial Leads list shows paginated results','At least 1 industrial lead exists','1. Open Industrial Leads list','Lead cards shown; each card has company name, city/state, stage badge','Not Run','Manual',''],
    ['M07A-M06','Android','Industrial Leads list search filters by company name','Multiple leads exist','1. Enter company name in search bar\n2. Tap Go','Results filtered to matching companies only','Not Run','Manual',''],
    ['M07A-M07','Android','Industrial Leads list stage filter chips filter results','Leads in multiple stages exist','1. Tap a stage chip (e.g. "Qualified")','List reloads showing only leads in that stage','Not Run','Manual',''],
    ['M07A-M08','Android','Clearing stage filter to "All" shows all leads','Stage filter active','1. Tap "All" chip','All leads shown regardless of stage','Not Run','Manual',''],
    ['M07A-M09','Android','Lead list card shows priority badge and saving/month','Lead with calculation exists','1. View a lead card','Priority badge (High/Medium/Low) and saving/month chip visible if available','Not Run','Manual',''],
    ['M07A-M10','Android','Lead list card shows overdue follow-up in red','Lead with overdue follow-up','1. View lead card','Follow-up label shown in red with "Overdue" text','Not Run','Manual',''],
    ['M07A-M11','Android','Pagination loads next page on scroll to bottom','More than 20 leads exist','1. Scroll list to bottom','Next page loads and appends leads without refreshing existing','Not Run','Manual',''],
    ['M07A-M12','Android','Pull-to-refresh reloads the lead list','List loaded','1. Pull down on list','List reloads from page 1 with latest data','Not Run','Manual',''],
    ['M07A-M13','Android','Empty state shown when no leads match search','Search with no results','1. Enter gibberish in search\n2. Tap Go','Empty state: "No leads found · Try clearing the search or filter."','Not Run','Manual',''],
    ['M07A-M14','Android','Tapping a lead card navigates to detail screen','Lead list loaded','1. Tap a lead card','Detail screen opens; header title = company name (dynamic, D3 fix)','Not Run','Manual',''],
    ['M07A-M15','Android','Detail screen hero card shows company, stage, priority, score','Lead with calculation','1. Open lead detail','Hero card shows: company name, city/state, stage badge, priority badge, score bar','Not Run','Manual',''],
    ['M07A-M16','Android','Detail screen shows saving/month and LPG/month metrics','Lead with active calculation','1. Open lead detail','Key metrics: saving/month and LPG/month displayed below score bar','Not Run','Manual',''],
    ['M07A-M17','Android','Detail overview section shows owner, source, GSTIN, PAN etc.','Lead with these fields set','1. Open detail → scroll to Overview','Shows populated fields; empty fields hidden','Not Run','Manual',''],
    ['M07A-M18','Android','Detail contacts section lists all contacts with primary badge','Lead with contacts','1. Open detail → scroll to Contacts','Each contact shows name, designation, phone, email; primary has badge','Not Run','Manual',''],
    ['M07A-M19','Android','Detail Fuel & Equipment section shows consumption data','Lead with industrial data','1. Open detail → scroll to Fuel & Equipment','Shows plant type, fuel, daily range, monthly qty, working days, fuel price','Not Run','Manual',''],
    ['M07A-M20','Android','Detail Estimation section shows calculations','Lead with calculation','1. Open detail → scroll to Estimation','Shows saving/month, LPG/month, saving/year, CO2 saved, calculation date','Not Run','Manual',''],
    ['M07A-M21','Android','Detail Follow-ups section shows pending follow-ups','Lead with pending follow-ups','1. Open detail → scroll to Follow-ups','Each follow-up shows due date and description; overdue in red','Not Run','Manual',''],
    ['M07A-M22','Android','Detail Stage History shows fromStage → toStage progression','Lead with stage history (≥2 changes)','1. Open detail → scroll to Stage Progress','Each entry shows "PREV STAGE →" label above destination badge + date (D4 fix)','Not Run','Manual',''],
    ['M07A-M23','Android','Detail Notes section shows existing notes with timestamps','Lead with notes','1. Open detail → scroll to Notes','Notes listed newest first; each shows body text and timestamp','Not Run','Manual',''],
    ['M07A-M24','Android','Add Note button opens note modal','Detail screen open','1. Tap "Add" in Notes section','Modal slides up with text area and "Add Note" button','Not Run','Manual',''],
    ['M07A-M25','Android','Add Note validates empty note','Note modal open','1. Leave note empty\n2. Tap "Add Note"','Error: "Note body is required."','Not Run','Manual',''],
    ['M07A-M26','Android','Add Note submits successfully and refreshes detail','Note modal open; valid text entered','1. Enter note text\n2. Tap "Add Note"','Note added; modal closes; detail reloads showing new note','Not Run','Manual',''],
    ['M07A-M27','Android','Change Stage button visible for MEMBER/MANAGER/ADMIN on active leads','Signed in as MEMBER; lead not LOST','1. View detail hero card','"Change Stage" button visible','Not Run','Manual',''],
    ['M07A-M28','Android','Change Stage button NOT visible on LOST lead','Lead is LOST','1. View detail hero card','No "Change Stage" button','Not Run','Manual',''],
    ['M07A-M29','Android','Change Stage modal lists all stages except current','Lead in QUALIFIED stage','1. Tap "Change Stage"','Modal lists 8 stages (all except QUALIFIED); QUALIFIED not shown','Not Run','Manual',''],
    ['M07A-M30','Android','Stage change without note submits successfully','Stage modal open; stage selected','1. Select new stage\n2. Tap "Change Stage" (no note)','Stage updated; modal closes; detail hero updates to new stage','Not Run','Manual',''],
    ['M07A-M31','Android','Stage change with note creates note in Notes section','Stage modal open','1. Select new stage\n2. Enter note text\n3. Tap "Change Stage"','Stage updated; note appears in Notes section after reload','Not Run','Manual',''],
    ['M07A-M32','Android','Detail pull-to-refresh reloads all sections','Detail screen open','1. Pull down on detail screen','All sections refresh with latest data from API','Not Run','Manual',''],
    ['M07A-M33','Android','Activity section shows lead activity timeline','Lead with activities','1. Open detail → scroll to Activity','Activities listed newest first with summary and timestamp','Not Run','Manual',''],
    ['M07A-M34','Android','"Show more notes" expands to all notes','Lead with more than 5 notes','1. Open detail → Notes section','Initially shows 5 notes; "Show X more notes" button expands all','Not Run','Manual',''],
    ['M07A-M35','Android','Error state shown on initial load failure','Offline / server down','1. Disable network\n2. Open Industrial Leads list','Shows error screen with Retry button','Not Run','Manual',''],
    // Manual — iOS
    ['M07A-M36','iOS','Leads hub renders correctly on iOS','Signed in; iOS device','1. Open Leads tab','Hub screen shows all 3 lead type cards; Industrial count loads','Not Run','Manual',''],
    ['M07A-M37','iOS','Back navigation from list to hub on iOS','List screen open','1. Tap iOS back button (top-left)','Returns to hub screen; Leads stack history correct','Not Run','Manual',''],
    ['M07A-M38','iOS','Back navigation from detail to list on iOS','Detail screen open','1. Tap iOS back button','Returns to list screen','Not Run','Manual',''],
    ['M07A-M39','iOS','Add Note modal uses pageSheet on iOS','Detail screen open','1. Tap Add in Notes section','Modal slides up as iOS page sheet','Not Run','Manual',''],
    ['M07A-M40','iOS','Stage Change modal uses pageSheet on iOS','Detail screen open','1. Tap Change Stage','Modal slides up as iOS page sheet; stage picker scrollable','Not Run','Manual',''],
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

  ws.autoFilter = { from: 'A1', to: 'I1' };
  ws.views = [{ state: 'frozen', ySplit: 1 }];

  const outDir = path.join(__dirname, '..', 'docs', 'testing');
  if (!require('fs').existsSync(outDir)) require('fs').mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'M07A_Industrial_Leads_Testing.xlsx');
  await wb.xlsx.writeFile(outPath);
  console.log('Written:', outPath);
}

generate().catch(err => { console.error(err); process.exit(1); });
