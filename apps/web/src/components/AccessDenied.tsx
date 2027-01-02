"use client";

import Link from "next/link";
import { t } from "@himalaya/shared";

export function AccessDenied() {
  return (
    <div className="rounded-xl border border-line bg-warn-soft p-6 text-warn">
      <h1 className="text-lg font-semibold">{t("accessDeniedTitle")}</h1>
      <p className="mt-2 text-sm text-warn">{t("accessDeniedMessage")}</p>
      <Link
        href="/"
        className="mt-4 inline-block rounded-xl bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-strong"
      >
        {t("backToDashboardLink")}
      </Link>
    </div>
  );
}

