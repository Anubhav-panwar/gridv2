/**
 * Mock API request handlers for UI Preview Mode.
 * Routes API path patterns to typed mock data.
 * Never used in production builds.
 */

import {
  MOCK_TODAY,
  MOCK_TASKS_LIST,
  MOCK_TASK_DETAIL,
  MOCK_FOLLOWUPS,
  MOCK_INDUSTRIAL_LIST,
  MOCK_INDUSTRIAL_DETAIL,
  MOCK_RETAIL_LIST,
  MOCK_RETAIL_DETAIL,
  MOCK_TEAAS_LIST,
  MOCK_LEADS_HUB,
  MOCK_USERS_LIST,
  MOCK_PLANT_TYPES,
  MOCK_FUELS,
  MOCK_EQUIPMENT,
  MOCK_ATTENDANCE,
  MOCK_FIELD_SESSION,
  MOCK_PLANNED_VISITS,
  MOCK_SITE_VISITS,
} from './data';

// Mutable local state for preview mode (simulate create/edit/update)
let _tasks = { ...MOCK_TASKS_LIST };
let _industrialLeads = { ...MOCK_INDUSTRIAL_LIST };
let _retailLeads = { ...MOCK_RETAIL_LIST };
let _teaasLeads = { ...MOCK_TEAAS_LIST };
let _followups = { ...MOCK_FOLLOWUPS };

/** Reset all mutable mock state to initial values. */
export function resetMockState(): void {
  _tasks = { ...MOCK_TASKS_LIST };
  _industrialLeads = { ...MOCK_INDUSTRIAL_LIST };
  _retailLeads = { ...MOCK_RETAIL_LIST };
  _teaasLeads = { ...MOCK_TEAAS_LIST };
  _followups = { ...MOCK_FOLLOWUPS };
}

function delay(ms = 300): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function notFound(path: string): never {
  throw new Error(`[Preview] No mock handler for: ${path}`);
}

/**
 * Handles all API requests in preview mode.
 * Returns typed mock data with a simulated network delay.
 */
export async function mockRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  await delay();

  const method = (options.method ?? 'GET').toUpperCase();

  // ── Today ─────────────────────────────────────────────────────────────────
  if (path === '/today') {
    return MOCK_TODAY as unknown as T;
  }

  // ── Tasks ─────────────────────────────────────────────────────────────────
  if (path === '/tasks' && method === 'GET') {
    return _tasks as unknown as T;
  }
  if (path.startsWith('/tasks/') && method === 'GET') {
    const id = path.split('/')[2];
    const task = _tasks.data.find(t => t.id === id) ?? MOCK_TASK_DETAIL;
    return { ...MOCK_TASK_DETAIL, ...task } as unknown as T;
  }
  if (path === '/tasks' && method === 'POST') {
    const body = options.body ? JSON.parse(options.body as string) : {};
    const newTask = {
      id: `task_${Date.now()}`,
      title: (body.title as string) ?? 'New Task',
      description: (body.description as string | null) ?? null,
      status: 'OPEN' as const,
      statusLabel: 'Open',
      priority: ((body.priority as string) ?? 'NORMAL') as 'HIGH' | 'NORMAL' | 'LOW',
      dueAt: (body.dueAt as string | null) ?? null,
      createdBy: 'mock_preview',
      leadId: null as string | null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lead: null as null,
      assignments: [] as Array<{ userId: string; user: { id: string; displayName: string } }>,
      _count: { comments: 0, attachments: 0 },
      followUp: null as null,
    };
    _tasks = { ..._tasks, data: [newTask, ..._tasks.data], total: _tasks.total + 1 };
    return { ...MOCK_TASK_DETAIL, ...newTask } as unknown as T;
  }
  if (path.startsWith('/tasks/') && (method === 'PATCH' || method === 'PUT')) {
    const id = path.split('/')[2];
    const body = options.body ? JSON.parse(options.body as string) : {};
    _tasks = {
      ..._tasks,
      data: _tasks.data.map(t => t.id === id ? { ...t, ...body, updatedAt: new Date().toISOString() } : t),
    };
    return { ...MOCK_TASK_DETAIL, ...body } as unknown as T;
  }
  if (path.match(/\/tasks\/[\w]+\/comments/) && method === 'GET') {
    return { data: [], total: 0, page: 1, limit: 20 } as unknown as T;
  }
  if (path.match(/\/tasks\/[\w]+\/comments/) && method === 'POST') {
    return { id: `comment_${Date.now()}`, body: '', createdAt: new Date().toISOString(), author: { id: 'preview', displayName: 'Preview User' } } as unknown as T;
  }

  // ── Follow-ups ────────────────────────────────────────────────────────────
  if (path === '/follow-ups' || path.startsWith('/follow-ups?')) {
    return _followups as unknown as T;
  }
  if (path.match(/\/follow-ups\/[\w]+\/complete/)) {
    const id = path.split('/')[2];
    _followups = {
      ..._followups,
      data: _followups.data.map(f =>
        f.id === id ? { ...f, completedAt: new Date().toISOString() } : f,
      ),
    };
    return { success: true } as unknown as T;
  }

  // ── Industrial Leads ──────────────────────────────────────────────────────
  if (path === '/leads/industrial' && method === 'GET') {
    return _industrialLeads as unknown as T;
  }
  if (path.match(/^\/leads\/industrial\/[\w]+$/) && method === 'GET') {
    return MOCK_INDUSTRIAL_DETAIL as unknown as T;
  }
  if (path === '/leads/industrial' && method === 'POST') {
    const body = options.body ? JSON.parse(options.body as string) : {};
    const newLead = {
      id: `ind_${Date.now()}`,
      companyName: body.companyName ?? 'New Lead',
      city: body.city ?? null,
      state: body.state ?? null,
      stage: 'NEW' as const,
      stageLabel: 'New',
      source: (body.source as string | null) ?? null,
      owner: { id: MOCK_USERS_LIST[2]!.id, displayName: MOCK_USERS_LIST[2]!.displayName },
      primaryContact: null as null,
      plantType: null as null,
      fuelName: null as null,
      savingPerMonth: null as null,
      score: null as null,
      priority: null as null,
      followUpDue: null as null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    _industrialLeads = { ..._industrialLeads, data: [newLead as unknown as typeof _industrialLeads.data[number], ..._industrialLeads.data], total: _industrialLeads.total + 1 };
    return { ...MOCK_INDUSTRIAL_DETAIL, ...newLead } as unknown as T;
  }
  if (path.match(/^\/leads\/industrial\/[\w]+$/) && method === 'PATCH') {
    return MOCK_INDUSTRIAL_DETAIL as unknown as T;
  }
  if (path.match(/\/leads\/industrial\/[\w]+\/stage/) && method === 'POST') {
    return MOCK_INDUSTRIAL_DETAIL as unknown as T;
  }
  if (path.match(/\/leads\/industrial\/[\w]+\/notes/) && method === 'POST') {
    return { id: `note_${Date.now()}`, body: '', visibility: 'TEAM', createdAt: new Date().toISOString() } as unknown as T;
  }
  if (path.match(/\/leads\/industrial\/[\w]+\/notes/) && method === 'GET') {
    return MOCK_INDUSTRIAL_DETAIL.notes as unknown as T;
  }
  if (path.match(/\/leads\/industrial\/[\w]+\/activities/)) {
    return MOCK_INDUSTRIAL_DETAIL.activities as unknown as T;
  }

  // ── Retail Leads ──────────────────────────────────────────────────────────
  if (path === '/leads/retail' && method === 'GET') {
    return _retailLeads as unknown as T;
  }
  if (path.match(/^\/leads\/retail\/[\w]+$/) && method === 'GET') {
    return MOCK_RETAIL_DETAIL as unknown as T;
  }
  if (path === '/leads/retail' && method === 'POST') {
    const body = options.body ? JSON.parse(options.body as string) : {};
    const newLead = {
      id: `ret_${Date.now()}`,
      companyName: body.companyName ?? 'New Retail Lead',
      city: body.city ?? null,
      state: body.state ?? null,
      stage: 'NEW' as const,
      stageLabel: 'New',
      source: (body.source as string | null) ?? null,
      owner: { id: MOCK_USERS_LIST[2]!.id, displayName: MOCK_USERS_LIST[2]!.displayName },
      primaryContact: null as null,
      businessType: (body.businessType as string | null) ?? null,
      vendorName: (body.vendorName as string | null) ?? null,
      cylindersPerMonth: null as null,
      dealValuePerYear: null as null,
      score: null as null,
      priority: null as null,
      marginPerMonth: null as null,
      followUpDue: null as null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    _retailLeads = { ..._retailLeads, data: [newLead as unknown as typeof _retailLeads.data[number], ..._retailLeads.data], total: _retailLeads.total + 1 };
    return { ...MOCK_RETAIL_DETAIL, ...newLead } as unknown as T;
  }
  if (path.match(/^\/leads\/retail\/[\w]+$/) && method === 'PATCH') {
    return MOCK_RETAIL_DETAIL as unknown as T;
  }
  if (path.match(/\/leads\/retail\/[\w]+\/stage/) && method === 'POST') {
    return MOCK_RETAIL_DETAIL as unknown as T;
  }
  if (path.match(/\/leads\/retail\/[\w]+\/notes/) && method === 'POST') {
    return { id: `note_${Date.now()}`, body: '', visibility: 'TEAM', createdAt: new Date().toISOString() } as unknown as T;
  }
  if (path.match(/\/leads\/retail\/[\w]+\/notes/) && method === 'GET') {
    return MOCK_RETAIL_DETAIL.notes as unknown as T;
  }
  if (path.match(/\/leads\/retail\/[\w]+\/activities/)) {
    return MOCK_RETAIL_DETAIL.activities as unknown as T;
  }
  if (path.match(/\/leads\/retail\/[\w]+\/calculate/) && method === 'POST') {
    return MOCK_RETAIL_DETAIL.calculations[0] as unknown as T;
  }

  // ── TEaaS Leads ───────────────────────────────────────────────────────────
  if (path === '/leads/teaas' && method === 'GET') {
    return _teaasLeads as unknown as T;
  }
  if (path.match(/^\/leads\/teaas\/[\w]+$/) && method === 'GET') {
    return MOCK_TEAAS_LIST.data[0] as unknown as T;
  }
  if (path === '/leads/teaas' && method === 'POST') {
    return MOCK_TEAAS_LIST.data[0] as unknown as T;
  }

  // ── Leads Hub ─────────────────────────────────────────────────────────────
  if (path === '/leads/counts' || path === '/leads/hub') {
    return MOCK_LEADS_HUB as unknown as T;
  }

  // ── Master data ───────────────────────────────────────────────────────────
  if (path === '/masters/plant-types' || path.startsWith('/masters/plant-types')) {
    return MOCK_PLANT_TYPES as unknown as T;
  }
  if (path === '/masters/fuels' || path.startsWith('/masters/fuels')) {
    return MOCK_FUELS as unknown as T;
  }
  if (path.startsWith('/masters/equipment') || path.startsWith('/masters/plant-types/')) {
    return MOCK_EQUIPMENT as unknown as T;
  }

  // ── Users ─────────────────────────────────────────────────────────────────
  if (path.startsWith('/users') && method === 'GET') {
    return { data: MOCK_USERS_LIST, total: MOCK_USERS_LIST.length } as unknown as T;
  }

  // ── Auth ──────────────────────────────────────────────────────────────────
  if (path === '/auth/logout') {
    return { success: true } as unknown as T;
  }
  if (path === '/auth/refresh') {
    throw new Error('Not available in preview mode');
  }

  // ── Attendance / Check-ins ────────────────────────────────────────────────
  if (path.startsWith('/attendance') && method === 'GET') {
    return { data: [MOCK_ATTENDANCE], attendance: MOCK_ATTENDANCE } as unknown as T;
  }
  if (path.startsWith('/attendance') && method === 'POST') {
    return { ...MOCK_ATTENDANCE, checkInAt: new Date().toISOString() } as unknown as T;
  }
  if (path.startsWith('/field-sessions') && method === 'GET') {
    return MOCK_FIELD_SESSION as unknown as T;
  }
  if (path.startsWith('/field-sessions') && method === 'POST') {
    return MOCK_FIELD_SESSION as unknown as T;
  }
  if (path.startsWith('/planned-visits') && method === 'GET') {
    return { data: MOCK_PLANNED_VISITS } as unknown as T;
  }
  if (path.startsWith('/site-visits') && method === 'GET') {
    return { data: MOCK_SITE_VISITS } as unknown as T;
  }
  if (path.startsWith('/site-visits') && method === 'POST') {
    return MOCK_SITE_VISITS[0] as unknown as T;
  }

  // ── Fallback ──────────────────────────────────────────────────────────────
  console.warn(`[Preview] Unhandled: ${method} ${path} — returning empty`);
  return {} as T;
}
