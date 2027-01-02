import { useEffect, useRef, useState } from "react";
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
  type User,
  type Workspace,
} from "@himalaya/shared";
import { StatusBar } from "expo-status-bar";
import { onAuthStateChanged } from "firebase/auth";
import {
  Platform,
  SafeAreaView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SkeletonList } from "./src/components/ui";
import { mapMobileAuthError } from "./src/lib/authErrors";
import { getMobileFirebaseClients } from "./src/lib/firebase";
import { LoginScreen } from "./src/screens/LoginScreen";
import { TabNavigationShell } from "./src/screens/TabNavigationShell";
import { WorkspacePickerScreen } from "./src/screens/WorkspacePickerScreen";
import { colors } from "./src/theme";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const authOpInFlightRef = useRef(false);

  async function refreshSuperAdminWorkspaces() {
    setLoadingWorkspaces(true);
    try {
      const clients = getMobileFirebaseClients();
      const list = await listWorkspaces(clients);
      setWorkspaces(list);
    } finally {
      setLoadingWorkspaces(false);
    }
  }

  useEffect(() => {
    let active = true;
    const clients = getMobileFirebaseClients();

    const unsubscribeAuth = onAuthStateChanged(
      clients.auth,
      async (authUser) => {
        if (!active || authOpInFlightRef.current) return;

        if (!authUser) {
          setUser(null);
          setWorkspace(null);
          setWorkspaces([]);
          setInitializing(false);
          return;
        }

        try {
          const session = await loadSessionForAuthUser(clients, authUser);
          if (!active) return;

          if (!session) {
            setUser(null);
            setWorkspace(null);
            setWorkspaces([]);
          } else if (isSuperAdminUser(session.user)) {
            setUser(session.user);
            setWorkspace(null);
            const list = await listWorkspaces(clients);
            if (active) setWorkspaces(list);
          } else {
            setUser(session.user);
            setWorkspace(session.workspace);
            setWorkspaces(session.workspace ? [session.workspace] : []);
          }
        } catch (err) {
          if (active) {
            setUser(null);
            setWorkspace(null);
            setWorkspaces([]);
            setAuthError(mapMobileAuthError(err));
          }
        } finally {
          if (active) {
            setInitializing(false);
          }
        }
      }
    );

    return () => {
      active = false;
      unsubscribeAuth();
    };
  }, []);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    const clients = getMobileFirebaseClients();
    return watchAccountDisabled(clients, userId, () => {
      setAuthError(t("errorUserDisabled"));
      void signOutSession(clients);
    });
  }, [userId]);

  const memberWorkspaceId = isSuperAdminUser(user) ? undefined : workspace?.id;
  useEffect(() => {
    if (!memberWorkspaceId) return;
    const clients = getMobileFirebaseClients();
    return watchWorkspaceDisabled(clients, memberWorkspaceId, () => {
      setAuthError(t("errorWorkspaceDisabled"));
      void signOutSession(clients);
    });
  }, [memberWorkspaceId]);

  async function handleLogin(loginId: string, password: string) {
    setAuthError(null);
    authOpInFlightRef.current = true;
    const clients = getMobileFirebaseClients();

    try {
      const session = await signInWithUserId(clients, {
        loginId,
        password,
      });

      setUser(session.user);
      if (isSuperAdminUser(session.user)) {
        setWorkspace(null);
        await refreshSuperAdminWorkspaces();
      } else {
        setWorkspace(session.workspace);
        setWorkspaces(session.workspace ? [session.workspace] : []);
      }
    } catch (err) {
      setUser(null);
      setWorkspace(null);
      setWorkspaces([]);
      setAuthError(mapMobileAuthError(err));
    } finally {
      authOpInFlightRef.current = false;
    }
  }

  async function handleSignOut() {
    const clients = getMobileFirebaseClients();
    await signOutSession(clients);
    setUser(null);
    setWorkspace(null);
    setWorkspaces([]);
  }

  let screen = null;
  if (initializing) {
    screen = (
      <View style={styles.center}>
        <View style={styles.loading}>
          <SkeletonList />
        </View>
      </View>
    );
  } else if (!user) {
    screen = <LoginScreen externalError={authError} onLogin={handleLogin} />;
  } else if (isSuperAdminUser(user) && !workspace) {
    screen = (
      <WorkspacePickerScreen
        workspaces={workspaces}
        loading={loadingWorkspaces}
        onSelect={setWorkspace}
        onRefresh={refreshSuperAdminWorkspaces}
        onSignOut={handleSignOut}
      />
    );
  } else if (!workspace) {
    screen = <LoginScreen externalError={authError} onLogin={handleLogin} />;
  } else {
    screen = (
      <TabNavigationShell
        // Inside a workspace a super admin also sees only its switched-on modules.
        user={
          isSuperAdminUser(user)
            ? { ...user, permissions: effectivePermissions(user, workspace.disabledModules) }
            : user
        }
        workspace={workspace}
        onSignOut={handleSignOut}
        onSwitchWorkspace={
          isSuperAdminUser(user) ? () => setWorkspace(null) : undefined
        }
      />
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      {screen}
      <StatusBar style="dark" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingTop: Platform.OS === "android" ? RNStatusBar.currentHeight ?? 0 : 0,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.page,
  },
  loading: {
    alignSelf: "stretch",
    padding: 16,
  },
});
