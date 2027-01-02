"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  can,
  canAny,
  countProducts,
  fetchBillsPage,
  t,
  type Bill,
} from "@himalaya/shared";
import { Icon, type IconName } from "@/components/Icon";
import { getWebFirebaseClients } from "@/lib/firebase";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { permissionLabel } from "@/components/RolePermissionCheckboxes";
import { WorkspacesPanel } from "@/components/WorkspacesPanel";
import { useAuth } from "@/context/AuthContext";

function DashboardContent() {
  const { user, workspace, isSuperAdmin } = useAuth();
  const [productCount, setProductCount] = useState<number | null>(null);
  const [recentBills, setRecentBills] = useState<Bill[]>([]);

  const workspaceId = workspace?.id;
  const canScan = can(user, "scan_product");
  const canBill = can(user, "view_price") && canAny(user, ["create_bill", "view_bills"]);
  const canSeeBills =
    can(user, "view_price") && can(user, "view_bills");

  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    const clients = getWebFirebaseClients();
    // The figures are extras: on failure (offline) they stay blank.
    if (canScan) {
      countProducts(clients, workspaceId)
        .then((count) => active && setProductCount(count))
        .catch(() => {});
    }
    if (canSeeBills) {
      fetchBillsPage(clients, { workspaceId, pageSize: 4 })
        .then((res) => active && setRecentBills(res.bills))
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [workspaceId, canScan, canSeeBills]);

  if (!user) return null;

  if (isSuperAdmin && !workspace) {
    return <WorkspacesPanel />;
  }

  if (!workspace) return null;

  const tiles: Array<{ href: string; icon: IconName; label: string; show: boolean }> = [
    { href: "/scan", icon: "scan", label: t("navScan"), show: canScan },
    { href: "/products", icon: "products", label: t("navProducts"), show: can(user, "scan_product") },
    { href: "/billing", icon: "billing", label: t("navBilling"), show: canBill },
    { href: "/history", icon: "history", label: t("navHistory"), show: canAny(user, ["view_all_history", "view_own_history"]) },
    { href: "/team", icon: "team", label: t("navTeam"), show: canAny(user, ["view_team", "manage_admins"]) },
    { href: "/roles", icon: "roles", label: t("navRoles"), show: can(user, "manage_admins") },
  ];

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-6 rounded-3xl bg-ink p-6 text-white sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-white/70">
            {user.displayName} • {user.roleName}
          </p>
          <h1 className="mt-2 truncate text-headline">
            {workspace.name}
          </h1>
          {canScan ? (
            <p className="mt-4 text-4xl font-semibold tabular-nums">
              {productCount ?? "—"}
              <span className="ml-2 text-sm font-normal text-white/70">
                {t("navProducts")}
              </span>
            </p>
          ) : null}
        </div>
        {isSuperAdmin ? (
          <Link
            href="/workspaces"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/30 px-4 text-sm font-medium hover:bg-white/10"
          >
            {t("switchWorkspaceButton")}
          </Link>
        ) : null}
      </section>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {tiles
          .filter((tile) => tile.show)
          .map((tile) => (
            <Link
              key={tile.href}
              href={tile.href}
              className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 text-base font-semibold transition-colors hover:border-accent"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Icon name={tile.icon} />
              </span>
              {tile.label}
            </Link>
          ))}
      </div>

      {recentBills.length > 0 ? (
        <section className="rounded-2xl border border-line bg-surface p-6">
          <h2 className="text-base font-semibold">{t("billsListTab")}</h2>
          <ul className="mt-2 divide-y divide-line">
            {recentBills.map((bill) => (
              <li key={bill.id} className="flex items-center justify-between gap-4 py-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {t("billNumberPrefix")}
                    {bill.billNumber}
                    {bill.customerName ? ` • ${bill.customerName}` : ""}
                  </p>
                  <p className="text-xs text-muted">
                    {new Date(bill.createdAt).toLocaleString()}
                  </p>
                </div>
                <span className="text-sm font-semibold tabular-nums">
                  {bill.total.toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {can(user, "manage_admins") ? (
        <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-heading">
              {t("lastBackupLabel")}
            </h2>
            <p className="mt-2 text-base text-muted">
              {workspace.lastBackupAt
                ? new Date(workspace.lastBackupAt).toLocaleString()
                : t("neverBackedUpLabel")}
            </p>
          </div>
          <Link
            href="/backups"
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-4 py-2 text-base font-medium text-white hover:bg-accent-strong"
          >
            {t("navBackups")}
          </Link>
        </div>
      ) : null}

      <div className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-heading">
          {t("dashboardPermissionsTitle")}
        </h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {user.permissions.map((perm) => (
            <span
              key={perm}
              className="rounded-xl bg-page px-4 py-2 text-sm text-ink"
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
