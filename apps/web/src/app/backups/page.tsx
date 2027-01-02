"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import {
  can,
  exportWorkspaceBackupJson,
  t,
  updateWorkspaceSettings,
} from "@himalaya/shared";
import { AccessDenied } from "@/components/AccessDenied";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";

function BackupsContent() {
  const { user, workspace, updateWorkspaceState } = useAuth();
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [allowNegativeStock, setAllowNegativeStock] = useState(
    workspace?.allowNegativeStock ?? false
  );
  const [apkUrl, setApkUrl] = useState(workspace?.androidApkUrl ?? "");
  const [nowMs] = useState(() => Date.now());
  const [exporting, setExporting] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const isSuperAdmin = can(user, "download_backup");
  const savedApkUrl = (workspace?.androidApkUrl ?? "").trim();

  useEffect(() => {
    if (!qrCanvasRef.current || !savedApkUrl) return;
    void QRCode.toCanvas(qrCanvasRef.current, savedApkUrl, {
      width: 220,
      margin: 2,
    });
  }, [savedApkUrl]);

  if (!user || !workspace) return null;
  if (!isSuperAdmin) return <AccessDenied />;

  const lastBackupMs = workspace.lastBackupAt
    ? new Date(workspace.lastBackupAt).getTime()
    : 0;
  const daysSinceBackup = lastBackupMs
    ? (nowMs - lastBackupMs) / (1000 * 60 * 60 * 24)
    : Infinity;
  const backupOverdue = daysSinceBackup > 7;

  async function handleExportBackup() {
    if (!workspace || !user) return;
    setFeedback(null);
    setExporting(true);
    try {
      const clients = getWebFirebaseClients();
      const backup = await exportWorkspaceBackupJson(
        clients,
        workspace.id,
        user
      );
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `inventory-backup-${workspace.id}-${backup.exportedAt.slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      updateWorkspaceState({ lastBackupAt: backup.exportedAt });
      setFeedback({ type: "ok", text: t("backupExportSuccess") });
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    } finally {
      setExporting(false);
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!workspace) return;
    setFeedback(null);
    setSavingSettings(true);
    try {
      const clients = getWebFirebaseClients();
      const trimmedUrl = apkUrl.trim();
      await updateWorkspaceSettings(clients, workspace.id, {
        allowNegativeStock,
        androidApkUrl: trimmedUrl,
      });
      updateWorkspaceState({
        allowNegativeStock,
        androidApkUrl: trimmedUrl,
      });
      setFeedback({ type: "ok", text: t("settingsSavedSuccess") });
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-headline">
          {t("backupsTitle")}
        </h1>
        <p className="mt-2 text-sm text-muted">{t("backupsSubtitle")}</p>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2 text-sm ${
            feedback.type === "ok"
              ? "border-line bg-accent-soft text-ink"
              : "border-line bg-warn-soft text-warn"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <section className="rounded-xl border border-line bg-surface p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-heading">
              {t("lastBackupLabel")}
            </h2>
            <p className="mt-0 text-xs text-muted">
              {workspace.lastBackupAt
                ? new Date(workspace.lastBackupAt).toLocaleString()
                : t("neverBackedUpLabel")}
            </p>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportBackup()}
            className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-50"
          >
            {exporting ? t("exportingAllDataButton") : t("exportAllDataButton")}
          </button>
        </div>

        {workspace.lastBackupAt && backupOverdue ? (
          <p className="rounded-xl border border-line bg-warn-soft px-4 py-2 text-xs text-warn">
            {t("backupOverdueLabel")}
          </p>
        ) : null}
      </section>

      <section className="rounded-xl border border-line bg-surface p-6">
        <h2 className="text-heading">
          {t("settingsCardTitle")}
        </h2>

        <form onSubmit={handleSaveSettings} className="mt-4 space-y-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={allowNegativeStock}
              onChange={(e) => setAllowNegativeStock(e.target.checked)}
              className="h-4 w-4 rounded border-field"
            />
            {t("allowNegativeStockLabel")}
          </label>

          <div className="border-t border-line pt-4">
            <h3 className="text-sm font-semibold text-ink">
              {t("androidAppCardTitle")}
            </h3>
            <p className="mt-0 text-xs text-muted">
              {t("androidAppCardSubtitle")}
            </p>
            <label
              htmlFor="apkUrl"
              className="mt-4 block text-xs font-medium text-ink"
            >
              {t("androidApkUrlLabel")}
            </label>
            <input
              id="apkUrl"
              type="url"
              placeholder={t("androidApkUrlPlaceholder")}
              value={apkUrl}
              onChange={(e) => setApkUrl(e.target.value)}
              className="mt-2 w-full rounded-xl border border-field px-4 py-2 text-sm focus:border-accent focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-50"
          >
            {savingSettings ? t("savingButton") : t("saveSettingsButton")}
          </button>
        </form>

        <div className="mt-6 border-t border-line pt-6 text-center">
          {savedApkUrl ? (
            <div className="flex flex-col items-center gap-4">
              <canvas ref={qrCanvasRef} aria-label={savedApkUrl} />
              <p className="text-xs text-muted">
                {t("scanToInstallApkHint")}
              </p>
              <a
                href={savedApkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium text-ink underline break-all"
              >
                {savedApkUrl}
              </a>
            </div>
          ) : (
            <p className="text-xs text-muted">{t("noApkUrlHint")}</p>
          )}
        </div>
      </section>
    </div>
  );
}

export default function BackupsPage() {
  return (
    <ProtectedLayout>
      <BackupsContent />
    </ProtectedLayout>
  );
}

