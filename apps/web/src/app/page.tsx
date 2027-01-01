"use client";

import { t } from "@himalaya/shared";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { useAuth } from "@/context/AuthContext";

function DashboardContent() {
  const { user, workspace } = useAuth();

  if (!user || !workspace) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("dashboardTitle")}
        </h1>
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
              className="rounded-md bg-zinc-100 px-2.5 py-1 font-mono text-xs text-zinc-700"
            >
              {perm}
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
