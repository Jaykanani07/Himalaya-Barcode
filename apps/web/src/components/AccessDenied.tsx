"use client";

import Link from "next/link";
import { t } from "@himalaya/shared";

export function AccessDenied() {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
      <h1 className="text-lg font-semibold">{t("accessDeniedTitle")}</h1>
      <p className="mt-1 text-sm text-amber-800">{t("accessDeniedMessage")}</p>
      <Link
        href="/"
        className="mt-4 inline-block rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700"
      >
        {t("backToDashboardLink")}
      </Link>
    </div>
  );
}

