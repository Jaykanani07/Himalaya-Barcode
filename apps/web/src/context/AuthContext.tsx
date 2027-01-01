"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  loadSessionForAuthUser,
  normalizeWorkspaceId,
  setupWorkspaceAndSuperAdmin,
  signInWithWorkspaceId,
  signOutSession,
  type SetupWorkspaceParams,
  type SignInParams,
  type User,
  type Workspace,
} from "@himalaya/shared";
import { getWebFirebaseClients } from "@/lib/firebase";
import { mapAuthError } from "@/lib/authErrors";

const LAST_WORKSPACE_KEY = "himalaya_last_workspace_id";

interface AuthContextValue {
  user: User | null;
  workspace: Workspace | null;
  loading: boolean;
  error: string | null;
  lastWorkspaceId: string;
  clearError: () => void;
  signIn: (params: SignInParams) => Promise<boolean>;
  setupWorkspace: (params: SetupWorkspaceParams) => Promise<boolean>;
  signOut: () => Promise<void>;
  updateWorkspaceState: (patch: Partial<Workspace>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastWorkspaceId, setLastWorkspaceId] = useState<string>("");

  // Prevents onAuthStateChanged from reading Firestore mid-bootstrap before the writeBatch commits.
  const authOpInFlightRef = useRef(false);

  useEffect(() => {
    const clients = getWebFirebaseClients();
    const unsubscribe = onAuthStateChanged(clients.auth, async (authUser) => {
      if (authOpInFlightRef.current) {
        return;
      }

      if (!authUser) {
        try {
          const saved = window.localStorage.getItem(LAST_WORKSPACE_KEY) ?? "";
          setLastWorkspaceId(saved);
        } catch {
          // Ignore storage access errors in restricted contexts
        }
        setUser(null);
        setWorkspace(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const session = await loadSessionForAuthUser(clients, authUser);
        if (session) {
          setUser(session.user);
          setWorkspace(session.workspace);
          setLastWorkspaceId(session.workspace.id);
          try {
            window.localStorage.setItem(
              LAST_WORKSPACE_KEY,
              session.workspace.id
            );
          } catch {
            // Ignore
          }
        } else {
          setUser(null);
          setWorkspace(null);
        }
      } catch (err) {
        setUser(null);
        setWorkspace(null);
        setError(mapAuthError(err));
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const signIn = useCallback(async (params: SignInParams): Promise<boolean> => {
    setError(null);
    setLoading(true);
    authOpInFlightRef.current = true;
    try {
      const clients = getWebFirebaseClients();
      const session = await signInWithWorkspaceId(clients, params);
      setUser(session.user);
      setWorkspace(session.workspace);
      const cleanId = normalizeWorkspaceId(session.workspace.id);
      setLastWorkspaceId(cleanId);
      try {
        window.localStorage.setItem(LAST_WORKSPACE_KEY, cleanId);
      } catch {
        // Ignore
      }
      return true;
    } catch (err) {
      setError(mapAuthError(err));
      setUser(null);
      setWorkspace(null);
      return false;
    } finally {
      authOpInFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  const setupWorkspace = useCallback(
    async (params: SetupWorkspaceParams): Promise<boolean> => {
      setError(null);
      setLoading(true);
      authOpInFlightRef.current = true;
      try {
        const clients = getWebFirebaseClients();
        const session = await setupWorkspaceAndSuperAdmin(clients, params);
        setUser(session.user);
        setWorkspace(session.workspace);
        const cleanId = normalizeWorkspaceId(session.workspace.id);
        setLastWorkspaceId(cleanId);
        try {
          window.localStorage.setItem(LAST_WORKSPACE_KEY, cleanId);
        } catch {
          // Ignore
        }
        return true;
      } catch (err) {
        setError(mapAuthError(err));
        setUser(null);
        setWorkspace(null);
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
    setUser(null);
    setWorkspace(null);
  }, []);

  const updateWorkspaceState = useCallback((patch: Partial<Workspace>) => {
    setWorkspace((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        workspace,
        loading,
        error,
        lastWorkspaceId,
        clearError,
        signIn,
        setupWorkspace,
        signOut,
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
