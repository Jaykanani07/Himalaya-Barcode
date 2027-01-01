"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  can,
  createCustomRole,
  deleteCustomRole,
  listWorkspaceRoles,
  listWorkspaceUsers,
  t,
  updateCustomRole,
  type Permission,
  type Role,
  type User,
} from "@himalaya/shared";
import { AccessDenied } from "@/components/AccessDenied";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import {
  permissionLabel,
  RolePermissionCheckboxes,
} from "@/components/RolePermissionCheckboxes";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";

function RolesContent() {
  const { user, workspace } = useAuth();
  const [roles, setRoles] = useState<Role[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [newName, setNewName] = useState("");
  const [newPerms, setNewPerms] = useState<Permission[]>(["scan_product"]);
  const [creating, setCreating] = useState(false);

  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPerms, setEditPerms] = useState<Permission[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const isSuperAdmin = can(user, "manage_admins");

  const loadData = useCallback(async () => {
    if (!workspace) return;
    try {
      const clients = getWebFirebaseClients();
      const [rList, uList] = await Promise.all([
        listWorkspaceRoles(clients, workspace.id),
        listWorkspaceUsers(clients, workspace.id),
      ]);
      setRoles(rList);
      setUsers(uList);
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    } finally {
      setLoadingData(false);
    }
  }, [workspace]);

  useEffect(() => {
    if (!isSuperAdmin || !workspace) return;
    let cancelled = false;
    const clients = getWebFirebaseClients();
    Promise.all([
      listWorkspaceRoles(clients, workspace.id),
      listWorkspaceUsers(clients, workspace.id),
    ])
      .then(([rList, uList]) => {
        if (cancelled) return;
        setRoles(rList);
        setUsers(uList);
      })
      .catch((err) => {
        if (!cancelled) {
          setFeedback({ type: "err", text: mapAuthError(err) });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingData(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin, workspace]);

  if (!user || !workspace) return null;
  if (!isSuperAdmin) return <AccessDenied />;

  async function handleCreateRole(e: FormEvent) {
    e.preventDefault();
    if (!workspace) return;
    setFeedback(null);
    if (!newName.trim()) {
      setFeedback({ type: "err", text: t("errorMissingFields") });
      return;
    }

    setCreating(true);
    try {
      const clients = getWebFirebaseClients();
      await createCustomRole(clients, workspace.id, newName, newPerms);
      setNewName("");
      setNewPerms(["scan_product"]);
      setFeedback({ type: "ok", text: t("roleCreatedSuccess") });
      await loadData();
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    } finally {
      setCreating(false);
    }
  }

  function startEdit(role: Role) {
    setEditingRoleId(role.id);
    setEditName(role.name);
    setEditPerms([...role.permissions]);
  }

  async function handleSaveEdit(roleId: string) {
    if (!workspace) return;
    setFeedback(null);
    setSavingEdit(true);
    try {
      const clients = getWebFirebaseClients();
      await updateCustomRole(
        clients,
        workspace.id,
        roleId,
        editName,
        editPerms
      );
      setEditingRoleId(null);
      setFeedback({ type: "ok", text: t("roleUpdatedSuccess") });
      await loadData();
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(role: Role) {
    setFeedback(null);
    const assigned = users.some((u) => u.roleId === role.id);
    if (assigned) {
      setFeedback({ type: "err", text: t("roleInUseError") });
      return;
    }

    try {
      const clients = getWebFirebaseClients();
      await deleteCustomRole(clients, role.id);
      setFeedback({ type: "ok", text: t("roleDeletedSuccess") });
      await loadData();
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("rolesTitle")}
        </h1>
        <p className="mt-1 text-sm text-zinc-600">{t("rolesSubtitle")}</p>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`rounded-lg border px-4 py-2.5 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <section className="rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-base font-semibold text-zinc-900">
          {t("createRoleTitle")}
        </h2>
        <form onSubmit={handleCreateRole} className="mt-4 space-y-4">
          <div className="max-w-sm">
            <label
              htmlFor="customRoleName"
              className="block text-xs font-medium text-zinc-700"
            >
              {t("roleNameLabel")}
            </label>
            <input
              id="customRoleName"
              type="text"
              placeholder={t("roleNamePlaceholder")}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-zinc-700">
              {t("permissionsLabel")}
            </p>
            <RolePermissionCheckboxes
              selected={newPerms}
              onChange={setNewPerms}
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            {creating ? t("creatingRoleButton") : t("createRoleButton")}
          </button>
        </form>
      </section>

      <section className="space-y-3">
        {loadingData ? (
          <p className="text-sm text-zinc-500">{t("loadingText")}</p>
        ) : (
          roles.map((role) => {
            const isEditing = editingRoleId === role.id;
            return (
              <div
                key={role.id}
                className="rounded-xl border border-zinc-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold text-zinc-900">
                      {role.name}
                    </h3>
                    <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600">
                      {role.isBuiltIn ? t("builtInBadge") : t("customBadge")}
                    </span>
                  </div>

                  {!role.isBuiltIn && !isEditing ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(role)}
                        className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        {t("editRoleButton")}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(role)}
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        {t("deleteRoleButton")}
                      </button>
                    </div>
                  ) : null}
                </div>

                {isEditing ? (
                  <div className="mt-4 space-y-3 border-t border-zinc-100 pt-4">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full max-w-sm rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                    <RolePermissionCheckboxes
                      selected={editPerms}
                      onChange={setEditPerms}
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => void handleSaveEdit(role.id)}
                        className="rounded-lg bg-zinc-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
                      >
                        {savingEdit ? t("savingButton") : t("saveRoleButton")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingRoleId(null)}
                        className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        {t("cancelButton")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {role.permissions.map((perm) => (
                      <span
                        key={perm}
                        className="rounded-md bg-zinc-100 px-2.5 py-1 text-xs text-zinc-700"
                      >
                        {permissionLabel(perm)}
                      </span>
                    ))}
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

export default function RolesPage() {
  return (
    <ProtectedLayout>
      <RolesContent />
    </ProtectedLayout>
  );
}

