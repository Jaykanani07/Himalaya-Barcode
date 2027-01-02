"use client";

import {
  MODULES,
  MODULE_PERMISSIONS,
  t,
  togglePermission,
  type ModuleKey,
  type Permission,
  type TranslationKey,
} from "@himalaya/shared";

export function permissionLabel(perm: Permission): string {
  return t(`perm_${perm}` as TranslationKey);
}

/** "Products: See price", for places that show a permission on its own. */
export function permissionFullLabel(perm: Permission): string {
  const owner = MODULES.find((m) => MODULE_PERMISSIONS[m].includes(perm));
  return owner
    ? `${t(`module_${owner}` as TranslationKey)}: ${permissionLabel(perm)}`
    : permissionLabel(perm);
}

/** One row per module with a tick box for each action. */
export function RolePermissionCheckboxes({
  selected,
  onChange,
  hiddenModules = [],
}: {
  selected: Permission[];
  onChange: (next: Permission[]) => void;
  hiddenModules?: readonly ModuleKey[];
}) {
  return (
    <div className="divide-y divide-line rounded-2xl border border-line">
      {MODULES.filter((m) => !hiddenModules.includes(m)).map((module) => (
        <fieldset key={module} className="p-4">
          <legend className="sr-only">{t(`module_${module}` as TranslationKey)}</legend>
          <p aria-hidden="true" className="text-heading">
            {t(`module_${module}` as TranslationKey)}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {MODULE_PERMISSIONS[module].map((perm) => {
              const checked = selected.includes(perm);
              return (
                <label
                  key={perm}
                  className={`flex min-h-12 items-center gap-2 rounded-xl border px-4 text-label ${checked ? "border-accent bg-accent-soft" : "border-line"}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onChange(togglePermission(selected, perm))}
                    className="h-4 w-4 accent-accent"
                  />
                  {permissionLabel(perm)}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
