"use client";

import { useState } from "react";
import { t, testWorkspaceRoundTrip } from "@himalaya/shared";
import { getWebFirebaseClients } from "@/lib/firebase";

export function FirebaseEmulatorCheck() {
  const [status, setStatus] = useState<string>("");
  const [running, setRunning] = useState(false);

  const usingEmulators =
    process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true";

  async function handleTest() {
    setRunning(true);
    setStatus(t("testWorkspaceRunning"));
    try {
      const { db } = getWebFirebaseClients();
      const workspace = await testWorkspaceRoundTrip(
        db,
        "step3-web-workspace"
      );
      setStatus(
        `${t("testWorkspaceSuccess")}: ${workspace.name} (${workspace.id})`
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setStatus(`${t("testWorkspaceFailed")}: ${message}`);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="mt-6 border-t border-line pt-6">
      <p className="text-sm font-medium text-ink">
        {usingEmulators ? t("firebaseEmulatorLabel") : t("firebaseLiveLabel")}
      </p>
      <button
        type="button"
        onClick={handleTest}
        disabled={running}
        className="mt-4 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
      >
        {running ? t("testWorkspaceRunning") : t("testWorkspaceButton")}
      </button>
      {status ? (
        <p className="mt-4 rounded bg-page px-4 py-2 font-mono text-xs text-ink">
          {status}
        </p>
      ) : null}
    </div>
  );
}

