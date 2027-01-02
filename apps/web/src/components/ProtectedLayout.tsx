"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { APP_NAME, can, canAny, t } from "@himalaya/shared";
import { BrandMark, Icon, type IconName } from "@/components/Icon";
import { Skeleton, SkeletonList } from "@/components/ui";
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
      <div className="mx-auto min-h-screen max-w-5xl space-y-6 p-6 md:p-8">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-40 w-full" />
        <SkeletonList rows={4} />
      </div>
    );
  }

  if (!user || (!isSuperAdmin && !workspace)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page px-4 text-base text-muted">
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
    if (canAny(user, ["create_bill", "view_bills"]) && can(user, "view_price")) {
      navItems.push({ href: "/billing", label: t("navBilling") });
    }
    if (canAny(user, ["view_all_history", "view_own_history"])) {
      navItems.push({ href: "/history", label: t("navHistory") });
    }
    if (canAny(user, ["view_team", "manage_admins"])) {
      navItems.push({ href: "/team", label: t("navTeam") });
    }
    if (can(user, "manage_admins")) {
      navItems.push({ href: "/roles", label: t("navRoles") });
      navItems.push({ href: "/workspace-qr", label: t("navWorkspaceQr") });
    }
    if (can(user, "download_backup")) {
      navItems.push({ href: "/backups", label: t("navBackups") });
    }
  }

  // Phone bottom bar: Scan sits in the middle, everything else is under Menu.
  const bottomOrder = workspace
    ? ["/", "/products", "/scan", "/billing"]
    : ["/workspaces"];
  const mobilePrimaryItems = bottomOrder.flatMap((href) =>
    navItems.filter((item) => item.href === href)
  );
  const mobileMoreItems = navItems.filter(
    (item) => !mobilePrimaryItems.some((p) => p.href === item.href)
  );
  const mobileShortLabel = (item: NavItem) =>
    item.href === "/" ? "Home" : item.label;

  const iconFor = (href: string): IconName =>
    href === "/" ? "home" : href === "/workspace-qr" ? "qr" : (href.slice(1) as IconName);

  const isActive = (href: string) => {
    if (href === "/workspaces" && isWorkspacesHome) return true;
    return normalizedPath === href;
  };

  const offlineBadge = isOffline ? (
    <span className="rounded-full bg-warn-soft px-2 py-0 text-xs font-semibold text-warn">
      {t("offlineBadge")}
    </span>
  ) : null;

  return (
    <div className="min-h-screen overflow-x-hidden bg-page text-ink md:pl-24 lg:pl-60 print:bg-white print:pl-0">
      {/* Tablet: slim icon rail. Computer: full side menu. */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-24 flex-col border-r border-line bg-surface md:flex lg:w-60 print:hidden">
        <Link
          href={workspace ? "/" : "/workspaces"}
          className="flex items-center justify-center gap-4 px-4 py-6 lg:justify-start"
        >
          <BrandMark className="h-6 text-accent" />
          <span className="hidden truncate text-base font-semibold lg:block">
            {workspace ? workspace.name : APP_NAME}
          </span>
        </Link>

        <nav className="flex-1 space-y-2 overflow-y-auto px-2 lg:px-4">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`flex min-h-12 flex-col items-center justify-center gap-2 rounded-xl px-2 py-2 text-center text-xs font-medium transition-colors lg:flex-row lg:justify-start lg:gap-4 lg:px-4 lg:text-sm ${
                isActive(item.href)
                  ? "bg-accent-soft text-accent"
                  : "text-muted hover:bg-page hover:text-ink"
              }`}
            >
              <Icon name={iconFor(item.href)} />
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="space-y-2 border-t border-line p-2 lg:p-4">
          {offlineBadge}
          <div className="hidden px-2 text-sm lg:block">
            <p className="truncate font-medium">{user.displayName}</p>
            <p className="truncate text-muted">{user.roleName}</p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="min-h-12 w-full rounded-xl border border-field bg-surface px-2 text-sm font-medium hover:bg-accent-soft"
          >
            {t("signOutButton")}
          </button>
        </div>
      </aside>

      <header className="flex items-center justify-between gap-4 border-b border-line bg-surface px-4 py-4 md:hidden print:hidden">
        <Link
          href={workspace ? "/" : "/workspaces"}
          className="flex min-w-0 items-center gap-2"
        >
          <BrandMark className="h-5 text-accent" />
          <span className="truncate text-base font-semibold">
            {workspace ? workspace.name : APP_NAME}
          </span>
          {offlineBadge}
        </Link>
        <button
          type="button"
          onClick={() => void signOut()}
          className="min-h-12 shrink-0 rounded-xl px-4 text-sm font-medium text-muted hover:bg-accent-soft"
        >
          {t("signOutButton")}
        </button>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 pb-28 sm:px-6 md:px-8 md:py-8 print:p-0">
        {needsWorkspace ? (
          <div className="rounded-2xl border border-line bg-surface p-6 space-y-4">
            <p className="text-base text-ink">
              {t("noWorkspaceSelectedNotice")}
            </p>
            <Link
              href="/workspaces"
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-6 py-2 text-base font-semibold text-white hover:bg-accent-strong"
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
            className="rounded-t-2xl bg-surface p-6 pb-8 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line pb-4">
              <div>
                <p className="text-heading">
                  {user.displayName}
                </p>
                <p className="text-sm text-muted">{user.roleName}</p>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="min-h-12 rounded-xl border border-field px-4 py-2 text-base font-medium text-ink"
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
                  className={`flex min-h-12 items-center gap-4 rounded-xl px-4 text-base font-medium ${
                    isActive(item.href)
                      ? "bg-accent-soft text-accent"
                      : "bg-page text-ink hover:bg-accent-soft"
                  }`}
                >
                  <Icon name={iconFor(item.href)} />
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
      >
        <div className="flex items-end justify-around px-2 py-2">
          {mobilePrimaryItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-0 text-xs font-medium ${
                isActive(item.href) ? "text-accent" : "text-muted"
              }`}
            >
              {item.href === "/scan" ? (
                <span className="-mt-6 flex h-14 w-14 items-center justify-center rounded-2xl border-4 border-surface bg-accent text-white">
                  <Icon name="scan" className="h-6 w-6" />
                </span>
              ) : (
                <Icon name={iconFor(item.href)} />
              )}
              {mobileShortLabel(item)}
            </Link>
          ))}
          {mobileMoreItems.length > 0 ? (
            <button
              type="button"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-0 text-xs font-medium ${
                menuOpen ? "text-accent" : "text-muted"
              }`}
            >
              <Icon name="menu" />
              {t("openMenuButton")}
            </button>
          ) : null}
        </div>
      </nav>
    </div>
  );
}
