import AsyncStorage from "@react-native-async-storage/async-storage";

const JOINED_WORKSPACE_KEY = "himalaya_joined_workspace";

export interface JoinedWorkspace {
  workspaceId: string;
  /** Null only when joined via manual workspace ID fallback without QR version. */
  qrVersion: number | null;
}

export async function saveJoinedWorkspace(
  joined: JoinedWorkspace
): Promise<void> {
  await AsyncStorage.setItem(JOINED_WORKSPACE_KEY, JSON.stringify(joined));
}

export async function loadJoinedWorkspace(): Promise<JoinedWorkspace | null> {
  const raw = await AsyncStorage.getItem(JOINED_WORKSPACE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<JoinedWorkspace>;
    if (typeof parsed.workspaceId !== "string" || !parsed.workspaceId) {
      return null;
    }
    return {
      workspaceId: parsed.workspaceId,
      qrVersion: typeof parsed.qrVersion === "number" ? parsed.qrVersion : null,
    };
  } catch {
    return null;
  }
}

export async function clearJoinedWorkspace(): Promise<void> {
  await AsyncStorage.removeItem(JOINED_WORKSPACE_KEY);
}

