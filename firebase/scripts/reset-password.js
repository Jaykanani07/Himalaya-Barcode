#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
// Owner-only: sets a new random password for one user.
// Needs the same service account as the seed script.
const crypto = require("node:crypto");
const { getAuth } = require("firebase-admin/auth");
const { initAdminApp, normalizeLoginId } = require("./seed-super-admin");

async function main() {
  const args = process.argv.slice(2);
  const userId = normalizeLoginId(args.find((a) => !a.startsWith("--")));
  if (!userId) {
    throw new Error("Usage: npm run reset:password -- <userId>");
  }

  initAdminApp(args.includes("--emulator"));
  const auth = getAuth();
  const user = await auth.getUserByEmail(`${userId}@inventory.local`);
  const password = crypto.randomBytes(9).toString("base64url");
  await auth.updateUser(user.uid, { password });
  await auth.revokeRefreshTokens(user.uid);
  console.log(`New password for "${userId}": ${password}`);
}

main().catch((err) => {
  console.error("Password reset failed:", err?.message || err);
  process.exit(1);
});
