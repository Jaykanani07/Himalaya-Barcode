"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  can,
  canAny,
  createTeamMember,
  isPrivilegedPermissions,
  listWorkspaceRoles,
  listWorkspaceUsers,
  resetTeamMemberPassword,
  setUserActiveStatus,
  t,
  updateTeamMemberRole,
  type Role,
  type User,
} from "@himalaya/shared";
import { AccessDenied } from "@/components/AccessDenied";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { ResetPasswordModal } from "@/components/ResetPasswordModal";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";

function TeamContent() {
  const { user, workspace } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [resetTarget, setResetTarget] = useState<User | null>(null);

  const isSuperAdmin = can(user, "manage_admins");
  const canManageTeam = canAny(user, ["manage_employees", "manage_admins"]);

  const assignableRoles = useMemo(() => {
    return roles.filter((r) => {
      if (isSuperAdmin) return true;
      return (
        !isPrivilegedPermissions(r.permissions) &&
        !r.id.endsWith("_superAdmin") &&
        !r.id.endsWith("_admin")
      );
    });
  }, [roles, isSuperAdmin]);

  const loadData = useCallback(async () => {
    if (!workspace) return;
    try {
      const clients = getWebFirebaseClients();
      const [uList, rList] = await Promise.all([
        listWorkspaceUsers(clients, workspace.id),
        listWorkspaceRoles(clients, workspace.id),
      ]);
      setUsers(uList);
      setRoles(rList);
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    } finally {
      setLoadingData(false);
    }
  }, [workspace]);

  useEffect(() => {
    if (!canManageTeam || !workspace) return;
    let cancelled = false;
    const clients = getWebFirebaseClients();
    Promise.all([
      listWorkspaceUsers(clients, workspace.id),
      listWorkspaceRoles(clients, workspace.id),
    ])
      .then(([uList, rList]) => {
        if (cancelled) return;
        setUsers(uList);
        setRoles(rList);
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
  }, [canManageTeam, workspace]);

  const effectiveRoleId =
    selectedRoleId && assignableRoles.some((r) => r.id === selectedRoleId)
      ? selectedRoleId
      : assignableRoles[0]?.id ?? "";

  if (!user || !workspace) return null;
  if (!canManageTeam) return <AccessDenied />;

  function canManageTarget(target: User): boolean {
    if (target.id === user?.id) return false;
    if (isSuperAdmin) return true;
    return (
      !isPrivilegedPermissions(target.permissions) &&
      target.roleId !== "superAdmin" &&
      target.roleId !== "admin"
    );
  }

  async function handleAddUser(e: FormEvent) {
    e.preventDefault();
    if (!workspace) return;
    setFeedback(null);

    const role = assignableRoles.find((r) => r.id === effectiveRoleId);
    if (!displayName.trim() || !loginId.trim() || !password || !role) {
      setFeedback({ type: "err", text: t("errorMissingFields") });
      return;
    }
    if (password.length < 6) {
      setFeedback({ type: "err", text: t("errorPasswordTooShort") });
      return;
    }

    setSubmitting(true);
    try {
      const clients = getWebFirebaseClients();
      await createTeamMember(clients, {
        workspaceId: workspace.id,
        loginId,
        displayName,
        password,
        role,
      });
      setDisplayName("");
      setLoginId("");
      setPassword("");
      setFeedback({ type: "ok", text: t("userCreatedSuccess") });
      await loadData();
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(target: User) {
    setFeedback(null);
    try {
      const clients = getWebFirebaseClients();
      await setUserActiveStatus(clients, target.id, !target.active);
      setFeedback({ type: "ok", text: t("userUpdatedSuccess") });
      await loadData();
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    }
  }

  async function handleRoleChange(target: User, roleDocId: string) {
    if (!workspace) return;
    const role = assignableRoles.find((r) => r.id === roleDocId);
    if (!role) return;
    setFeedback(null);
    try {
      const clients = getWebFirebaseClients();
      await updateTeamMemberRole(clients, target.id, workspace.id, role);
      setFeedback({ type: "ok", text: t("userUpdatedSuccess") });
      await loadData();
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    }
  }

  async function handleResetPassword(
    currentPassword: string,
    newPassword: string
  ): Promise<boolean> {
    if (!workspace || !resetTarget) return false;
    setFeedback(null);
    try {
      const clients = getWebFirebaseClients();
      await resetTeamMemberPassword(clients, {
        loginId: resetTarget.loginId,
        currentPassword,
        newPassword,
      });
      setFeedback({ type: "ok", text: t("passwordUpdatedSuccess") });
      return true;
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
      return false;
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("teamTitle")}
        </h1>
        <p className="mt-1 text-sm text-zinc-600">{t("teamSubtitle")}</p>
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
          {t("addUserTitle")}
        </h2>
        <form
          onSubmit={handleAddUser}
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <div>
            <label
              htmlFor="teamDisplayName"
              className="block text-xs font-medium text-zinc-700"
            >
              {t("displayNameLabel")}
            </label>
            <input
              id="teamDisplayName"
              type="text"
              placeholder={t("displayNamePlaceholder")}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 min-h-[48px] w-full rounded-xl border border-zinc-300 px-4 py-3 text-base focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="teamLoginId"
              className="block text-base font-medium text-zinc-700"
            >
              {t("userIdLabel")}
            </label>
            <input
              id="teamLoginId"
              type="text"
              placeholder={t("userIdPlaceholder")}
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              className="mt-1 min-h-[48px] w-full rounded-xl border border-zinc-300 px-4 py-3 text-base focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="teamPassword"
              className="block text-base font-medium text-zinc-700"
            >
              {t("passwordLabel")}
            </label>
            <input
              id="teamPassword"
              type="password"
              placeholder={t("passwordPlaceholder")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 min-h-[48px] w-full rounded-xl border border-zinc-300 px-4 py-3 text-base focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="teamRole"
              className="block text-base font-medium text-zinc-700"
            >
              {t("roleLabel")}
            </label>
            <select
              id="teamRole"
              value={effectiveRoleId}
              onChange={(e) => setSelectedRoleId(e.target.value)}
              className="mt-1 min-h-[48px] w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base focus:border-zinc-900 focus:outline-none"
            >
              {assignableRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={submitting || assignableRoles.length === 0}
              className="min-h-[48px] w-full rounded-xl bg-zinc-900 px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-zinc-700 disabled:opacity-50 sm:w-auto"
            >
              {submitting ? t("addingUserButton") : t("addUserButton")}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-base font-semibold text-zinc-900">
          {t("usersListTitle")}
        </h2>
        {loadingData ? (
          <p className="mt-4 text-sm text-zinc-500">{t("loadingText")}</p>
        ) : (
          <div className="mt-4 divide-y divide-zinc-100">
            {users.map((member) => {
              const editable = canManageTarget(member);
              const matchingRoleDoc = roles.find(
                (r) =>
                  r.id === member.roleId ||
                  r.id === `${workspace.id}_${member.roleId}`
              );
              return (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-900">
                        {member.displayName}
                      </span>
                      <span className="font-mono text-xs text-zinc-500">
                        ({member.loginId})
                      </span>
                      {member.id === user.id ? (
                        <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600">
                          {t("currentUserTag")}
                        </span>
                      ) : null}
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium ${
                          member.active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {member.active
                          ? t("statusActive")
                          : t("statusDisabled")}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {member.roleName}
                    </p>
                  </div>

                  {editable ? (
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                      <select
                        aria-label={t("changeRoleLabel")}
                        value={matchingRoleDoc?.id ?? ""}
                        onChange={(e) =>
                          void handleRoleChange(member, e.target.value)
                        }
                        className="min-h-[44px] rounded-xl border border-zinc-300 bg-white px-3 py-2 text-base"
                      >
                        {assignableRoles.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => setResetTarget(member)}
                        className="min-h-[44px] rounded-xl border border-zinc-300 px-4 py-2 text-base font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        {t("resetPasswordButton")}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleActive(member)}
                        className="min-h-[44px] rounded-xl border border-zinc-300 px-4 py-2 text-base font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        {member.active
                          ? t("disableButton")
                          : t("enableButton")}
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {resetTarget ? (
        <ResetPasswordModal
          targetUser={resetTarget}
          onClose={() => setResetTarget(null)}
          onSubmit={handleResetPassword}
        />
      ) : null}
    </div>
  );
}

export default function TeamPage() {
  return (
    <ProtectedLayout>
      <TeamContent />
    </ProtectedLayout>
  );
}

