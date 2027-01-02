import {
  signInWithEmailAndPassword,
  signOut,
  type User as FirebaseAuthUser,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { INTERNAL_AUTH_DOMAIN } from "./config";
import type { FirebaseClients } from "./firebase";
import {
  BUILT_IN_ROLE_LABELS,
  BUILT_IN_ROLE_PERMISSIONS,
  PERMISSIONS_VERSION,
  effectivePermissions,
  type BuiltInRoleKey,
  type ModuleKey,
} from "./permissions";
import { buildMember, createAuthAccount } from "./team";
import type { Role, Seats, User, Workspace, WorkspaceCounter } from "./types";

export function normalizeWorkspaceId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function normalizeLoginId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "");
}

/**
 * Maps a globally unique User ID into a non-colliding internal Firebase Auth email.
 */
export function loginIdToEmail(loginId: string): string {
  const cleanUser = normalizeLoginId(loginId);
  if (!cleanUser) {
    throw new Error("INVALID_LOGIN_ID");
  }
  return `${cleanUser}@${INTERNAL_AUTH_DOMAIN}`;
}

export interface SignInParams {
  loginId: string;
  password: string;
}

export interface AuthSession {
  user: User;
  workspace: Workspace | null;
}

export function isSuperAdminUser(
  user: Pick<User, "roleId"> | null | undefined
): boolean {
  return user?.roleId === "superAdmin";
}

function generateAutoPrefix(workspaceName: string): string {
  const letters = workspaceName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 3);
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 2; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${letters || "WS"}${suffix}`;
}

function generateJoinCode(prefix: string): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${suffix}`;
}

export async function loadSessionForAuthUser(
  clients: FirebaseClients,
  authUser: FirebaseAuthUser
): Promise<AuthSession | null> {
  const userSnap = await getDoc(doc(clients.db, "users", authUser.uid));
  if (!userSnap.exists()) {
    return null;
  }

  const user = userSnap.data() as User;
  if (!user.active) {
    await signOut(clients.auth);
    throw new Error("USER_DISABLED");
  }

  if (user.roleId === "superAdmin" || !user.workspaceId) {
    return {
      user: { ...user, permissions: effectivePermissions(user) },
      workspace: null,
    };
  }

  const wsSnap = await getDoc(doc(clients.db, "workspaces", user.workspaceId));
  if (!wsSnap.exists()) {
    return null;
  }

  const workspace = wsSnap.data() as Workspace;
  if (workspace.enabled === false) {
    await signOut(clients.auth);
    throw new Error("WORKSPACE_DISABLED");
  }
  const permissions = effectivePermissions(user, workspace.disabledModules);
  return { user: { ...user, permissions }, workspace };
}

/** Calls onDisabled as soon as a super admin disables this workspace. */
export function watchWorkspaceDisabled(
  clients: FirebaseClients,
  workspaceId: string,
  onDisabled: () => void
): () => void {
  return onSnapshot(
    doc(clients.db, "workspaces", workspaceId),
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.metadata.fromCache && snap.data()?.enabled === false) {
        onDisabled();
      }
    },
    () => {}
  );
}

/** Calls onDisabled as soon as an admin disables this account. */
export function watchAccountDisabled(
  clients: FirebaseClients,
  userId: string,
  onDisabled: () => void
): () => void {
  return onSnapshot(
    doc(clients.db, "users", userId),
    { includeMetadataChanges: true },
    (snap) => {
      // Ignore cached copies: they may predate the account being enabled again.
      if (!snap.metadata.fromCache && snap.data()?.active === false) {
        onDisabled();
      }
    },
    () => {}
  );
}

export async function signInWithUserId(
  clients: FirebaseClients,
  params: SignInParams
): Promise<AuthSession> {
  const email = loginIdToEmail(params.loginId);
  const cred = await signInWithEmailAndPassword(
    clients.auth,
    email,
    params.password
  );

  const session = await loadSessionForAuthUser(clients, cred.user);
  if (!session) {
    await signOut(clients.auth);
    throw new Error("PROFILE_NOT_FOUND");
  }

  return session;
}

export async function listWorkspaces(
  clients: FirebaseClients
): Promise<Workspace[]> {
  const snap = await getDocs(collection(clients.db, "workspaces"));
  return snap.docs
    .map((d) => d.data() as Workspace)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface WorkspaceDetails {
  name: string;
  address: string;
  website: string;
  logo: string;
  maxAdmins: number;
  maxEmployees: number;
}

export interface FirstAdmin {
  displayName: string;
  loginId: string;
  password: string;
}

function cleanDetails(details: WorkspaceDetails): WorkspaceDetails {
  const name = details.name.trim();
  const limits = [details.maxAdmins, details.maxEmployees];
  if (!name || limits.some((n) => !Number.isInteger(n) || n < 0 || n > 1000)) {
    throw new Error("INVALID_WORKSPACE_FIELDS");
  }
  return {
    ...details,
    name,
    address: details.address.trim(),
    website: details.website.trim(),
  };
}

export async function createWorkspace(
  clients: FirebaseClients,
  ownerId: string,
  rawDetails: WorkspaceDetails,
  firstAdmin: FirstAdmin
): Promise<Workspace> {
  const details = cleanDetails(rawDetails);
  if (
    details.maxAdmins < 1 ||
    !firstAdmin.displayName.trim() ||
    !normalizeLoginId(firstAdmin.loginId) ||
    firstAdmin.password.length < 6
  ) {
    throw new Error("INVALID_TEAM_MEMBER_FIELDS");
  }

  const wsRef = doc(collection(clients.db, "workspaces"));
  const workspaceId = wsRef.id;
  const prefix = generateAutoPrefix(details.name);
  const now = new Date().toISOString();

  const workspace: Workspace = {
    id: workspaceId,
    ...details,
    prefix,
    ownerId,
    joinCode: generateJoinCode(prefix),
    qrVersion: 1,
    allowNegativeStock: false,
    enabled: true,
    disabledModules: [],
    createdAt: now,
  };

  const counter: WorkspaceCounter = {
    workspaceId,
    nextBillNumber: 1,
    nextBarcodeNumber: 1,
  };

  const roleKeys: BuiltInRoleKey[] = [
    "admin",
    "employeeFull",
    "employeeScanOnly",
  ];
  const roles: Role[] = roleKeys.map((key) => ({
    id: `${workspaceId}_${key}`,
    workspaceId,
    name: BUILT_IN_ROLE_LABELS[key],
    permissions: [...BUILT_IN_ROLE_PERMISSIONS[key]],
    permsVersion: PERMISSIONS_VERSION,
    isBuiltIn: true,
    createdAt: now,
  }));

  // The sign-in account comes first: a taken User ID then creates nothing else.
  const adminId = await createAuthAccount(
    clients,
    firstAdmin.loginId,
    firstAdmin.password
  );
  const admin = buildMember(adminId, { ...firstAdmin, workspaceId, role: roles[0] });

  const batch = writeBatch(clients.db);
  batch.set(wsRef, workspace);
  batch.set(doc(clients.db, "counters", workspaceId), counter);
  for (const role of roles) {
    batch.set(doc(clients.db, "roles", role.id), role);
  }
  batch.set(doc(clients.db, "users", adminId), admin);
  batch.set(doc(clients.db, "seats", workspaceId), {
    workspaceId,
    admins: 1,
    employees: 0,
    rev: 0,
    lastUserId: adminId,
  } satisfies Seats);

  await batch.commit();
  return workspace;
}

/** Counts the active members; used for workspaces made before limits existed. */
async function ensureSeats(
  clients: FirebaseClients,
  workspaceId: string
): Promise<void> {
  const ref = doc(clients.db, "seats", workspaceId);
  if ((await getDoc(ref)).exists()) return;
  const users = await getDocs(
    query(
      collection(clients.db, "users"),
      where("workspaceId", "==", workspaceId),
      where("active", "==", true)
    )
  );
  const admins = users.docs.filter((d) => d.data().roleId === "admin").length;
  await setDoc(ref, {
    workspaceId,
    admins,
    employees: users.size - admins,
    rev: 0,
    lastUserId: "",
  } satisfies Seats);
}

export async function updateWorkspaceDetails(
  clients: FirebaseClients,
  workspaceId: string,
  details: WorkspaceDetails
): Promise<void> {
  await ensureSeats(clients, workspaceId);
  await updateDoc(doc(clients.db, "workspaces", workspaceId), {
    ...cleanDetails(details),
  });
}

export async function setWorkspaceEnabled(
  clients: FirebaseClients,
  workspaceId: string,
  enabled: boolean
): Promise<void> {
  await updateDoc(doc(clients.db, "workspaces", workspaceId), { enabled });
}

export async function setWorkspaceModules(
  clients: FirebaseClients,
  workspaceId: string,
  disabledModules: ModuleKey[]
): Promise<void> {
  await updateDoc(doc(clients.db, "workspaces", workspaceId), {
    disabledModules,
  });
}

export async function signOutSession(clients: FirebaseClients): Promise<void> {
  await signOut(clients.auth);
}
