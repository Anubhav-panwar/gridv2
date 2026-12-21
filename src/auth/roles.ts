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
  if (!grant || grant.scope === 'none') return false;
  return grant.actions.includes(action);
}
