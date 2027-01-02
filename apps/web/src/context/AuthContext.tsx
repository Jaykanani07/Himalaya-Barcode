"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  effectivePermissions,
  isSuperAdminUser,
  listWorkspaces,
  loadSessionForAuthUser,
  signInWithUserId,
  signOutSession,
  t,
  watchAccountDisabled,
  watchWorkspaceDisabled,
  type SignInParams,
  type User,
  type Workspace,
} from "@himalaya/shared";
import { getWebFirebaseClients } from "@/lib/firebase";
import { mapAuthError } from "@/lib/authErrors";

const SELECTED_WORKSPACE_STORAGE_KEY = "inventory_selected_workspace_id";

interface AuthContextValue {
  user: User | null;
  workspace: Workspace | null;
  workspaces: Workspace[];
  isSuperAdmin: boolean;
  loading: boolean;
  error: string | null;
  clearError: () => void;
  signIn: (params: SignInParams) => Promise<boolean>;
  signOut: () => Promise<void>;
  selectWorkspace: (ws: Workspace | null) => void;
  refreshWorkspaces: () => Promise<Workspace[]>;
  updateWorkspaceState: (patch: Partial<Workspace>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const authOpInFlightRef = useRef(false);

  const restoreSuperAdminWorkspaces = useCallback(async () => {
    const clients = getWebFirebaseClients();
    const list = await listWorkspaces(clients);
    setWorkspaces(list);

    let savedId: string | null = null;
    try {
      savedId = window.sessionStorage.getItem(SELECTED_WORKSPACE_STORAGE_KEY);
    } catch {
      savedId = null;
    }

    if (savedId) {
      const matched = list.find((w) => w.id === savedId) ?? null;
      setWorkspace(matched);
    } else {
      setWorkspace(null);
    }
    return list;
  }, []);

  useEffect(() => {
    const clients = getWebFirebaseClients();
    const unsubscribe = onAuthStateChanged(clients.auth, async (authUser) => {
      if (authOpInFlightRef.current) {
        return;
      }

      if (!authUser) {
        setUser(null);
        setWorkspace(null);
        setWorkspaces([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const session = await loadSessionForAuthUser(clients, authUser);
        if (!session) {
          setUser(null);
          setWorkspace(null);
          setWorkspaces([]);
        } else if (isSuperAdminUser(session.user)) {
          setUser(session.user);
          await restoreSuperAdminWorkspaces();
        } else {
          setUser(session.user);
          setWorkspace(session.workspace);
          setWorkspaces(session.workspace ? [session.workspace] : []);
        }
      } catch (err) {
        setUser(null);
        setWorkspace(null);
        setWorkspaces([]);
        setError(mapAuthError(err));
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [restoreSuperAdminWorkspaces]);

  const clearError = useCallback(() => setError(null), []);

  const signIn = useCallback(
    async (params: SignInParams): Promise<boolean> => {
      setError(null);
      setLoading(true);
      authOpInFlightRef.current = true;
      try {
        const clients = getWebFirebaseClients();
        const session = await signInWithUserId(clients, params);
        setUser(session.user);
        if (isSuperAdminUser(session.user)) {
          try {
            window.sessionStorage.removeItem(SELECTED_WORKSPACE_STORAGE_KEY);
          } catch {
            // Ignore
          }
          const list = await listWorkspaces(clients);
          setWorkspaces(list);
          setWorkspace(null);
        } else {
          setWorkspace(session.workspace);
          setWorkspaces(session.workspace ? [session.workspace] : []);
        }
        return true;
      } catch (err) {
        setError(mapAuthError(err));
        setUser(null);
        setWorkspace(null);
        setWorkspaces([]);
        return false;
      } finally {
        authOpInFlightRef.current = false;
        setLoading(false);
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    setError(null);
    const clients = getWebFirebaseClients();
    await signOutSession(clients);
    try {
      window.sessionStorage.removeItem(SELECTED_WORKSPACE_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setUser(null);
    setWorkspace(null);
    setWorkspaces([]);
  }, []);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    return watchAccountDisabled(getWebFirebaseClients(), userId, () => {
      void signOut().then(() => setError(t("errorUserDisabled")));
    });
  }, [userId, signOut]);

  const memberWorkspaceId = isSuperAdminUser(user) ? undefined : workspace?.id;
  useEffect(() => {
    if (!memberWorkspaceId) return;
    return watchWorkspaceDisabled(getWebFirebaseClients(), memberWorkspaceId, () => {
      void signOut().then(() => setError(t("errorWorkspaceDisabled")));
    });
  }, [memberWorkspaceId, signOut]);

  // Inside a workspace a super admin also sees only its switched-on modules.
  const viewer = useMemo(
    () =>
      user && isSuperAdminUser(user)
        ? {
            ...user,
            permissions: effectivePermissions(user, workspace?.disabledModules),
          }
        : user,
    [user, workspace?.disabledModules]
  );

  const selectWorkspace = useCallback((ws: Workspace | null) => {
    setWorkspace(ws);
    try {
      if (ws) {
        window.sessionStorage.setItem(SELECTED_WORKSPACE_STORAGE_KEY, ws.id);
      } else {
        window.sessionStorage.removeItem(SELECTED_WORKSPACE_STORAGE_KEY);
      }
    } catch {
      // Ignore
    }
  }, []);

  const refreshWorkspaces = useCallback(async (): Promise<Workspace[]> => {
    const clients = getWebFirebaseClients();
    const list = await listWorkspaces(clients);
    setWorkspaces(list);
    setWorkspace((prev) =>
      prev ? list.find((w) => w.id === prev.id) ?? null : null
    );
    return list;
  }, []);

  const updateWorkspaceState = useCallback((patch: Partial<Workspace>) => {
    setWorkspace((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, ...patch };
      setWorkspaces((list) =>
        list.map((w) => (w.id === prev.id ? updated : w))
      );
      return updated;
    });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user: viewer,
        workspace,
        workspaces,
        isSuperAdmin: isSuperAdminUser(user),
        loading,
        error,
        clearError,
        signIn,
        signOut,
        selectWorkspace,
        refreshWorkspaces,
        updateWorkspaceState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
