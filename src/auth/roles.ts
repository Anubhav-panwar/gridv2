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
