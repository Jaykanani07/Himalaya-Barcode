"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  MODULES,
  OPTIONAL_MODULES,
  createTeamMember,
  createWorkspace,
  listWorkspaceRoles,
  setWorkspaceEnabled,
  setWorkspaceModules,
  t,
  updateWorkspaceDetails,
  type ModuleKey,
  type TranslationKey,
  type Workspace,
  type WorkspaceDetails,
} from "@himalaya/shared";
import { BrandMark, Icon } from "@/components/Icon";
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
type Tab = "all" | "active" | "inactive";
type Dialog =
  | { kind: "form"; workspace: Workspace | null }
  | { kind: "admin"; workspace: Workspace }
  | { kind: "modules"; workspace: Workspace }
  | null;

const isEnabled = (ws: Workspace) => ws.enabled !== false;

/** Only web addresses become links, never script or file addresses. */
function webLink(raw?: string): string | null {
  const value = raw?.trim();
  if (!value) return null;
  const url = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
  return /^https?:\/\//i.test(url) ? url : null;
}

/** Shrinks a picked image so it fits inside the workspace document. */
async function shrinkLogo(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 192 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  const png = canvas.toDataURL("image/png");
  return png.length <= 140000 ? png : canvas.toDataURL("image/jpeg", 0.8);
}

export function WorkspacesPanel() {
  const { user, workspaces, selectWorkspace, refreshWorkspaces } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [shown, setShown] = useState(BATCH);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    refreshWorkspaces()
      .catch((err) => toast("err", mapAuthError(err)))
      .finally(() => setLoading(false));
  }, [refreshWorkspaces, toast]);

  if (!user) return null;

  const counts: Record<Tab, number> = {
    all: workspaces.length,
    active: workspaces.filter(isEnabled).length,
    inactive: workspaces.filter((ws) => !isEnabled(ws)).length,
  };
  const needle = search.trim().toLowerCase();
  const matching = workspaces.filter(
    (ws) =>
      (tab === "all" || isEnabled(ws) === (tab === "active")) &&
      (!needle || `${ws.name} ${ws.address ?? ""}`.toLowerCase().includes(needle))
  );

  function open(ws: Workspace) {
    selectWorkspace(ws);
    router.push("/");
  }

  async function run(action: () => Promise<unknown>, done: string): Promise<boolean> {
    try {
      await action();
      await refreshWorkspaces();
      toast("ok", done);
      return true;
    } catch (err) {
      toast("err", mapAuthError(err));
      return false;
    }
  }

  async function toggle(ws: Workspace, enabled: boolean) {
    setBusyId(ws.id);
    await run(
      () => setWorkspaceEnabled(getWebFirebaseClients(), ws.id, enabled),
      t("workspaceUpdatedSuccess")
    );
    setBusyId(null);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("workspacesTitle")}
        subtitle={t("workspacesSubtitle")}
        action={
          <Button onClick={() => setDialog({ kind: "form", workspace: null })}>
            + {t("addWorkspaceButton")}
          </Button>
        }
      />

      <input
        type="search"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setShown(BATCH);
        }}
        placeholder={t("searchWorkspaces")}
        aria-label={t("searchWorkspaces")}
        className={`${inputClass} sm:max-w-md`}
      />

      <div className="flex gap-6 overflow-x-auto border-b border-line">
        {(["all", "active", "inactive"] as const).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key);
              setShown(BATCH);
            }}
            className={`flex min-h-12 items-center gap-2 whitespace-nowrap border-b-2 text-label ${tab === key ? "border-accent text-accent" : "border-transparent text-muted"}`}
          >
            {t(`${key}Tab` as TranslationKey)}
            <span className="rounded-full bg-accent-soft px-2 text-xs">{counts[key]}</span>
          </button>
        ))}
      </div>

      {loading && workspaces.length === 0 ? (
        <SkeletonList />
      ) : matching.length === 0 ? (
        <EmptyState text={needle || tab !== "all" ? t("noMatches") : t("noWorkspacesYet")} />
      ) : (
        <ScrollList
          className="max-h-[72vh]"
          hasMore={shown < matching.length}
          onEndReached={() => setShown((n) => n + BATCH)}
        >
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {matching.slice(0, shown).map((ws) => {
              const link = webLink(ws.website);
              return (
                <article
                  key={ws.id}
                  className="relative flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface p-4 text-center transition-colors hover:border-accent"
                >
                  <button
                    type="button"
                    onClick={() => open(ws)}
                    aria-label={`${t("openWorkspaceButton")}: ${ws.name}`}
                    className="absolute inset-0 rounded-2xl"
                  />
                  <div className="relative flex w-full justify-end">
                    {(
                      [
                        ["admin", "key", "addAdminTitle"],
                        ["modules", "settings", "manageModulesAction"],
                        ["form", "edit", "editWorkspaceTitle"],
                      ] as const
                    ).map(([kind, icon, label]) => (
                      <button
                        key={kind}
                        type="button"
                        title={t(label)}
                        aria-label={`${t(label)}: ${ws.name}`}
                        onClick={() => setDialog({ kind, workspace: ws })}
                        className="flex h-12 w-12 items-center justify-center rounded-xl text-muted hover:bg-accent-soft hover:text-accent"
                      >
                        <Icon name={icon} />
                      </button>
                    ))}
                  </div>
                  {ws.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={ws.logo} alt="" loading="lazy" className="h-16 max-w-40 object-contain" />
                  ) : (
                    <div className="flex h-16 items-center">
                      <BrandMark className="h-8 text-accent" />
                    </div>
                  )}
                  <h2 className="max-w-full truncate text-heading">{ws.name}</h2>
                  <p className="max-w-full truncate text-sm text-muted">{ws.address || "—"}</p>
                  {link ? (
                    <a
                      href={link}
                      target="_blank"
                      rel="noreferrer"
                      className="relative max-w-full truncate text-sm text-accent"
                    >
                      {ws.website}
                    </a>
                  ) : null}
                  <div className="relative mt-2 flex items-center gap-2">
                    <span
                      className={`rounded-full px-4 py-1 text-xs font-semibold ${isEnabled(ws) ? "bg-ink text-white" : "bg-warn-soft text-warn"}`}
                    >
                      {isEnabled(ws) ? t("enabledLabel") : t("disabledLabel")}
                    </span>
                    <Switch
                      label={`${t("enabledLabel")}: ${ws.name}`}
                      checked={isEnabled(ws)}
                      disabled={busyId === ws.id}
                      onChange={(next) => void toggle(ws, next)}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        </ScrollList>
      )}

      {dialog?.kind === "form" ? (
        <WorkspaceForm
          workspace={dialog.workspace}
          onClose={() => setDialog(null)}
          onSave={(details, admin) =>
            run(
              () =>
                dialog.workspace
                  ? updateWorkspaceDetails(getWebFirebaseClients(), dialog.workspace.id, details)
                  : createWorkspace(getWebFirebaseClients(), user.id, details, admin),
              dialog.workspace ? t("workspaceUpdatedSuccess") : t("workspaceCreatedSuccess")
            )
          }
        />
      ) : null}

      {dialog?.kind === "admin" ? (
        <AdminForm
          onClose={() => setDialog(null)}
          title={`${t("addAdminTitle")} — ${dialog.workspace.name}`}
          onSave={(admin) =>
            run(async () => {
              const clients = getWebFirebaseClients();
              const roles = await listWorkspaceRoles(clients, dialog.workspace.id);
              const role = roles.find((r) => r.id === `${dialog.workspace.id}_admin`);
              if (!role) throw new Error("INVALID_TEAM_MEMBER_FIELDS");
              await createTeamMember(clients, { ...admin, workspaceId: dialog.workspace.id, role });
            }, t("userCreatedSuccess"))
          }
        />
      ) : null}

      {dialog?.kind === "modules" ? (
        <ModulesForm
          workspace={dialog.workspace}
          onClose={() => setDialog(null)}
          onSave={(off) =>
            run(
              () => setWorkspaceModules(getWebFirebaseClients(), dialog.workspace.id, off),
              t("moduleStateSaved")
            )
          }
        />
      ) : null}
    </div>
  );
}

type Admin = { displayName: string; loginId: string; password: string };
const NO_ADMIN: Admin = { displayName: "", loginId: "", password: "" };

function AdminFields({ value, onChange }: { value: Admin; onChange: (next: Admin) => void }) {
  return (
    <>
      <Field label={t("displayNameLabel")}>
        <input
          required
          value={value.displayName}
          placeholder={t("displayNamePlaceholder")}
          onChange={(e) => onChange({ ...value, displayName: e.target.value })}
          className={inputClass}
        />
      </Field>
      <Field label={t("userIdLabel")}>
        <input
          required
          autoCapitalize="none"
          autoComplete="off"
          value={value.loginId}
          placeholder={t("userIdPlaceholder")}
          onChange={(e) => onChange({ ...value, loginId: e.target.value })}
          className={inputClass}
        />
      </Field>
      <Field label={t("passwordLabel")}>
        <input
          required
          type="password"
          minLength={6}
          autoComplete="new-password"
          value={value.password}
          placeholder={t("passwordPlaceholder")}
          onChange={(e) => onChange({ ...value, password: e.target.value })}
          className={inputClass}
        />
      </Field>
    </>
  );
}

function AdminForm({
  title,
  onClose,
  onSave,
}: {
  title: string;
  onClose: () => void;
  onSave: (admin: Admin) => Promise<boolean>;
}) {
  const [admin, setAdmin] = useState(NO_ADMIN);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await onSave(admin);
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <AdminFields value={admin} onChange={setAdmin} />
        <ModalActions onCancel={onClose} busy={busy} submitLabel={t("addUserButton")} />
      </form>
    </Modal>
  );
}

function WorkspaceForm({
  workspace,
  onClose,
  onSave,
}: {
  workspace: Workspace | null;
  onClose: () => void;
  onSave: (details: WorkspaceDetails, admin: Admin) => Promise<boolean>;
}) {
  const toast = useToast();
  const [details, setDetails] = useState<WorkspaceDetails>({
    name: workspace?.name ?? "",
    address: workspace?.address ?? "",
    website: workspace?.website ?? "",
    logo: workspace?.logo ?? "",
    maxAdmins: workspace?.maxAdmins ?? 1,
    maxEmployees: workspace?.maxEmployees ?? 5,
  });
  const [admin, setAdmin] = useState(NO_ADMIN);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<WorkspaceDetails>) => setDetails((d) => ({ ...d, ...patch }));

  async function pickLogo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      set({ logo: await shrinkLogo(file) });
    } catch {
      toast("err", t("logoError"));
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await onSave(details, admin);
    setBusy(false);
    if (ok) onClose();
  }

  const limit = (key: "maxAdmins" | "maxEmployees", min: number, label: string) => (
    <Field label={label}>
      <input
        required
        type="number"
        min={min}
        max={1000}
        value={Number.isNaN(details[key]) ? "" : details[key]}
        onChange={(e) => set({ [key]: e.target.valueAsNumber })}
        className={inputClass}
      />
    </Field>
  );

  return (
    <Modal
      wide
      title={workspace ? t("editWorkspaceTitle") : t("addWorkspaceButton")}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label={t("workspaceNameLabel")}>
          <input
            required
            value={details.name}
            placeholder={t("workspaceNamePlaceholder")}
            onChange={(e) => set({ name: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label={t("addressLabel")}>
          <input
            required
            value={details.address}
            onChange={(e) => set({ address: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label={t("websiteLabel")}>
          <input
            value={details.website}
            onChange={(e) => set({ website: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label={t("logoLabel")}>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => void pickLogo(e)}
            className="block w-full text-sm text-muted"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {limit("maxAdmins", workspace ? 0 : 1, t("maxAdminsLabel"))}
          {limit("maxEmployees", 0, t("maxEmployeesLabel"))}
        </div>
        {workspace ? null : (
          <>
            <h3 className="pt-2 text-heading">{t("firstAdminTitle")}</h3>
            <AdminFields value={admin} onChange={setAdmin} />
          </>
        )}
        <ModalActions
          onCancel={onClose}
          busy={busy}
          submitLabel={workspace ? t("saveWorkspaceNameButton") : t("createWorkspaceButton")}
        />
      </form>
    </Modal>
  );
}

function ModulesForm({
  workspace,
  onClose,
  onSave,
}: {
  workspace: Workspace;
  onClose: () => void;
  onSave: (disabled: ModuleKey[]) => Promise<boolean>;
}) {
  const [off, setOff] = useState<ModuleKey[]>(workspace.disabledModules ?? []);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await onSave(off);
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal title={`${t("modulesTitle")} — ${workspace.name}`} onClose={onClose}>
      <p className="text-sm text-muted">{t("modulesHint")}</p>
      <form onSubmit={submit} className="mt-4">
        <ul className="divide-y divide-line">
          {MODULES.filter((m) => OPTIONAL_MODULES.includes(m)).map((module) => (
            <li key={module} className="flex items-center justify-between gap-4 py-2">
              <span className="text-label">{t(`module_${module}` as TranslationKey)}</span>
              <Switch
                label={t(`module_${module}` as TranslationKey)}
                checked={!off.includes(module)}
                onChange={(on) =>
                  setOff((list) =>
                    on ? list.filter((m) => m !== module) : [...list, module]
                  )
                }
              />
            </li>
          ))}
        </ul>
        <div className="mt-4">
          <ModalActions onCancel={onClose} busy={busy} submitLabel={t("saveRoleButton")} />
        </div>
      </form>
    </Modal>
  );
}
