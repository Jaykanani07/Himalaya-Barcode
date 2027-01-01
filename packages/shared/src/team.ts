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
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { loginIdToEmail, normalizeLoginId } from "./auth";
import { getSecondaryAuth, type FirebaseClients } from "./firebase";
import type { Permission } from "./permissions";
import type { Role, User } from "./types";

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
    .map((d) => d.data() as Role)
    .sort((a, b) => {
      if (a.isBuiltIn !== b.isBuiltIn) return a.isBuiltIn ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

/**
 * Creates a team member using the secondary Firebase Auth app fallback
 * (free Spark plan, no Cloud Functions needed) while keeping the admin signed in.
 */
export async function createTeamMember(
  clients: FirebaseClients,
  params: CreateTeamMemberParams
): Promise<User> {
  const cleanLoginId = normalizeLoginId(params.loginId);
  const displayName = params.displayName.trim();
  if (!cleanLoginId || !displayName || params.password.length < 6) {
    throw new Error("INVALID_TEAM_MEMBER_FIELDS");
  }

  const email = loginIdToEmail(cleanLoginId);
  const secondaryAuth = getSecondaryAuth(clients);
  const cred = await createUserWithEmailAndPassword(
    secondaryAuth,
    email,
    params.password
  );
  const newUid = cred.user.uid;
  await signOut(secondaryAuth);

  // Use role key suffix for built-in roles so Firestore Rules match roleId == "admin".
  const builtInPrefix = `${params.workspaceId}_`;
  const normalizedRoleId =
    params.role.isBuiltIn && params.role.id.startsWith(builtInPrefix)
      ? params.role.id.slice(builtInPrefix.length)
      : params.role.id;

  if (normalizedRoleId === "superAdmin") {
    throw new Error("INVALID_TEAM_MEMBER_FIELDS");
  }

  const now = new Date().toISOString();
  const newUser: User = {
    id: newUid,
    workspaceId: params.workspaceId,
    displayName,
    loginId: cleanLoginId,
    roleId: normalizedRoleId,
    roleName: params.role.name,
    permissions: [...params.role.permissions],
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(clients.db, "users", newUid), newUser);
  return newUser;
}

export async function setUserActiveStatus(
  clients: FirebaseClients,
  userId: string,
  active: boolean
): Promise<void> {
  await updateDoc(doc(clients.db, "users", userId), {
    active,
    updatedAt: new Date().toISOString(),
  });
}

export async function updateTeamMemberRole(
  clients: FirebaseClients,
  userId: string,
  workspaceId: string,
  role: Role
): Promise<void> {
  const builtInPrefix = `${workspaceId}_`;
  const normalizedRoleId =
    role.isBuiltIn && role.id.startsWith(builtInPrefix)
      ? role.id.slice(builtInPrefix.length)
      : role.id;

  await updateDoc(doc(clients.db, "users", userId), {
    roleId: normalizedRoleId,
    roleName: role.name,
    permissions: [...role.permissions],
    updatedAt: new Date().toISOString(),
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

export async function createCustomRole(
  clients: FirebaseClients,
  workspaceId: string,
  name: string,
  permissions: Permission[]
): Promise<Role> {
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error("INVALID_ROLE_NAME");
  }
  const ref = doc(collection(clients.db, "roles"));
  const role: Role = {
    id: ref.id,
    workspaceId,
    name: cleanName,
    permissions: [...permissions],
    isBuiltIn: false,
    createdAt: new Date().toISOString(),
  };
  await setDoc(ref, role);
  return role;
}

export async function updateCustomRole(
  clients: FirebaseClients,
  workspaceId: string,
  roleId: string,
  name: string,
  permissions: Permission[]
): Promise<void> {
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error("INVALID_ROLE_NAME");
  }

  const batch = writeBatch(clients.db);
  batch.update(doc(clients.db, "roles", roleId), {
    name: cleanName,
    permissions: [...permissions],
  });

  // Sync permissions to users currently assigned to this custom role.
  const usersSnap = await getDocs(
    query(
      collection(clients.db, "users"),
      where("workspaceId", "==", workspaceId),
      where("roleId", "==", roleId)
    )
  );
  const now = new Date().toISOString();
  for (const userDoc of usersSnap.docs) {
    batch.update(userDoc.ref, {
      roleName: cleanName,
      permissions: [...permissions],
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

