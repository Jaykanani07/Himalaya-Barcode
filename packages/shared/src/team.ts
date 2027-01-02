import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { loginIdToEmail, normalizeLoginId } from "./auth";
import { getSecondaryAuth, type FirebaseClients } from "./firebase";
import {
  PERMISSIONS_VERSION,
  effectivePermissions,
  type Permission,
} from "./permissions";
import type { Role, Seats, User, Workspace } from "./types";

export interface CreateTeamMemberParams {
  workspaceId: string;
  loginId: string;
  displayName: string;
  password: string;
  role: Role;
}

export async function listWorkspaceUsers(
  clients: FirebaseClients,
  workspaceId: string
): Promise<User[]> {
  const q = query(
    collection(clients.db, "users"),
    where("workspaceId", "==", workspaceId)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as User)
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export async function listWorkspaceRoles(
  clients: FirebaseClients,
  workspaceId: string
): Promise<Role[]> {
  const q = query(
    collection(clients.db, "roles"),
    where("workspaceId", "==", workspaceId)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const role = d.data() as Role;
      return { ...role, permissions: effectivePermissions(role) };
    })
    .sort((a, b) => {
      if (a.isBuiltIn !== b.isBuiltIn) return a.isBuiltIn ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

/** Built-in roles are stored per workspace; users keep the bare key ("admin"). */
export function assignedRoleId(role: Role, workspaceId: string): string {
  const prefix = `${workspaceId}_`;
  return role.isBuiltIn && role.id.startsWith(prefix)
    ? role.id.slice(prefix.length)
    : role.id;
}

type SeatClass = "admin" | "employee" | null;

function seatClass(user: Pick<User, "active" | "roleId"> | null): SeatClass {
  if (!user || !user.active) return null;
  return user.roleId === "admin" ? "admin" : "employee";
}

/** Throws when taking a seat of this kind would pass the workspace's limit. */
function assertSeatFree(
  workspace: Workspace | undefined,
  seats: Seats,
  kind: SeatClass
): void {
  if (kind === "admin" && workspace?.maxAdmins !== undefined) {
    if (seats.admins >= workspace.maxAdmins) throw new Error("ADMIN_LIMIT");
  }
  if (kind === "employee" && workspace?.maxEmployees !== undefined) {
    if (seats.employees >= workspace.maxEmployees) {
      throw new Error("EMPLOYEE_LIMIT");
    }
  }
}

/**
 * Writes a user document and keeps seats/{workspaceId} in step, so the member
 * limits hold even when two people add someone at once.
 */
async function writeMember(
  clients: FirebaseClients,
  workspaceId: string,
  userId: string,
  /** The new account, or a change to apply to the saved one. */
  write: User | ((current: User) => User)
): Promise<User> {
  const userRef = doc(clients.db, "users", userId);
  const seatsRef = doc(clients.db, "seats", workspaceId);
  const workspaceRef = doc(clients.db, "workspaces", workspaceId);

  return runTransaction(clients.db, async (tx) => {
    const seatsSnap = await tx.get(seatsRef);
    const workspaceSnap = await tx.get(workspaceRef);
    let current: User | null = null;
    let next: User;
    if (typeof write === "function") {
      current = ((await tx.get(userRef)).data() as User | undefined) ?? null;
      if (!current) throw new Error("PROFILE_NOT_FOUND");
      next = write(current);
    } else {
      next = write;
    }

    const before = seatClass(current);
    const after = seatClass(next);
    if (!seatsSnap.exists() || before === after) {
      tx.set(userRef, next);
      return next;
    }

    const seats = seatsSnap.data() as Seats;
    assertSeatFree(workspaceSnap.data() as Workspace | undefined, seats, after);
    const rev = seats.rev + 1;
    const saved = { ...next, seatRev: rev };
    tx.set(userRef, saved);
    tx.set(seatsRef, {
      workspaceId,
      admins: seats.admins + Number(after === "admin") - Number(before === "admin"),
      employees:
        seats.employees + Number(after === "employee") - Number(before === "employee"),
      rev,
      lastUserId: userId,
    } satisfies Seats);
    return saved;
  });
}

/**
 * Creates the sign-in account on the secondary Auth app, which keeps the admin
 * signed in (free Spark plan, no Cloud Functions needed).
 */
export async function createAuthAccount(
  clients: FirebaseClients,
  loginId: string,
  password: string
): Promise<string> {
  const secondaryAuth = getSecondaryAuth(clients);
  const cred = await createUserWithEmailAndPassword(
    secondaryAuth,
    loginIdToEmail(loginId),
    password
  );
  await signOut(secondaryAuth);
  return cred.user.uid;
}

export function buildMember(
  userId: string,
  params: Omit<CreateTeamMemberParams, "password">
): User {
  const loginId = normalizeLoginId(params.loginId);
  const displayName = params.displayName.trim();
  const roleId = assignedRoleId(params.role, params.workspaceId);
  if (!loginId || !displayName || roleId === "superAdmin") {
    throw new Error("INVALID_TEAM_MEMBER_FIELDS");
  }
  const now = new Date().toISOString();
  return {
    id: userId,
    workspaceId: params.workspaceId,
    displayName,
    loginId,
    roleId,
    roleName: params.role.name,
    permissions: [...params.role.permissions],
    permsVersion: PERMISSIONS_VERSION,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
}

export async function createTeamMember(
  clients: FirebaseClients,
  params: CreateTeamMemberParams
): Promise<User> {
  // Check everything first so a refused member leaves no orphan sign-in account.
  const draft = buildMember("new", params);
  if (params.password.length < 6) {
    throw new Error("INVALID_TEAM_MEMBER_FIELDS");
  }
  const [seatsSnap, workspaceSnap] = await Promise.all([
    getDoc(doc(clients.db, "seats", params.workspaceId)),
    getDoc(doc(clients.db, "workspaces", params.workspaceId)),
  ]);
  if (seatsSnap.exists()) {
    assertSeatFree(
      workspaceSnap.data() as Workspace | undefined,
      seatsSnap.data() as Seats,
      seatClass(draft)
    );
  }

  const userId = await createAuthAccount(clients, draft.loginId, params.password);
  const member = { ...draft, id: userId };
  return writeMember(clients, params.workspaceId, userId, member);
}

async function changeMember(
  clients: FirebaseClients,
  workspaceId: string,
  userId: string,
  patch: Partial<User>
): Promise<void> {
  await writeMember(clients, workspaceId, userId, (current) => ({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  }));
}

export async function setUserActiveStatus(
  clients: FirebaseClients,
  workspaceId: string,
  userId: string,
  active: boolean
): Promise<void> {
  await changeMember(clients, workspaceId, userId, { active });
}

export async function updateTeamMember(
  clients: FirebaseClients,
  workspaceId: string,
  userId: string,
  changes: { displayName: string; role: Role }
): Promise<void> {
  const displayName = changes.displayName.trim();
  if (!displayName) throw new Error("INVALID_TEAM_MEMBER_FIELDS");
  await changeMember(clients, workspaceId, userId, {
    displayName,
    roleId: assignedRoleId(changes.role, workspaceId),
    roleName: changes.role.name,
    permissions: [...changes.role.permissions],
    permsVersion: PERMISSIONS_VERSION,
  });
}

/**
 * Updates a team member's password via the secondary Auth instance when the current
 * password is known (free Spark plan without Admin SDK).
 */
export async function resetTeamMemberPassword(
  clients: FirebaseClients,
  params: {
    loginId: string;
    currentPassword: string;
    newPassword: string;
  }
): Promise<void> {
  if (params.newPassword.length < 6) {
    throw new Error("auth/weak-password");
  }
  const email = loginIdToEmail(params.loginId);
  const secondaryAuth = getSecondaryAuth(clients);
  const cred = await signInWithEmailAndPassword(
    secondaryAuth,
    email,
    params.currentPassword
  );
  try {
    await updatePassword(cred.user, params.newPassword);
  } finally {
    await signOut(secondaryAuth);
  }
}

export interface RoleDetails {
  name: string;
  description: string;
  permissions: Permission[];
}

function cleanRole(details: RoleDetails): RoleDetails {
  const name = details.name.trim();
  if (!name) throw new Error("INVALID_ROLE_NAME");
  return {
    name,
    description: details.description.trim().slice(0, 200),
    permissions: [...details.permissions],
  };
}

export async function createCustomRole(
  clients: FirebaseClients,
  workspaceId: string,
  details: RoleDetails
): Promise<void> {
  const ref = doc(collection(clients.db, "roles"));
  await setDoc(ref, {
    ...cleanRole(details),
    id: ref.id,
    workspaceId,
    permsVersion: PERMISSIONS_VERSION,
    isBuiltIn: false,
    createdAt: new Date().toISOString(),
  } satisfies Role);
}

/** Saves a role and hands the new permissions to everyone who has it. */
export async function updateCustomRole(
  clients: FirebaseClients,
  workspaceId: string,
  role: Role,
  details: RoleDetails
): Promise<void> {
  const clean = cleanRole(details);
  const batch = writeBatch(clients.db);
  batch.update(doc(clients.db, "roles", role.id), {
    ...clean,
    permsVersion: PERMISSIONS_VERSION,
  });

  const usersSnap = await getDocs(
    query(
      collection(clients.db, "users"),
      where("workspaceId", "==", workspaceId),
      where("roleId", "==", assignedRoleId(role, workspaceId))
    )
  );
  const now = new Date().toISOString();
  for (const userDoc of usersSnap.docs) {
    batch.update(userDoc.ref, {
      roleName: clean.name,
      permissions: clean.permissions,
      permsVersion: PERMISSIONS_VERSION,
      updatedAt: now,
    });
  }

  await batch.commit();
}

export async function deleteCustomRole(
  clients: FirebaseClients,
  roleId: string
): Promise<void> {
  await deleteDoc(doc(clients.db, "roles", roleId));
}
