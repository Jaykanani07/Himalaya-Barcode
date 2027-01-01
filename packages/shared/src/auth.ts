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
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { INTERNAL_AUTH_DOMAIN } from "./config";
import type { FirebaseClients } from "./firebase";
import {
  BUILT_IN_ROLE_LABELS,
  BUILT_IN_ROLE_PERMISSIONS,
  type BuiltInRoleKey,
} from "./permissions";
import type { Role, User, Workspace, WorkspaceCounter } from "./types";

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
    return { user, workspace: null };
  }

  const wsSnap = await getDoc(doc(clients.db, "workspaces", user.workspaceId));
  if (!wsSnap.exists()) {
    return null;
  }

  const workspace = wsSnap.data() as Workspace;
  return { user, workspace };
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

export async function createWorkspace(
  clients: FirebaseClients,
  ownerId: string,
  rawName: string
): Promise<Workspace> {
  const name = rawName.trim();
  if (!name) {
    throw new Error("INVALID_WORKSPACE_FIELDS");
  }

  const wsRef = doc(collection(clients.db, "workspaces"));
  const workspaceId = wsRef.id;
  const prefix = generateAutoPrefix(name);
  const now = new Date().toISOString();

  const workspace: Workspace = {
    id: workspaceId,
    name,
    prefix,
    ownerId,
    joinCode: generateJoinCode(prefix),
    qrVersion: 1,
    allowNegativeStock: false,
    createdAt: now,
  };

  const counter: WorkspaceCounter = {
    workspaceId,
    nextBillNumber: 1,
    nextBarcodeNumber: 1,
  };

  const batch = writeBatch(clients.db);
  batch.set(wsRef, workspace);
  batch.set(doc(clients.db, "counters", workspaceId), counter);

  const roleKeys: BuiltInRoleKey[] = [
    "admin",
    "employeeFull",
    "employeeScanOnly",
  ];
  for (const key of roleKeys) {
    const roleId = `${workspaceId}_${key}`;
    const role: Role = {
      id: roleId,
      workspaceId,
      name: BUILT_IN_ROLE_LABELS[key],
      permissions: [...BUILT_IN_ROLE_PERMISSIONS[key]],
      isBuiltIn: true,
      createdAt: now,
    };
    batch.set(doc(clients.db, "roles", roleId), role);
  }

  await batch.commit();
  return workspace;
}

export async function renameWorkspace(
  clients: FirebaseClients,
  workspaceId: string,
  rawName: string
): Promise<string> {
  const name = rawName.trim();
  if (!name) {
    throw new Error("INVALID_WORKSPACE_FIELDS");
  }
  await updateDoc(doc(clients.db, "workspaces", workspaceId), { name });
  return name;
}

export async function signOutSession(clients: FirebaseClients): Promise<void> {
  await signOut(clients.auth);
}
