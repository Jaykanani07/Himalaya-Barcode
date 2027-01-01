/**
 * Granular permissions enforced both in UI screens and Firestore Security Rules.
 */
export const PERMISSIONS = [
  "scan_product",
  "view_price",
  "add_stock",
  "remove_stock",
  "create_bill",
  "view_own_history",
  "view_all_history",
  "edit_product",
  "manage_employees",
  "manage_admins",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type BuiltInRoleKey =
  | "superAdmin"
  | "admin"
  | "employeeFull"
  | "employeeScanOnly";

export const BUILT_IN_ROLE_PERMISSIONS: Record<
  BuiltInRoleKey,
  readonly Permission[]
> = {
  superAdmin: [...PERMISSIONS],
  admin: [
    "scan_product",
    "view_price",
    "add_stock",
    "remove_stock",
    "create_bill",
    "view_own_history",
    "view_all_history",
    "edit_product",
    "manage_employees",
  ],
  employeeFull: [
    "scan_product",
    "view_price",
    "add_stock",
    "remove_stock",
    "create_bill",
    "view_own_history",
  ],
  employeeScanOnly: ["scan_product"],
};

export const BUILT_IN_ROLE_LABELS: Record<BuiltInRoleKey, string> = {
  superAdmin: "Super Admin",
  admin: "Admin",
  employeeFull: "Employee (Full)",
  employeeScanOnly: "Employee (Scan Only)",
};

export function hasPermission(
  permissions: readonly Permission[] | undefined | null,
  permission: Permission
): boolean {
  if (!permissions) return false;
  return permissions.includes(permission);
}

/**
 * Checks whether an active user has the requested permission.
 */
export function can(
  user: { active?: boolean; permissions?: readonly Permission[] } | null | undefined,
  permission: Permission
): boolean {
  if (!user || user.active === false) return false;
  return hasPermission(user.permissions, permission);
}

export function canAny(
  user: { active?: boolean; permissions?: readonly Permission[] } | null | undefined,
  permissions: readonly Permission[]
): boolean {
  return permissions.some((permission) => can(user, permission));
}

export function isPrivilegedPermissions(
  permissions: readonly Permission[]
): boolean {
  return (
    permissions.includes("manage_admins") ||
    permissions.includes("manage_employees")
  );
}

