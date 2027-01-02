#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const dotenv = require("dotenv");
const { cert, applicationDefault, getApps, initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const DEFAULT_ENV_PATH = path.join(REPO_ROOT, ".env");
const INTERNAL_AUTH_DOMAIN = "inventory.local";

const SUPER_ADMIN_PERMISSIONS = [
  "scan_product",
  "view_price",
  "add_stock",
  "remove_stock",
  "create_bill",
  "view_own_history",
  "view_all_history",
  "edit_product",
  "manage_employees",
  "manage_admins",
];

function normalizeLoginId(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "");
}

function readProjectId() {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID;
  }
  try {
    const firebasercPath = path.join(REPO_ROOT, ".firebaserc");
    const parsed = JSON.parse(fs.readFileSync(firebasercPath, "utf8"));
    if (parsed?.projects?.default) {
      return parsed.projects.default;
    }
  } catch {
    // Fallback below
  }
  return "himalaya-barcode";
}

function upsertEnvValues(envPath, updates) {
  const lines = fs.existsSync(envPath)
    ? fs.readFileSync(envPath, "utf8").split(/\r?\n/)
    : [];
  const remaining = new Map(Object.entries(updates));
  const nextLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return line;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) return line;
    const key = line.slice(0, eqIdx).trim();
    if (remaining.has(key)) {
      const value = remaining.get(key);
      remaining.delete(key);
      return `${key}=${value}`;
    }
    return line;
  });

  if (nextLines.length > 0 && nextLines[nextLines.length - 1] === "") {
    nextLines.pop();
  }
  for (const [key, value] of remaining.entries()) {
    nextLines.push(`${key}=${value}`);
  }
  fs.writeFileSync(envPath, `${nextLines.join("\n")}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
}

function ensureSeedCredentials(envPath) {
  const parsed = fs.existsSync(envPath)
    ? dotenv.parse(fs.readFileSync(envPath, "utf8"))
    : {};

  const existingUserId = normalizeLoginId(
    process.env.SUPER_ADMIN_USER_ID || parsed.SUPER_ADMIN_USER_ID || ""
  );
  const existingPassword = String(
    process.env.SUPER_ADMIN_PASSWORD || parsed.SUPER_ADMIN_PASSWORD || ""
  ).trim();

  const userId = existingUserId || "superadmin";
  let password = existingPassword;
  let updatedEnv = false;
  const updates = {};

  if (!existingUserId) {
    updates.SUPER_ADMIN_USER_ID = userId;
    updatedEnv = true;
  }

  if (!password) {
    password = crypto.randomBytes(18).toString("base64url");
    updates.SUPER_ADMIN_PASSWORD = password;
    updatedEnv = true;
  } else if (password.length < 6) {
    throw new Error(
      "SUPER_ADMIN_PASSWORD in .env must be at least 6 characters."
    );
  }

  if (updatedEnv) {
    upsertEnvValues(envPath, updates);
    console.log(`Super admin credentials saved to ${envPath}`);
  }

  return { userId, password };
}

function findServiceAccountPath() {
  const candidates = [
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
    process.env.GOOGLE_APPLICATION_CREDENTIALS,
  ].filter(Boolean);

  for (const candidate of candidates) {
    const resolved = path.isAbsolute(candidate)
      ? candidate
      : path.resolve(REPO_ROOT, candidate);
    if (fs.existsSync(resolved)) {
      return resolved;
    }
  }

  const dirsToCheck = [REPO_ROOT, path.join(REPO_ROOT, "firebase")];
  for (const dir of dirsToCheck) {
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (
        file.endsWith(".json") &&
        (file.includes("firebase-adminsdk") ||
          file.toLowerCase().includes("serviceaccount"))
      ) {
        return path.join(dir, file);
      }
    }
  }
  return null;
}

function initAdminApp(useEmulator) {
  const projectId = readProjectId();

  if (useEmulator) {
    process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";
    process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
    if (!getApps().length) {
      initializeApp({ projectId });
    }
    return {
      mode: "emulator",
      projectId,
      authHost: process.env.FIREBASE_AUTH_EMULATOR_HOST,
      firestoreHost: process.env.FIRESTORE_EMULATOR_HOST,
    };
  }

  const serviceAccountPath = findServiceAccountPath();
  if (!getApps().length) {
    if (serviceAccountPath) {
      const serviceAccount = JSON.parse(
        fs.readFileSync(serviceAccountPath, "utf8")
      );
      initializeApp({
        credential: cert(serviceAccount),
        projectId: serviceAccount.project_id || projectId,
      });
    } else {
      initializeApp({
        credential: applicationDefault(),
        projectId,
      });
    }
  }

  return { mode: "live", projectId };
}

async function seedSuperAdmin() {
  const args = new Set(process.argv.slice(2));
  const useEmulator =
    args.has("--emulator") ||
    Boolean(
      process.env.FIREBASE_AUTH_EMULATOR_HOST ||
        process.env.FIRESTORE_EMULATOR_HOST
    );

  const envPath = process.env.SEED_ENV_PATH
    ? path.resolve(process.env.SEED_ENV_PATH)
    : DEFAULT_ENV_PATH;

  const { userId, password } = ensureSeedCredentials(envPath);
  const envInfo = initAdminApp(useEmulator);

  const auth = getAuth();
  const db = getFirestore();
  const email = `${userId}@${INTERNAL_AUTH_DOMAIN}`;

  console.log(
    `Connected (${envInfo.mode}) to project "${envInfo.projectId}".`
  );

  let existingAuthUser = null;
  try {
    existingAuthUser = await auth.getUserByEmail(email);
  } catch (err) {
    if (err?.code !== "auth/user-not-found") {
      throw err;
    }
  }

  const existingSuperAdmins = await db
    .collection("users")
    .where("roleId", "==", "superAdmin")
    .limit(1)
    .get();

  if (existingAuthUser || !existingSuperAdmins.empty) {
    console.log(
      `Super admin already exists (${userId}). No changes made.`
    );
    return;
  }

  const userRecord = await auth.createUser({
    email,
    password,
    displayName: "Super Admin",
    disabled: false,
  });

  await auth.setCustomUserClaims(userRecord.uid, {
    role: "superAdmin",
    workspaceId: null,
  });

  const now = new Date().toISOString();
  await db
    .collection("users")
    .doc(userRecord.uid)
    .set({
      id: userRecord.uid,
      workspaceId: null,
      displayName: "Super Admin",
      loginId: userId,
      roleId: "superAdmin",
      roleName: "Super Admin",
      permissions: SUPER_ADMIN_PERMISSIONS,
      active: true,
      createdAt: now,
      updatedAt: now,
    });

  console.log(`Super admin created for User ID "${userId}" (custom claims set).`);
}

if (require.main === module) {
  seedSuperAdmin().catch((err) => {
    console.error("Failed to seed super admin:", err?.message || err);
    if (
      String(err?.message || "").includes("Could not load the default credentials")
    ) {
      console.error(
        "Set GOOGLE_APPLICATION_CREDENTIALS or place a Firebase Admin service account JSON (gitignored) in the repo root or firebase/, or pass --emulator for local emulators."
      );
    }
    process.exit(1);
  });
}

module.exports = { initAdminApp, normalizeLoginId };
