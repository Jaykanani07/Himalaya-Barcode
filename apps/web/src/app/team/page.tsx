"use client";

import { useEffect, useState, type FormEvent } from "react";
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
  updateTeamMember,
  assignedRoleId,
  type Role,
  type User,
} from "@himalaya/shared";
import { AccessDenied } from "@/components/AccessDenied";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { ResetPasswordModal } from "@/components/ResetPasswordModal";
import { useToast } from "@/components/Toast";
import {
  Button,
  EmptyState,
  Field,
  Modal,
  ModalActions,
  PageHeader,
  ScrollList,
  SkeletonList,
  Switch,
  inputClass,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";

const BATCH = 12;

function TeamContent() {
  const { user, workspace, isSuperAdmin } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<{ users: User[]; roles: Role[] } | null>(null);
  const [version, setVersion] = useState(0);
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(BATCH);
  const [editing, setEditing] = useState<{ member: User | null } | null>(null);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canView = canAny(user, ["view_team", "manage_admins"]);
  const workspaceId = workspace?.id;

  useEffect(() => {
    if (!canView || !workspaceId) return;
    let cancelled = false;
    const clients = getWebFirebaseClients();
    Promise.all([
      listWorkspaceUsers(clients, workspaceId),
      listWorkspaceRoles(clients, workspaceId),
    ])
      .then(([users, roles]) => !cancelled && setData({ users, roles }))
      .catch((err) => {
        if (cancelled) return;
        setData({ users: [], roles: [] });
        toast("err", mapAuthError(err));
      });
    return () => {
      cancelled = true;
    };
  }, [canView, workspaceId, version, toast]);

  if (!user || !workspace) return null;
  if (!canView) return <AccessDenied />;

  // Only a super admin may create or change admins and team managers.
  const assignable = (data?.roles ?? []).filter(
    (r) =>
      isSuperAdmin ||
      (!isPrivilegedPermissions(r.permissions) &&
        assignedRoleId(r, workspace.id) !== "admin")
  );
  const manageable = (member: User) =>
    member.id !== user.id &&
    (isSuperAdmin ||
      (!isPrivilegedPermissions(member.permissions) &&
        member.roleId !== "admin" &&
        member.roleId !== "superAdmin"));

  const needle = search.trim().toLowerCase();
  const members = (data?.users ?? []).filter((m) =>
    `${m.displayName} ${m.loginId}`.toLowerCase().includes(needle)
  );
  const active = (data?.users ?? []).filter((m) => m.active);
  const admins = active.filter((m) => m.roleId === "admin").length;
  const seats = [
    { label: t("adminsLabel"), used: admins, max: workspace.maxAdmins },
    { label: t("employeesLabel"), used: active.length - admins, max: workspace.maxEmployees },
  ];

  async function run(action: () => Promise<unknown>, done: string): Promise<boolean> {
    try {
      await action();
      setVersion((v) => v + 1);
      toast("ok", done);
      return true;
    } catch (err) {
      toast("err", mapAuthError(err));
      return false;
    }
  }

  async function setActive(member: User, next: boolean) {
    setBusyId(member.id);
    await run(
      () => setUserActiveStatus(getWebFirebaseClients(), workspace!.id, member.id, next),
      t("userUpdatedSuccess")
    );
    setBusyId(null);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("teamTitle")}
        subtitle={t("teamSubtitle")}
        action={
          can(user, "add_member") ? (
            <Button disabled={!data} onClick={() => setEditing({ member: null })}>
              + {t("addMemberButton")}
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-2 gap-4 sm:max-w-md">
        {seats.map((seat) => (
          <div key={seat.label} className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-label text-muted">{seat.label}</p>
            <p className="text-title tabular-nums">
              {data ? seat.used : "—"}
              {seat.max !== undefined ? (
                <span className="text-base font-normal text-muted"> / {seat.max}</span>
              ) : null}
            </p>
          </div>
        ))}
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setShown(BATCH);
        }}
        placeholder={t("searchTeam")}
        aria-label={t("searchTeam")}
        className={`${inputClass} sm:max-w-md`}
      />

      <section className="rounded-2xl border border-line bg-surface px-4">
        {!data ? (
          <SkeletonList />
        ) : members.length === 0 ? (
          <EmptyState text={t("noMatches")} />
        ) : (
          <ScrollList
            hasMore={shown < members.length}
            onEndReached={() => setShown((n) => n + BATCH)}
          >
            <ul className="divide-y divide-line">
              {members.slice(0, shown).map((member) => (
                <li key={member.id} className="flex flex-wrap items-center gap-4 py-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-heading text-accent">
                    {member.displayName.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-heading">
                      {member.displayName}
                      {member.id === user.id ? (
                        <span className="ml-2 text-xs font-normal text-muted">
                          {t("currentUserTag")}
                        </span>
                      ) : null}
                    </p>
                    <p className="truncate text-sm text-muted">
                      {member.loginId} • {member.roleName}
                      {member.active ? "" : ` • ${t("statusDisabled")}`}
                    </p>
                  </div>
                  {manageable(member) ? (
                    <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                      {can(user, "edit_member") ? (
                        <>
                          <Button variant="secondary" onClick={() => setEditing({ member })}>
                            {t("editButton")}
                          </Button>
                          <Button variant="ghost" onClick={() => setResetTarget(member)}>
                            {t("resetPasswordButton")}
                          </Button>
                        </>
                      ) : null}
                      {can(user, "disable_member") ? (
                        <Switch
                          label={`${t("statusActive")}: ${member.displayName}`}
                          checked={member.active}
                          disabled={busyId === member.id}
                          onChange={(next) => void setActive(member, next)}
                        />
                      ) : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </ScrollList>
        )}
      </section>

      {editing ? (
        <MemberForm
          member={editing.member}
          roles={assignable}
          workspaceId={workspace.id}
          onClose={() => setEditing(null)}
          onSave={({ role, ...values }) =>
            run(
              () =>
                editing.member
                  ? updateTeamMember(getWebFirebaseClients(), workspace.id, editing.member.id, {
                      displayName: values.displayName,
                      role,
                    })
                  : createTeamMember(getWebFirebaseClients(), {
                      ...values,
                      role,
                      workspaceId: workspace.id,
                    }),
              editing.member ? t("userUpdatedSuccess") : t("userCreatedSuccess")
            )
          }
        />
      ) : null}

      {resetTarget ? (
        <ResetPasswordModal
          targetUser={resetTarget}
          onClose={() => setResetTarget(null)}
          onSubmit={(currentPassword, newPassword) =>
            run(
              () =>
                resetTeamMemberPassword(getWebFirebaseClients(), {
                  loginId: resetTarget.loginId,
                  currentPassword,
                  newPassword,
                }),
              t("passwordUpdatedSuccess")
            )
          }
        />
      ) : null}
    </div>
  );
}

function MemberForm({
  member,
  roles,
  workspaceId,
  onClose,
  onSave,
}: {
  member: User | null;
  roles: Role[];
  workspaceId: string;
  onClose: () => void;
  onSave: (values: {
    displayName: string;
    loginId: string;
    password: string;
    role: Role;
  }) => Promise<boolean>;
}) {
  const toast = useToast();
  const [displayName, setDisplayName] = useState(member?.displayName ?? "");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState(
    () =>
      roles.find((r) => assignedRoleId(r, workspaceId) === member?.roleId)?.id ??
      roles[0]?.id ??
      ""
  );
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const role = roles.find((r) => r.id === roleId);
    if (!role) {
      toast("err", t("errorMissingFields"));
      return;
    }
    setBusy(true);
    const ok = await onSave({ displayName, loginId, password, role });
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal title={member ? t("editMemberTitle") : t("addUserTitle")} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t("displayNameLabel")}>
          <input
            required
            value={displayName}
            placeholder={t("displayNamePlaceholder")}
            onChange={(e) => setDisplayName(e.target.value)}
            className={inputClass}
          />
        </Field>
        {member ? null : (
          <>
            <Field label={t("userIdLabel")}>
              <input
                required
                autoCapitalize="none"
                autoComplete="off"
                value={loginId}
                placeholder={t("userIdPlaceholder")}
                onChange={(e) => setLoginId(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label={t("passwordLabel")}>
              <input
                required
                type="password"
                minLength={6}
                autoComplete="new-password"
                value={password}
                placeholder={t("passwordPlaceholder")}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
            </Field>
          </>
        )}
        <Field label={t("roleLabel")}>
          <select value={roleId} onChange={(e) => setRoleId(e.target.value)} className={inputClass}>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </Field>
        <ModalActions
          onCancel={onClose}
          busy={busy}
          submitLabel={member ? t("saveRoleButton") : t("addUserButton")}
        />
      </form>
    </Modal>
  );
}

export default function TeamPage() {
  return (
    <ProtectedLayout>
      <TeamContent />
    </ProtectedLayout>
  );
}
