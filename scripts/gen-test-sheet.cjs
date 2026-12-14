'use strict';
const path = require('path');
const ExcelJS = require('d:/CODEPLACED/grid/node_modules/exceljs');

async function generate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Grid V2 Mobile M01';
  wb.created = new Date();

  const ws = wb.addWorksheet('M01 Authentication');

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
    ['M01-A01','Both','Valid login','App not logged in; backend running','1. Call signIn(email, password) with valid admin credentials','user set, accessToken stored, isLoading=false, error empty','PASS','Automated','jest'],
    ['M01-A02','Both','Invalid login — wrong password (401)','App not logged in','1. signIn with wrong password','error set from backend; user=null; isLoading=false','PASS','Automated','jest'],
    ['M01-A03','Both','Network failure during login','Device offline','1. signIn while fetch throws network error','error=\'Network request failed\'; user=null; isLoading=false','PASS','Automated','jest'],
    ['M01-A04','Both','isLoading resets after failed login','App not logged in','1. signIn fails with thrown error','isLoading is false after the call','PASS','Automated','jest'],
    ['M01-A05','Both','Session restore with valid refresh token','Valid refresh token in SecureStore','1. Call restoreSession()','user and accessToken are set; new tokens written to SecureStore','PASS','Automated','jest'],
    ['M01-A06','Both','Session restore — no stored token','SecureStore empty','1. Call restoreSession()','user and accessToken remain null; isLoading=false','PASS','Automated','jest'],
    ['M01-A07','Both','Session restore — expired/invalid refresh token','Expired token in SecureStore','1. restoreSession() — backend returns 401','user=null; both SecureStore keys deleted; isLoading=false','PASS','Automated','jest'],
    ['M01-A08','Both','Session restore — network failure','Token stored; device offline','1. restoreSession() — fetch throws','user=null; both SecureStore keys deleted; isLoading=false','PASS','Automated','jest'],
    ['M01-A09','Both','Sign-out clears state and storage','User signed in','1. signOut()','user=null; accessToken=null; both keys deleted from SecureStore','PASS','Automated','jest'],
    ['M01-A10','Both','Sign-out still clears state when API fails','Server unreachable','1. signOut() — fetch throws','Local state and SecureStore keys are still cleared','PASS','Automated','jest'],
    ['M01-A11','Both','Sign-out skips API call when no access token','No accessToken in store','1. signOut()','fetch NOT called; SecureStore keys deleted','PASS','Automated','jest'],
    ['M01-A12','Both','clearError resets the error field','error is non-empty','1. clearError()','error becomes empty string','PASS','Automated','jest'],
    ['M01-A13','Both','Protected route — user null before sign-in','Fresh store state','1. Read store.user','user is null','PASS','Automated','jest'],
    ['M01-A14','Both','Protected route — user set after sign-in','Store at initial state','1. signIn with valid credentials','user is not null','PASS','Automated','jest'],
    ['M01-A15','Both','Protected route — user null after sign-out','User is signed in','1. signOut()','user is null','PASS','Automated','jest'],
    ['M01-M01','Android','Login screen renders correctly','Fresh install / logged out','1. Launch app\n2. Observe login screen','Brand mark, eyebrow, Sign in heading, Email & Password inputs, button visible; cream background','Not Run','Manual',''],
    ['M01-M02','Android','Sign in with valid credentials','Login screen; backend reachable','1. Enter admin@gridv2.com\n2. Enter Admin@2026##\n3. Tap Sign in','Spinner shown; navigates to Workspace; user name displayed','Not Run','Manual',''],
    ['M01-M03','Android','Sign in with wrong password','Login screen; backend reachable','1. Enter valid email\n2. Enter wrong password\n3. Tap Sign in','Error message shown; stays on login screen','Not Run','Manual',''],
    ['M01-M04','Android','Sign in disabled with empty email','Login screen','1. Leave email blank\n2. Enter password >= 8 chars','Sign in button is disabled (faded)','Not Run','Manual',''],
    ['M01-M05','Android','Sign in disabled with short password','Login screen','1. Enter valid email\n2. Enter pass12 (7 chars)','Sign in button remains disabled','Not Run','Manual',''],
    ['M01-M06','Android','Password visibility toggle','Login screen','1. Type password\n2. Tap Show\n3. Tap Hide','Toggles between plaintext and bullets','Not Run','Manual',''],
    ['M01-M07','Android','Network error on sign in','Login screen; Airplane mode','1. Enter valid credentials\n2. Tap Sign in','Network error message shown','Not Run','Manual',''],
    ['M01-M08','Android','Session restoration on restart','User previously signed in','1. Kill app\n2. Reopen','Loading spinner then Workspace — no login needed','Not Run','Manual',''],
    ['M01-M09','Android','Expired session on restart','Refresh token expired server-side','1. Kill app\n2. Reopen','Login screen shown; previous session not restored','Not Run','Manual',''],
    ['M01-M10','Android','Sign out navigates to login','User signed in on Workspace','1. Tap Sign out','Redirected to login screen; Workspace inaccessible','Not Run','Manual',''],
    ['M01-M11','Android','Protected route: direct navigation blocked','No valid token','1. Launch app without valid token','App renders login screen','Not Run','Manual',''],
    ['M01-M12','Android','Keyboard submit on Sign in','Login screen','1. Focus password\n2. Tap Go on keyboard','Keyboard dismisses; sign-in proceeds','Not Run','Manual',''],
    ['M01-M13','Android','Error clears when field edited','Login error shown','1. Tap email or password and type a char','Error message disappears','Not Run','Manual',''],
    ['M01-M14','iOS','Login screen renders correctly','Fresh install / logged out','1. Launch app\n2. Observe login screen','Brand mark, eyebrow, Sign in heading, inputs, button visible','Not Run','Manual',''],
    ['M01-M15','iOS','Sign in with valid credentials','Login screen; backend reachable','1. Enter admin@gridv2.com\n2. Enter Admin@2026##\n3. Tap Sign in','Navigates to Workspace; user name displayed','Not Run','Manual',''],
    ['M01-M16','iOS','Sign in with wrong password','Login screen','1. Enter admin@gridv2.com\n2. Enter wrongpass123\n3. Tap Sign in','Error message shown; stays on login screen','Not Run','Manual',''],
    ['M01-M17','iOS','Password toggle on iOS','Login screen','1. Type password\n2. Tap Show / Hide','Secure entry toggles without layout shift','Not Run','Manual',''],
    ['M01-M18','iOS','Session restoration on restart (iOS)','User previously signed in; app killed via app switcher','1. Kill from app switcher\n2. Reopen','Loading indicator then Workspace','Not Run','Manual',''],
    ['M01-M19','iOS','Expired session on restart (iOS)','Refresh token expired server-side','1. Kill app\n2. Reopen','Login screen shown','Not Run','Manual',''],
    ['M01-M20','iOS','Sign out navigates to login (iOS)','User signed in','1. Tap Sign out','Login screen; Workspace inaccessible','Not Run','Manual',''],
    ['M01-M21','iOS','KeyboardAvoidingView — form above keyboard','iPhone with home bar','1. Tap email field\n2. Keyboard slides up','Form scrolls so email/password remain visible','Not Run','Manual',''],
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

  const outPath = 'd:/CODEPLACED/grid/docs/testing/mobile/M01_Authentication_Testing.xlsx';
  await wb.xlsx.writeFile(outPath);
  console.log('Written:', outPath);
}

generate().catch(err => { console.error(err); process.exit(1); });
