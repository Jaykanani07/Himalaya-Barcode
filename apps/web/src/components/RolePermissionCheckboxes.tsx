"use client";

import { PERMISSIONS, t, type Permission, type TranslationKey } from "@himalaya/shared";

export function permissionLabel(perm: Permission): string {
  const key = `perm_${perm}` as TranslationKey;
  return t(key);
}

interface RolePermissionCheckboxesProps {
  selected: Permission[];
  onChange: (next: Permission[]) => void;
  disabled?: boolean;
}

export function RolePermissionCheckboxes({
  selected,
  onChange,
  disabled,
}: RolePermissionCheckboxesProps) {
  function toggle(perm: Permission) {
    if (selected.includes(perm)) {
      onChange(selected.filter((p) => p !== perm));
    } else {
      onChange([...selected, perm]);
    }
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {PERMISSIONS.map((perm) => {
        const checked = selected.includes(perm);
        return (
          <label
            key={perm}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs hover:bg-zinc-50"
          >
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={() => toggle(perm)}
              className="h-4 w-4 rounded border-zinc-300"
            />
            <span className="text-zinc-800">{permissionLabel(perm)}</span>
          </label>
        );
      })}
    </div>
  );
}

