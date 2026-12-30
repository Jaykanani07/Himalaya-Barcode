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
    <div className="mt-6 border-t border-zinc-200 pt-5">
      <p className="text-sm font-medium text-zinc-700">
        {usingEmulators ? t("firebaseEmulatorLabel") : t("firebaseLiveLabel")}
      </p>
      <button
        type="button"
        onClick={handleTest}
        disabled={running}
        className="mt-3 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-50"
      >
        {running ? t("testWorkspaceRunning") : t("testWorkspaceButton")}
      </button>
      {status ? (
        <p className="mt-3 rounded bg-zinc-100 px-3 py-2 font-mono text-xs text-zinc-800">
          {status}
        </p>
      ) : null}
    </div>
  );
}

