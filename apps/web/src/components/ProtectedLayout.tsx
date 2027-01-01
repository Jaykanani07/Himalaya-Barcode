"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { can, canAny, t } from "@himalaya/shared";
import { useAuth } from "@/context/AuthContext";

export function ProtectedLayout({ children }: { children: ReactNode }) {
  const { user, workspace, loading, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isOffline, setIsOffline] = useState(false);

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
    if (!loading && (!user || !workspace)) {
      router.replace("/login");
    }
  }, [loading, user, workspace, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 text-sm text-zinc-600">
        {t("loadingSession")}
      </div>
    );
  }

  if (!user || !workspace) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 text-sm text-zinc-600">
        {t("redirectingToLogin")}
      </div>
    );
  }

  const usingEmulators =
    process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true";

  const normalizedPath = pathname === "/" ? "/" : pathname.replace(/\/$/, "");
  const navLinkClass = (href: string) =>
    normalizedPath === href
      ? "font-semibold text-zinc-900 underline underline-offset-4"
      : "text-zinc-600 hover:text-zinc-900";

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 print:bg-white">
      <header className="border-b border-zinc-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-base font-semibold tracking-tight">
              {workspace.name}
            </Link>
            <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-xs text-zinc-600">
              {workspace.id}
            </span>
            <span className="hidden rounded bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600 sm:inline">
              {usingEmulators
                ? t("firebaseEmulatorLabel")
                : t("firebaseLiveLabel")}
            </span>
            {isOffline ? (
              <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                {t("offlineBadge")}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right text-xs">
              <p className="font-medium text-zinc-900">{user.displayName}</p>
              <p className="text-zinc-500">{user.roleName}</p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100"
            >
              {t("signOutButton")}
            </button>
          </div>
        </div>

        <nav className="mx-auto flex max-w-5xl gap-5 overflow-x-auto whitespace-nowrap border-t border-zinc-100 px-4 py-2.5 text-xs font-medium sm:px-6">
          <Link href="/" className={navLinkClass("/")}>
            {t("navDashboard")}
          </Link>
          {can(user, "scan_product") ? (
            <Link href="/scan" className={navLinkClass("/scan")}>
              {t("navScan")}
            </Link>
          ) : null}
          {canAny(user, ["manage_employees", "manage_admins"]) ? (
            <Link href="/team" className={navLinkClass("/team")}>
              {t("navTeam")}
            </Link>
          ) : null}
          {can(user, "manage_admins") ? (
            <Link href="/roles" className={navLinkClass("/roles")}>
              {t("navRoles")}
            </Link>
          ) : null}
          {canAny(user, ["edit_product", "scan_product"]) ? (
            <Link href="/products" className={navLinkClass("/products")}>
              {t("navProducts")}
            </Link>
          ) : null}
          {can(user, "manage_admins") ? (
            <Link href="/workspace-qr" className={navLinkClass("/workspace-qr")}>
              {t("navWorkspaceQr")}
            </Link>
          ) : null}
          {can(user, "manage_admins") ? (
            <Link href="/backups" className={navLinkClass("/backups")}>
              {t("navBackups")}
            </Link>
          ) : null}
          {canAny(user, ["view_all_history", "view_own_history"]) ? (
            <Link href="/history" className={navLinkClass("/history")}>
              {t("navHistory")}
            </Link>
          ) : null}
          {can(user, "create_bill") ? (
            <Link href="/billing" className={navLinkClass("/billing")}>
              {t("navBilling")}
            </Link>
          ) : null}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
