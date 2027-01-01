"use client";

import Link from "next/link";
import { can, canAny, t } from "@himalaya/shared";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { permissionLabel } from "@/components/RolePermissionCheckboxes";
import { useAuth } from "@/context/AuthContext";

function DashboardContent() {
  const { user, workspace } = useAuth();

  if (!user || !workspace) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("dashboardTitle")}
        </h1>
        <div className="flex flex-wrap gap-2">
          {can(user, "scan_product") ? (
            <Link
              href="/scan"
              className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
            >
              {t("navScan")}
            </Link>
          ) : null}
          {canAny(user, ["edit_product", "scan_product"]) ? (
            <Link
              href="/products"
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100"
            >
              {t("navProducts")}
            </Link>
          ) : null}
          {canAny(user, ["manage_employees", "manage_admins"]) ? (
            <Link
              href="/team"
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100"
            >
              {t("navTeam")}
            </Link>
          ) : null}
          {canAny(user, ["view_all_history", "view_own_history"]) ? (
            <Link
              href="/history"
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100"
            >
              {t("navHistory")}
            </Link>
          ) : null}
          {can(user, "create_bill") ? (
            <Link
              href="/billing"
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100"
            >
              {t("navBilling")}
            </Link>
          ) : null}
          {can(user, "manage_admins") ? (
            <>
              <Link
                href="/roles"
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100"
              >
                {t("navRoles")}
              </Link>
              <Link
                href="/workspace-qr"
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100"
              >
                {t("navWorkspaceQr")}
              </Link>
              <Link
                href="/backups"
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100"
              >
                {t("navBackups")}
              </Link>
            </>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs text-zinc-500">{t("dashboardWorkspaceLabel")}</p>
          <p className="mt-1 text-base font-semibold">{workspace.name}</p>
          <p className="mt-0.5 font-mono text-xs text-zinc-500">
            {workspace.id}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs text-zinc-500">{t("dashboardSignedInAs")}</p>
          <p className="mt-1 text-base font-semibold">{user.displayName}</p>
          <p className="mt-0.5 font-mono text-xs text-zinc-500">
            {user.loginId}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs text-zinc-500">{t("dashboardRoleLabel")}</p>
          <p className="mt-1 text-base font-semibold">{user.roleName}</p>
          <p className="mt-0.5 font-mono text-xs text-zinc-500">{user.roleId}</p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs text-zinc-500">{t("dashboardPrefixLabel")}</p>
          <p className="mt-1 text-base font-semibold">{workspace.prefix}</p>
          <p className="mt-0.5 font-mono text-xs text-zinc-500">
            {t("dashboardJoinCodeLabel")}: {workspace.joinCode}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-zinc-900">
          {t("dashboardPermissionsTitle")}
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {user.permissions.map((perm) => (
            <span
              key={perm}
              className="rounded-md bg-zinc-100 px-2.5 py-1 text-xs text-zinc-700"
            >
              {permissionLabel(perm)}
            </span>
          ))}
        </div>
      </div>

      {can(user, "manage_admins") ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">
              {t("lastBackupLabel")}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              {workspace.lastBackupAt
                ? new Date(workspace.lastBackupAt).toLocaleString()
                : t("neverBackedUpLabel")}
            </p>
          </div>
          <Link
            href="/backups"
            className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
          >
            {t("navBackups")}
          </Link>
        </div>
      ) : null}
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
