/**
 * Granular permissions enforced both in UI screens and Firestore Security Rules.
 * "scan_product" is "Products: view" and "manage_admins" is "Roles: manage".
 */
export const PERMISSIONS = [
  "scan_product",
  "create_product",
  "edit_product",
  "delete_product",
  "view_price",
  "edit_price",
  "add_stock",
  "remove_stock",
  "view_bills",
  "create_bill",
  "view_own_history",
  "view_all_history",
  "view_team",
  "add_member",
  "edit_member",
  "disable_member",
  "manage_admins",
  "download_backup",
] as const;

/** "manage_employees" is only found on roles saved by older versions. */
export type Permission = (typeof PERMISSIONS)[number] | "manage_employees";

export const PERMISSIONS_VERSION = 2;

export const MODULES = [
  "products",
  "stock",
  "billing",
  "history",
  "team",
  "roles",
  "backups",
] as const;
export type ModuleKey = (typeof MODULES)[number];

/** Modules a super admin can switch off for a workspace. */
export const OPTIONAL_MODULES: readonly ModuleKey[] = MODULES.filter(
  (m) => m !== "products"
);

export const MODULE_PERMISSIONS: Record<ModuleKey, readonly Permission[]> = {
  products: [
    "scan_product",
    "create_product",
    "edit_product",
    "delete_product",
    "view_price",
    "edit_price",
  ],
  stock: ["add_stock", "remove_stock"],
  billing: ["view_bills", "create_bill"],
  history: ["view_own_history", "view_all_history"],
  team: ["view_team", "add_member", "edit_member", "disable_member"],
  roles: ["manage_admins"],
  backups: ["download_backup"],
};

/** What must be ticked before a permission makes sense. */
const REQUIRES: Partial<Record<Permission, readonly Permission[]>> = {
  create_product: ["scan_product"],
  edit_product: ["scan_product"],
  delete_product: ["scan_product"],
  view_price: ["scan_product"],
  edit_price: ["view_price"],
  add_stock: ["scan_product"],
  remove_stock: ["scan_product"],
  view_bills: ["view_price"],
  create_bill: ["view_bills"],
  add_member: ["view_team"],
  edit_member: ["view_team"],
  disable_member: ["view_team"],
};

/** Ticks or unticks a permission together with everything tied to it. */
export function togglePermission(
  selected: readonly Permission[],
  permission: Permission
): Permission[] {
  const next = new Set(selected);
  if (next.has(permission)) {
    const drop = (p: Permission) => {
      next.delete(p);
      for (const other of PERMISSIONS) {
        if (next.has(other) && REQUIRES[other]?.includes(p)) drop(other);
      }
    };
    drop(permission);
  } else {
    const add = (p: Permission) => {
      next.add(p);
      REQUIRES[p]?.forEach(add);
    };
    add(permission);
  }
  return PERMISSIONS.filter((p) => next.has(p));
}

/** What an old permission used to include. Mirrored in firestore.rules. */
const LEGACY_GRANTS: Partial<Record<Permission, readonly Permission[]>> = {
  edit_product: ["create_product", "delete_product", "edit_price"],
  manage_employees: ["view_team", "add_member", "edit_member", "disable_member"],
  create_bill: ["view_bills"],
  view_all_history: ["view_bills"],
  manage_admins: ["view_team", "download_backup"],
};

/** The permissions a user or role really has, whenever it was saved. */
export function effectivePermissions(
  holder: {
    permissions?: readonly Permission[];
    permsVersion?: number;
    roleId?: string;
  },
  disabledModules: readonly ModuleKey[] = []
): Permission[] {
  const granted = new Set<Permission>(holder.permissions ?? []);
  if (!holder.permsVersion) {
    for (const p of holder.permissions ?? []) {
      LEGACY_GRANTS[p]?.forEach((g) => granted.add(g));
    }
  }
  const off = new Set(disabledModules.flatMap((m) => MODULE_PERMISSIONS[m] ?? []));
  return PERMISSIONS.filter(
    (p) => (holder.roleId === "superAdmin" || granted.has(p)) && !off.has(p)
  );
}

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
  admin: PERMISSIONS.filter(
    (p) => p !== "manage_admins" && p !== "download_backup"
  ),
  employeeFull: [
    "scan_product",
    "view_price",
    "add_stock",
    "remove_stock",
    "view_bills",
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

/** Only a super admin may create or edit an account holding any of these. */
const PRIVILEGED: readonly Permission[] = [
  "manage_admins",
  "manage_employees",
  "add_member",
  "edit_member",
  "disable_member",
];

export function isPrivilegedPermissions(
  permissions: readonly Permission[]
): boolean {
  return permissions.some((p) => PRIVILEGED.includes(p));
}
