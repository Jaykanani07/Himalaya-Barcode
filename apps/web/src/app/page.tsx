"use client";

import Link from "next/link";
import { can, canAny, t } from "@himalaya/shared";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { permissionLabel } from "@/components/RolePermissionCheckboxes";
import { WorkspacesPanel } from "@/components/WorkspacesPanel";
import { useAuth } from "@/context/AuthContext";

function DashboardContent() {
  const { user, workspace, isSuperAdmin } = useAuth();

  if (!user) return null;

  if (isSuperAdmin && !workspace) {
    return <WorkspacesPanel />;
  }

  if (!workspace) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            {workspace.name}
          </h1>
          <p className="mt-1 text-base text-zinc-600">
            {user.displayName} • {user.roleName}
          </p>
        </div>

        {isSuperAdmin ? (
          <Link
            href="/workspaces"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-base font-medium text-zinc-800 hover:bg-zinc-100"
          >
            {t("switchWorkspaceButton")}
          </Link>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {can(user, "scan_product") ? (
          <Link
            href="/scan"
            className="flex min-h-[52px] items-center justify-between rounded-2xl bg-zinc-900 px-5 py-4 text-base font-semibold text-white hover:bg-zinc-700"
          >
            <span>{t("navScan")}</span>
            <span aria-hidden="true">-&gt;</span>
          </Link>
        ) : null}
        {canAny(user, ["edit_product", "scan_product"]) ? (
          <Link
            href="/products"
            className="flex min-h-[52px] items-center justify-between rounded-2xl border border-zinc-200 bg-white px-5 py-4 text-base font-semibold text-zinc-900 hover:bg-zinc-100"
          >
            <span>{t("navProducts")}</span>
            <span aria-hidden="true">-&gt;</span>
          </Link>
        ) : null}
        {can(user, "create_bill") ? (
          <Link
            href="/billing"
            className="flex min-h-[52px] items-center justify-between rounded-2xl border border-zinc-200 bg-white px-5 py-4 text-base font-semibold text-zinc-900 hover:bg-zinc-100"
          >
            <span>{t("navBilling")}</span>
            <span aria-hidden="true">-&gt;</span>
          </Link>
        ) : null}
        {canAny(user, ["view_all_history", "view_own_history"]) ? (
          <Link
            href="/history"
            className="flex min-h-[52px] items-center justify-between rounded-2xl border border-zinc-200 bg-white px-5 py-4 text-base font-semibold text-zinc-900 hover:bg-zinc-100"
          >
            <span>{t("navHistory")}</span>
            <span aria-hidden="true">-&gt;</span>
          </Link>
        ) : null}
        {canAny(user, ["manage_employees", "manage_admins"]) ? (
          <Link
            href="/team"
            className="flex min-h-[52px] items-center justify-between rounded-2xl border border-zinc-200 bg-white px-5 py-4 text-base font-semibold text-zinc-900 hover:bg-zinc-100"
          >
            <span>{t("navTeam")}</span>
            <span aria-hidden="true">-&gt;</span>
          </Link>
        ) : null}
        {can(user, "manage_admins") ? (
          <Link
            href="/roles"
            className="flex min-h-[52px] items-center justify-between rounded-2xl border border-zinc-200 bg-white px-5 py-4 text-base font-semibold text-zinc-900 hover:bg-zinc-100"
          >
            <span>{t("navRoles")}</span>
            <span aria-hidden="true">-&gt;</span>
          </Link>
        ) : null}
      </div>

      {can(user, "manage_admins") ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              {t("lastBackupLabel")}
            </h2>
            <p className="mt-1 text-base text-zinc-600">
              {workspace.lastBackupAt
                ? new Date(workspace.lastBackupAt).toLocaleString()
                : t("neverBackedUpLabel")}
            </p>
          </div>
          <Link
            href="/backups"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-zinc-900 px-4 py-2.5 text-base font-medium text-white hover:bg-zinc-700"
          >
            {t("navBackups")}
          </Link>
        </div>
      ) : null}

      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="text-base font-semibold text-zinc-900">
          {t("dashboardPermissionsTitle")}
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {user.permissions.map((perm) => (
            <span
              key={perm}
              className="rounded-lg bg-zinc-100 px-3 py-1.5 text-sm text-zinc-700"
            >
              {permissionLabel(perm)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <ProtectedLayout>
      <DashboardContent />
    </ProtectedLayout>
  );
}
