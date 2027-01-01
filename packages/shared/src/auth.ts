import {
  createUserWithEmailAndPassword,
  deleteUser,
  signInWithEmailAndPassword,
  signOut,
  type User as FirebaseAuthUser,
} from "firebase/auth";
import { doc, getDoc, writeBatch } from "firebase/firestore";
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

export function normalizePrefix(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 8);
}

/**
 * Maps a shop Workspace ID and staff User ID into an internal Firebase Auth email,
 * e.g. loginId "owner" + workspaceId "xyz" -> "owner@xyz.local".
 */
export function loginIdToEmail(loginId: string, workspaceId: string): string {
  const cleanUser = normalizeLoginId(loginId);
  const cleanWorkspace = normalizeWorkspaceId(workspaceId);
  if (!cleanUser || !cleanWorkspace) {
    throw new Error("Workspace ID and User ID are required.");
  }
  return `${cleanUser}@${cleanWorkspace}.local`;
}

export interface SignInParams {
  workspaceId: string;
  loginId: string;
  password: string;
}

export interface SetupWorkspaceParams {
  workspaceName: string;
  workspaceId: string;
  prefix: string;
  displayName: string;
  loginId: string;
  password: string;
}

export interface AuthSession {
  user: User;
  workspace: Workspace;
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

  const wsSnap = await getDoc(doc(clients.db, "workspaces", user.workspaceId));
  if (!wsSnap.exists()) {
    return null;
  }

  const workspace = wsSnap.data() as Workspace;
  return { user, workspace };
}

export async function signInWithWorkspaceId(
  clients: FirebaseClients,
  params: SignInParams
): Promise<AuthSession> {
  const cleanWorkspace = normalizeWorkspaceId(params.workspaceId);
  const email = loginIdToEmail(params.loginId, cleanWorkspace);
  const cred = await signInWithEmailAndPassword(
    clients.auth,
    email,
    params.password
  );

  const session = await loadSessionForAuthUser(clients, cred.user);
  if (!session || session.workspace.id !== cleanWorkspace) {
    await signOut(clients.auth);
    throw new Error("PROFILE_NOT_FOUND");
  }

  return session;
}

export async function setupWorkspaceAndSuperAdmin(
  clients: FirebaseClients,
  params: SetupWorkspaceParams
): Promise<AuthSession> {
  const cleanWorkspaceId = normalizeWorkspaceId(params.workspaceId);
  const cleanLoginId = normalizeLoginId(params.loginId);
  const cleanPrefix = normalizePrefix(params.prefix);
  const workspaceName = params.workspaceName.trim();
  const displayName = params.displayName.trim();

  if (!workspaceName || !cleanWorkspaceId || !cleanPrefix) {
    throw new Error("INVALID_WORKSPACE_FIELDS");
  }
  if (!cleanLoginId || !displayName || params.password.length < 6) {
    throw new Error("INVALID_ADMIN_FIELDS");
  }

  const email = loginIdToEmail(cleanLoginId, cleanWorkspaceId);
  const cred = await createUserWithEmailAndPassword(
    clients.auth,
    email,
    params.password
  );

  const now = new Date().toISOString();
  const workspace: Workspace = {
    id: cleanWorkspaceId,
    name: workspaceName,
    prefix: cleanPrefix,
    ownerId: cred.user.uid,
    joinCode: generateJoinCode(cleanPrefix),
    qrVersion: 1,
    allowNegativeStock: false,
    createdAt: now,
  };

  const user: User = {
    id: cred.user.uid,
    workspaceId: cleanWorkspaceId,
    displayName,
    loginId: cleanLoginId,
    roleId: "superAdmin",
    roleName: BUILT_IN_ROLE_LABELS.superAdmin,
    permissions: [...BUILT_IN_ROLE_PERMISSIONS.superAdmin],
    active: true,
    createdAt: now,
  };

  const counter: WorkspaceCounter = {
    workspaceId: cleanWorkspaceId,
    nextBillNumber: 1,
    nextBarcodeNumber: 1,
  };

  try {
    const batch = writeBatch(clients.db);
    batch.set(doc(clients.db, "workspaces", cleanWorkspaceId), workspace);
    batch.set(doc(clients.db, "users", cred.user.uid), user);
    batch.set(doc(clients.db, "counters", cleanWorkspaceId), counter);

    const roleKeys: BuiltInRoleKey[] = [
      "superAdmin",
      "admin",
      "employeeFull",
      "employeeScanOnly",
    ];
    for (const key of roleKeys) {
      const roleId = `${cleanWorkspaceId}_${key}`;
      const role: Role = {
        id: roleId,
        workspaceId: cleanWorkspaceId,
        name: BUILT_IN_ROLE_LABELS[key],
        permissions: [...BUILT_IN_ROLE_PERMISSIONS[key]],
        isBuiltIn: true,
        createdAt: now,
      };
      batch.set(doc(clients.db, "roles", roleId), role);
    }

    await batch.commit();
    return { user, workspace };
  } catch (error) {
    // Clean up orphaned auth account if Firestore bootstrap fails
    await deleteUser(cred.user).catch(() => {});
    throw error;
  }
}

export async function signOutSession(clients: FirebaseClients): Promise<void> {
  await signOut(clients.auth);
}

