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
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("workspaceQrTitle")}
        </h1>
        <p className="mt-1 text-sm text-zinc-600">{t("workspaceQrSubtitle")}</p>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`rounded-lg border px-4 py-2.5 text-sm print:hidden ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="flex flex-col items-center rounded-xl border border-zinc-200 bg-white p-8 text-center print:border-0">
        <p className="text-lg font-semibold text-zinc-900">{workspace.name}</p>
        <p className="mt-1 font-mono text-xs text-zinc-500">
          {t("workspaceIdLabel")}: {workspace.id} •{" "}
          {t("workspaceQrVersionLabel")}: v{workspace.qrVersion}
        </p>

        <div className="mt-5 rounded-xl border border-zinc-200 bg-white p-4">
          <canvas ref={canvasRef} aria-label={qrPayload} />
        </div>

        <p className="mt-4 text-xs text-zinc-500">
          {t("workspaceQrPayloadLabel")}:{" "}
          <code className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-zinc-800">
            {qrPayload}
          </code>
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3 print:hidden">
          <button
            type="button"
            disabled={regenerating}
            onClick={() => void handleRegenerate()}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-50"
          >
            {regenerating
              ? t("regeneratingQrButton")
              : t("regenerateQrButton")}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100"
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

