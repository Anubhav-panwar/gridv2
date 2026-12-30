import type { ModulePermission } from '../services/auth';
export type { ModulePermission };

/** Role key constants used throughout the app. */
export const Role = {
  ADMIN: 'ADMIN',
  MANAGER: 'MANAGER',
  MEMBER: 'MEMBER',
} as const;

export type RoleKey = (typeof Role)[keyof typeof Role];

/** Field Activity (working day, GPS) is for field members only. */
export function canUseFieldActivity(roleKey: string): boolean {
  return roleKey === Role.MEMBER;
}

/** Dashboard and team management are for admins and managers. */
export function canManageTeam(roleKey: string): boolean {
  return roleKey === Role.ADMIN || roleKey === Role.MANAGER;
}

/** Masters and priority parameter editing is admin-only. */
export function canEditMasters(roleKey: string): boolean {
  return roleKey === Role.ADMIN;
}

/** Leave management and reporting times are for members. */
export function hasMemberFeatures(roleKey: string): boolean {
  return roleKey === Role.MEMBER;
}

/** Checks whether the signed-in role or module permission grants access to a module/action. */
export function hasModuleAccess(
  permissions: ModulePermission[],
  roleKey: string,
  moduleCode: string,
  action = 'read',
): boolean {
  if (roleKey.toUpperCase() === Role.ADMIN) return true;
  const grant = permissions.find(p => p.moduleCode === moduleCode);
  if (!grant && moduleCode === 'whatsapp' && roleKey.toUpperCase() === Role.MANAGER && action === 'read') return true;
  if (!grant || grant.scope === 'none') return false;
  return grant.actions.includes(action);
}

/** Matches backend `g.approval('activity')` and web `canViewSystemActivity`: Admin or activity read+approve. */
export function canViewSystemActivity(
  permissions: ModulePermission[],
  roleKey: string,
): boolean {
  if (roleKey.toUpperCase() === Role.ADMIN) return true;
  const grant = permissions.find(p => p.moduleCode === 'activity');
  if (!grant || grant.scope === 'none') return false;
  return grant.actions.includes('read') && grant.actions.includes('approve');
}

export const ROUTE_MODULE_MAP: Record<string, string> = {
  today: 'today',
  dashboard: 'dashboard',
  tasks: 'tasks',
  'task-detail': 'tasks',
  followups: 'leads',
  leads: 'leads',
  vendors: 'vendors',
  items: 'items',
  inventory: 'inventory',
  proposal: 'proposals',
  reports: 'reports',
  people: 'employees',
  leaves: 'leave',
  checkins: 'field',
  announcements: 'announcements',
  notifications: 'notifications',
  priority: 'priority-rules',
  masters: 'masters',
  timings: 'reporting-timings',
  offices: 'offices',
  settings: 'settings',
  activity: 'activity',
  trash: 'trash',
  whatsapp: 'whatsapp',
};

const ALWAYS_OPEN_ROUTES = new Set([
  'index',
  'more',
  'profile',
  'permissions',
  'help',
  'drafts',
  'sync',
]);

/** Returns true if a signed-in user may open an Expo route under `app/(app)`. */
export function canOpenRoute(
  permissions: ModulePermission[],
  roleKey: string,
  routeName: string,
): boolean {
  const clean = String(routeName || '').split('/')[0];
  if (roleKey.toUpperCase() === Role.ADMIN) return true;
  if (ALWAYS_OPEN_ROUTES.has(clean)) return true;
  if (clean === 'activity') return canViewSystemActivity(permissions, roleKey);
  if (clean === 'search') {
    return permissions.some(p => p.scope !== 'none' && p.actions.includes('read'));
  }
  const mod = ROUTE_MODULE_MAP[clean];
  if (!mod) return false;
  if (mod === 'offices' || mod === 'settings') {
    return hasModuleAccess(permissions, roleKey, mod, 'read');
  }
  return hasModuleAccess(permissions, roleKey, mod, 'read');
}
