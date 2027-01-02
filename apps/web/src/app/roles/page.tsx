"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  assignedRoleId,
  can,
  createCustomRole,
  deleteCustomRole,
  listWorkspaceRoles,
  listWorkspaceUsers,
  t,
  updateCustomRole,
  type Permission,
  type Role,
  type RoleDetails,
  type User,
} from "@himalaya/shared";
import { AccessDenied } from "@/components/AccessDenied";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import {
  permissionFullLabel,
  RolePermissionCheckboxes,
} from "@/components/RolePermissionCheckboxes";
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
  inputClass,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";

const BATCH = 12;

function RolesContent() {
  const { user, workspace } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<{ roles: Role[]; users: User[] } | null>(null);
  const [version, setVersion] = useState(0);
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(BATCH);
  const [editing, setEditing] = useState<{ role: Role | null } | null>(null);
  const [removing, setRemoving] = useState<Role | null>(null);
  const [busy, setBusy] = useState(false);

  const canManage = can(user, "manage_admins");
  const workspaceId = workspace?.id;

  useEffect(() => {
    if (!canManage || !workspaceId) return;
    let cancelled = false;
    const clients = getWebFirebaseClients();
    Promise.all([
      listWorkspaceRoles(clients, workspaceId),
      listWorkspaceUsers(clients, workspaceId),
    ])
      .then(([roles, users]) => !cancelled && setData({ roles, users }))
      .catch((err) => {
        if (cancelled) return;
        setData({ roles: [], users: [] });
        toast("err", mapAuthError(err));
      });
    return () => {
      cancelled = true;
    };
  }, [canManage, workspaceId, version, toast]);

  if (!user || !workspace) return null;
  if (!canManage) return <AccessDenied />;

  const needle = search.trim().toLowerCase();
  const roles = (data?.roles ?? []).filter((r) => r.name.toLowerCase().includes(needle));
  const memberCount = (role: Role) =>
    (data?.users ?? []).filter((u) => u.roleId === assignedRoleId(role, workspace.id)).length;

  async function run(action: () => Promise<void>, done: string): Promise<boolean> {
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

  async function confirmDelete() {
    if (!removing) return;
    if (memberCount(removing) > 0) {
      toast("err", t("roleInUseError"));
    } else {
      setBusy(true);
      await run(
        () => deleteCustomRole(getWebFirebaseClients(), removing.id),
        t("roleDeletedSuccess")
      );
      setBusy(false);
    }
    setRemoving(null);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("rolesTitle")}
        subtitle={t("rolesSubtitle")}
        action={<Button onClick={() => setEditing({ role: null })}>+ {t("createRoleButton")}</Button>}
      />
      <input
        type="search"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setShown(BATCH);
        }}
        placeholder={t("searchRoles")}
        aria-label={t("searchRoles")}
        className={`${inputClass} sm:max-w-md`}
      />

      <section className="rounded-2xl border border-line bg-surface px-4">
        {!data ? (
          <SkeletonList />
        ) : roles.length === 0 ? (
          <EmptyState text={t("noMatches")} />
        ) : (
          <ScrollList
            hasMore={shown < roles.length}
            onEndReached={() => setShown((n) => n + BATCH)}
          >
            <ul className="divide-y divide-line">
              {roles.slice(0, shown).map((role) => (
                <li key={role.id} className="space-y-2 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-heading">
                        {role.name}
                        <span className="ml-2 rounded-full bg-page px-2 py-1 text-xs font-normal text-muted">
                          {role.isBuiltIn ? t("builtInBadge") : t("customBadge")}
                        </span>
                      </p>
                      <p className="text-sm text-muted">
                        {t("module_team")}: {memberCount(role)}
                        {role.description ? ` • ${role.description}` : ""}
                      </p>
                    </div>
                    {role.isBuiltIn ? null : (
                      <div className="flex gap-2">
                        <Button variant="secondary" onClick={() => setEditing({ role })}>
                          {t("editRoleButton")}
                        </Button>
                        <Button variant="danger" onClick={() => setRemoving(role)}>
                          {t("deleteRoleButton")}
                        </Button>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {role.permissions.map((perm) => (
                      <span key={perm} className="rounded-xl bg-page px-2 py-1 text-xs">
                        {permissionFullLabel(perm)}
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </ScrollList>
        )}
      </section>

      {editing ? (
        <RoleForm
          role={editing.role}
          hiddenModules={workspace.disabledModules}
          onClose={() => setEditing(null)}
          onSave={(details) =>
            run(
              () =>
                editing.role
                  ? updateCustomRole(getWebFirebaseClients(), workspace.id, editing.role, details)
                  : createCustomRole(getWebFirebaseClients(), workspace.id, details),
              editing.role ? t("roleUpdatedSuccess") : t("roleCreatedSuccess")
            )
          }
        />
      ) : null}

      {removing ? (
        <Modal title={`${t("deleteRoleButton")}: ${removing.name}`} onClose={() => setRemoving(null)}>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              {t("cancelButton")}
            </Button>
            <Button variant="danger" busy={busy} onClick={() => void confirmDelete()}>
              {t("deleteRoleButton")}
            </Button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function RoleForm({
  role,
  hiddenModules,
  onClose,
  onSave,
}: {
  role: Role | null;
  hiddenModules: Parameters<typeof RolePermissionCheckboxes>[0]["hiddenModules"];
  onClose: () => void;
  onSave: (details: RoleDetails) => Promise<boolean>;
}) {
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [permissions, setPermissions] = useState<Permission[]>(
    role?.permissions ?? ["scan_product"]
  );
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await onSave({ name, description, permissions });
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal wide title={role ? t("editRoleButton") : t("createRoleTitle")} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t("roleNameLabelText")}>
          <input
            required
            maxLength={50}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label={t("roleDescriptionLabel")}>
          <input
            maxLength={200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={inputClass}
          />
        </Field>
        <RolePermissionCheckboxes
          selected={permissions}
          onChange={setPermissions}
          hiddenModules={hiddenModules}
        />
        <ModalActions
          onCancel={onClose}
          busy={busy}
          submitLabel={role ? t("saveRoleButton") : t("createRoleButton")}
        />
      </form>
    </Modal>
  );
}

export default function RolesPage() {
  return (
    <ProtectedLayout>
      <RolesContent />
    </ProtectedLayout>
  );
}
