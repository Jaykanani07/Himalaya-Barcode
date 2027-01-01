import { doc, runTransaction } from "firebase/firestore";
import { normalizeWorkspaceId } from "./auth";
import type { FirebaseClients } from "./firebase";
import type { Workspace } from "./types";

export interface WorkspaceQrPayload {
  workspaceId: string;
  qrVersion: number;
}

/**
 * Encodes ONLY workspaceId and qrVersion (never passwords or secrets).
 */
export function encodeWorkspaceQrPayload(
  workspaceId: string,
  qrVersion: number
): string {
  const payload: WorkspaceQrPayload = {
    workspaceId: normalizeWorkspaceId(workspaceId),
    qrVersion,
  };
  return JSON.stringify(payload);
}

export function parseWorkspaceQrPayload(raw: string): WorkspaceQrPayload | null {
  try {
    const parsed = JSON.parse(raw) as Partial<WorkspaceQrPayload>;
    if (
      typeof parsed.workspaceId !== "string" ||
      typeof parsed.qrVersion !== "number" ||
      !Number.isInteger(parsed.qrVersion) ||
      parsed.qrVersion < 1
    ) {
      return null;
    }
    const cleanId = normalizeWorkspaceId(parsed.workspaceId);
    if (!cleanId) return null;
    return {
      workspaceId: cleanId,
      qrVersion: parsed.qrVersion,
    };
  } catch {
    return null;
  }
}

/**
 * Atomically bumps workspaces/{workspaceId}.qrVersion so previously shared QR
 * codes stop working when staff join or sign in.
 */
export async function regenerateWorkspaceQrVersion(
  clients: FirebaseClients,
  workspaceId: string
): Promise<number> {
  const wsRef = doc(clients.db, "workspaces", workspaceId);
  return runTransaction(clients.db, async (tx) => {
    const snap = await tx.get(wsRef);
    if (!snap.exists()) {
      throw new Error("WORKSPACE_NOT_FOUND");
    }
    const ws = snap.data() as Workspace;
    const nextVersion = (ws.qrVersion ?? 1) + 1;
    tx.update(wsRef, { qrVersion: nextVersion });
    return nextVersion;
  });
}

