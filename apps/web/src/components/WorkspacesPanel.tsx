"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  createWorkspace,
  renameWorkspace,
  t,
  type Workspace,
} from "@himalaya/shared";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";

export function WorkspacesPanel() {
  const {
    user,
    workspace: activeWorkspace,
    workspaces,
    selectWorkspace,
    refreshWorkspaces,
  } = useAuth();
  const router = useRouter();

  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [savingRename, setSavingRename] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  if (!user) return null;

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setFeedback(null);
    if (!newName.trim()) {
      setFeedback({ type: "err", text: t("errorMissingFields") });
      return;
    }

    setCreating(true);
    try {
      const clients = getWebFirebaseClients();
      const created = await createWorkspace(clients, user.id, newName);
      setNewName("");
      await refreshWorkspaces();
      selectWorkspace(created);
      setFeedback({ type: "ok", text: t("workspaceCreatedSuccess") });
      router.push("/");
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    } finally {
      setCreating(false);
    }
  }

  function startRename(ws: Workspace) {
    setEditingId(ws.id);
    setEditName(ws.name);
    setFeedback(null);
  }

  async function handleRename(e: FormEvent, wsId: string) {
    e.preventDefault();
    setFeedback(null);
    if (!editName.trim()) {
      setFeedback({ type: "err", text: t("errorMissingFields") });
      return;
    }

    setSavingRename(true);
    try {
      const clients = getWebFirebaseClients();
      await renameWorkspace(clients, wsId, editName);
      setEditingId(null);
      await refreshWorkspaces();
      setFeedback({ type: "ok", text: t("workspaceUpdatedSuccess") });
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    } finally {
      setSavingRename(false);
    }
  }

  function handleOpen(ws: Workspace) {
    selectWorkspace(ws);
    router.push("/");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
          {t("workspacesTitle")}
        </h1>
        <p className="mt-1 text-base text-zinc-600">
          {t("workspacesSubtitle")}
        </p>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-base ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-zinc-900">
          {t("createWorkspaceFormTitle")}
        </h2>
        <form onSubmit={handleCreate} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="newWorkspaceName"
              className="block text-base font-medium text-zinc-800"
            >
              {t("workspaceNameLabel")}
            </label>
            <input
              id="newWorkspaceName"
              type="text"
              placeholder={t("workspaceNamePlaceholder")}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="mt-2 min-h-[48px] w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="min-h-[48px] w-full rounded-xl bg-zinc-900 px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-zinc-700 disabled:opacity-50 sm:w-auto"
          >
            {creating ? t("creatingWorkspaceButton") : t("createWorkspaceButton")}
          </button>
        </form>
      </section>

      <section className="space-y-3">
        {workspaces.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 text-base text-zinc-600">
            {t("noWorkspacesYet")}
          </div>
        ) : (
          workspaces.map((ws) => {
            const isCurrent = activeWorkspace?.id === ws.id;
            const isEditing = editingId === ws.id;

            return (
              <div
                key={ws.id}
                className="rounded-2xl border border-zinc-200 bg-white p-5"
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => void handleRename(e, ws.id)}
                    className="space-y-3"
                  >
                    <label
                      htmlFor={`editWs_${ws.id}`}
                      className="block text-base font-medium text-zinc-800"
                    >
                      {t("workspaceNameLabel")}
                    </label>
                    <input
                      id={`editWs_${ws.id}`}
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="min-h-[48px] w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base text-zinc-900 focus:border-zinc-900 focus:outline-none"
                    />
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="submit"
                        disabled={savingRename}
                        className="min-h-[44px] rounded-xl bg-zinc-900 px-4 py-2.5 text-base font-semibold text-white hover:bg-zinc-700 disabled:opacity-50"
                      >
                        {savingRename
                          ? t("savingButton")
                          : t("saveWorkspaceNameButton")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[44px] rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-base font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        {t("cancelButton")}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold text-zinc-900">
                          {ws.name}
                        </h3>
                        {isCurrent ? (
                          <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-sm font-medium text-emerald-800">
                            {t("activeWorkspaceBadge")}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => startRename(ws)}
                        className="min-h-[44px] rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-base font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        {t("renameWorkspaceButton")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpen(ws)}
                        className="min-h-[44px] rounded-xl bg-zinc-900 px-5 py-2.5 text-base font-semibold text-white hover:bg-zinc-700"
                      >
                        {t("openWorkspaceButton")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

