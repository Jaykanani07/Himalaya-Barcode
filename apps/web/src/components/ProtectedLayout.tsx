"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { APP_NAME, can, canAny, t } from "@himalaya/shared";
import { useAuth } from "@/context/AuthContext";

interface ProtectedLayoutProps {
  children: ReactNode;
  allowWithoutWorkspace?: boolean;
}

interface NavItem {
  href: string;
  label: string;
}

export function ProtectedLayout({
  children,
  allowWithoutWorkspace = false,
}: ProtectedLayoutProps) {
  const { user, workspace, isSuperAdmin, loading, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isOffline, setIsOffline] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const syncOnline = () => setIsOffline(!window.navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, []);

  useEffect(() => {
    if (!loading && (!user || (!isSuperAdmin && !workspace))) {
      router.replace("/login");
    }
  }, [loading, user, isSuperAdmin, workspace, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 text-base text-zinc-600">
        {t("loadingSession")}
      </div>
    );
  }

  if (!user || (!isSuperAdmin && !workspace)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 text-base text-zinc-600">
        {t("redirectingToLogin")}
      </div>
    );
  }

  const normalizedPath = pathname === "/" ? "/" : pathname.replace(/\/$/, "");
  const isWorkspacesHome = isSuperAdmin && !workspace && normalizedPath === "/";
  const needsWorkspace = isSuperAdmin && !workspace && !allowWithoutWorkspace && normalizedPath !== "/";

  const navItems: NavItem[] = [];
  if (isSuperAdmin) {
    navItems.push({ href: "/workspaces", label: t("navWorkspaces") });
  }
  if (workspace) {
    navItems.push({ href: "/", label: t("navDashboard") });
    if (can(user, "scan_product")) {
      navItems.push({ href: "/scan", label: t("navScan") });
    }
    if (canAny(user, ["edit_product", "scan_product"])) {
      navItems.push({ href: "/products", label: t("navProducts") });
    }
    if (can(user, "create_bill")) {
      navItems.push({ href: "/billing", label: t("navBilling") });
    }
    if (canAny(user, ["view_all_history", "view_own_history"])) {
      navItems.push({ href: "/history", label: t("navHistory") });
    }
    if (canAny(user, ["manage_employees", "manage_admins"])) {
      navItems.push({ href: "/team", label: t("navTeam") });
    }
    if (can(user, "manage_admins")) {
      navItems.push({ href: "/roles", label: t("navRoles") });
      navItems.push({ href: "/backups", label: t("navBackups") });
      navItems.push({ href: "/workspace-qr", label: t("navWorkspaceQr") });
    }
  }

  const bottomPrimaryHrefs = new Set(
    workspace
      ? ["/", "/scan", "/billing"]
      : ["/workspaces"]
  );
  const mobilePrimaryItems = navItems
    .filter((item) => bottomPrimaryHrefs.has(item.href))
    .slice(0, 3);
  const mobileMoreItems = navItems.filter(
    (item) => !mobilePrimaryItems.some((p) => p.href === item.href)
  );
  const mobileShortLabel = (item: NavItem) =>
    item.href === "/" ? "Home" : item.label;

  const isActive = (href: string) => {
    if (href === "/workspaces" && isWorkspacesHome) return true;
    return normalizedPath === href;
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-zinc-50 text-zinc-900 print:bg-white">
      <header className="border-b border-zinc-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <Link
              href={workspace ? "/" : "/workspaces"}
              className="block truncate text-lg font-bold tracking-tight text-zinc-900"
            >
              {workspace ? workspace.name : APP_NAME}
            </Link>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              {workspace ? (
                <span className="text-sm text-zinc-500">{APP_NAME}</span>
              ) : null}
              {isOffline ? (
                <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                  {t("offlineBadge")}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden text-right text-sm sm:block">
              <p className="font-medium text-zinc-900">{user.displayName}</p>
              <p className="text-zinc-500">{user.roleName}</p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="min-h-[44px] rounded-xl border border-zinc-300 bg-white px-4 py-2 text-base font-medium text-zinc-800 transition-colors hover:bg-zinc-100"
            >
              {t("signOutButton")}
            </button>
          </div>
        </div>

        <nav className="mx-auto hidden max-w-5xl flex-wrap gap-2 border-t border-zinc-100 px-4 py-2 sm:px-6 md:flex">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex min-h-[44px] items-center rounded-lg px-3 py-2 text-base font-medium transition-colors ${
                isActive(item.href)
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 pb-28 sm:px-6 md:py-8 md:pb-8 print:p-0">
        {needsWorkspace ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-4">
            <p className="text-base text-zinc-700">
              {t("noWorkspaceSelectedNotice")}
            </p>
            <Link
              href="/workspaces"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-zinc-900 px-5 py-2.5 text-base font-semibold text-white hover:bg-zinc-700"
            >
              {t("navWorkspaces")}
            </Link>
          </div>
        ) : (
          children
        )}
      </main>

      {menuOpen ? (
        <div
          className="fixed inset-0 z-40 flex flex-col justify-end bg-black/40 md:hidden print:hidden"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="rounded-t-2xl bg-white p-5 pb-8 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <p className="text-base font-semibold text-zinc-900">
                  {user.displayName}
                </p>
                <p className="text-sm text-zinc-500">{user.roleName}</p>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="min-h-[44px] rounded-xl border border-zinc-300 px-4 py-2 text-base font-medium text-zinc-700"
              >
                {t("closeMenuButton")}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {mobileMoreItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`flex min-h-[48px] items-center rounded-xl px-4 text-base font-medium ${
                    isActive(item.href)
                      ? "bg-zinc-900 text-white"
                      : "bg-zinc-50 text-zinc-900 hover:bg-zinc-100"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white md:hidden print:hidden"
      >
        <div className="flex items-stretch justify-around gap-1 px-2 py-2">
          {mobilePrimaryItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              className={`flex min-h-[48px] flex-1 items-center justify-center rounded-xl px-2 text-center text-base font-semibold ${
                isActive(item.href)
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              {mobileShortLabel(item)}
            </Link>
          ))}
          {mobileMoreItems.length > 0 ? (
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className={`flex min-h-[48px] flex-1 items-center justify-center rounded-xl px-2 text-center text-base font-semibold ${
                menuOpen ? "bg-zinc-900 text-white" : "text-zinc-700"
              }`}
            >
              {t("openMenuButton")}
            </button>
          ) : null}
        </div>
      </nav>
    </div>
  );
}
