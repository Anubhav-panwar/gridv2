// Rebuild the route inventory from the backend's checked-in controller catalog.
const fs = require('node:fs');
const path = require('node:path');
const catalog = require('../../backendnew/docs/Grid-Backend-API-Catalog.json');
const out = path.join(__dirname, '..', 'docs');
const connectedScreens = {
  'POST /api/v1/auth/login': 'Sign in', 'POST /api/v1/auth/logout': 'More / profile', 'GET /api/v1/auth/me': 'Session restoration',
  'GET /api/v1/today': 'Today', 'GET /api/v1/notifications': 'Notifications / header', 'POST /api/v1/notifications/{id}/read': 'Notifications',
  'GET /api/v1/employees/{id}/profile': 'My profile', 'GET /api/v1/search': 'Global search', 'GET /api/v1/masters/types': 'Masters',
  'GET /api/v1/masters/{masterType}': 'Masters', 'GET /api/v1/leads': 'Leads', 'GET /api/v1/leads/form-options': 'Leads', 'GET /api/v1/leads/summary': 'Leads',
};
const integrated = new Set(Object.keys(connectedScreens));
const cell = value => String(value ?? '—').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const nonMobile = endpoint => /\/health\/|\/webhooks\//.test(endpoint.path);
const inventory = ['# Backend API inventory', '', 'Generated from the checked-in backend catalog and cross-checked against 300 controller route decorators. Registration is not proof that a handler is complete. Catalog request/response and access descriptions are summaries, not a full field-level contract; inspect the controller, `common/input.ts`, dispatcher, workflow engine and access checks before integration.', '', 'Authentication is a cookie plus CSRF token except public login, password reset, health and provider webhooks. Lists normally return `{data, meta: {page, pageSize, total}}`; other JSON results normally return `{data}`. Errors are `{error, requestId}`. Individual download handlers may return files. See source for validation and permission details.', '', '| Module | Method | Path | Request / parameters | Catalog response | Catalog access |', '|---|---|---|---|---|---|'];
const matrix = ['# API integration matrix', '', 'Statuses are conservative. “UI implementation pending” includes endpoints whose mobile applicability or implementation still needs individual review. Connected calls are marked testing pending until their screen behavior has been checked end to end. Backend HTTP verification varies by endpoint. Counts cannot establish overall completion until each route is assessed for mobile applicability.', '', '| Module | Screen / feature | Method | Endpoint | Request | Response | Permission | Integration status | Testing status | Remarks |', '|---|---|---|---|---|---|---|---|---|---|'];
for (const e of catalog.endpoints) {
  const key = `${e.method} ${e.path}`;
  const status = integrated.has(key) ? 'Integrated, testing pending' : nonMobile(e) ? 'Not applicable to mobile' : 'UI implementation pending';
  const screen = connectedScreens[key] ?? (e.path.startsWith('/api/v1/auth/') ? 'Authentication' : 'Not individually mapped');
  inventory.push(`| ${[e.module,e.method,e.path,e.fields,e.response,e.access].map(cell).join(' | ')} |`);
  matrix.push(`| ${[e.module,screen,e.method,e.path,e.fields,e.response,e.access,status,integrated.has(key) ? 'Screen / device verification pending' : 'Not tested', 'Source and runtime review pending'].map(cell).join(' | ')} |`);
}
fs.writeFileSync(path.join(out, 'API_INVENTORY.md'), inventory.join('\n')+'\n');
fs.writeFileSync(path.join(out, 'API_INTEGRATION_MATRIX.md'), matrix.join('\n')+'\n');
console.log(`Documented ${catalog.endpoints.length} registered catalog routes; ${integrated.size} connected calls require mobile end-to-end testing.`);
