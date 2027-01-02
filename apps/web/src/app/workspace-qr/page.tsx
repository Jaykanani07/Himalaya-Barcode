"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  can,
  encodeWorkspaceQrPayload,
  regenerateWorkspaceQrVersion,
  t,
} from "@himalaya/shared";
import { AccessDenied } from "@/components/AccessDenied";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";

function WorkspaceQrContent() {
  const { user, workspace, updateWorkspaceState } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const isSuperAdmin = can(user, "manage_admins");
  const qrPayload = workspace
    ? encodeWorkspaceQrPayload(workspace.id, workspace.qrVersion)
    : "";

  useEffect(() => {
    if (!canvasRef.current || !qrPayload || !isSuperAdmin) return;
    void QRCode.toCanvas(canvasRef.current, qrPayload, {
      width: 260,
      margin: 2,
      color: {
        dark: "#000000",
        light: "#ffffff",
      },
    });
  }, [qrPayload, isSuperAdmin]);

  if (!user || !workspace) return null;
  if (!isSuperAdmin) return <AccessDenied />;

  async function handleRegenerate() {
    if (!workspace) return;
    setFeedback(null);
    setRegenerating(true);
    try {
      const clients = getWebFirebaseClients();
      const nextVersion = await regenerateWorkspaceQrVersion(
        clients,
        workspace.id
      );
      updateWorkspaceState({ qrVersion: nextVersion });
      setFeedback({ type: "ok", text: t("qrRegeneratedSuccess") });
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    } finally {
      setRegenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <h1 className="text-headline">
          {t("workspaceQrTitle")}
        </h1>
        <p className="mt-2 text-base text-muted">{t("workspaceQrOptionalHint")}</p>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`rounded-xl border px-4 py-4 text-base print:hidden ${
            feedback.type === "ok"
              ? "border-line bg-accent-soft text-ink"
              : "border-line bg-warn-soft text-warn"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="flex flex-col items-center rounded-2xl border border-line bg-surface p-6 text-center print:border-0">
        <p className="text-heading">{workspace.name}</p>
        <p className="mt-2 text-sm text-muted">
          {t("workspaceQrVersionLabel")}: v{workspace.qrVersion}
        </p>

        <div className="mt-6 rounded-xl border border-line bg-surface p-4">
          <canvas ref={canvasRef} aria-label={qrPayload} />
        </div>

        <p className="mt-4 text-xs text-muted">
          {t("workspaceQrPayloadLabel")}:{" "}
          <code className="rounded bg-page px-2 py-0 font-mono text-ink">
            {qrPayload}
          </code>
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-4 print:hidden">
          <button
            type="button"
            disabled={regenerating}
            onClick={() => void handleRegenerate()}
            className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
          >
            {regenerating
              ? t("regeneratingQrButton")
              : t("regenerateQrButton")}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-xl border border-field px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-accent-soft"
          >
            {t("printQrButton")}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function WorkspaceQrPage() {
  return (
    <ProtectedLayout>
      <WorkspaceQrContent />
    </ProtectedLayout>
  );
}

