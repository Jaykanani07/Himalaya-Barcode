import { useEffect, useRef, useState } from "react";
import {
  isSuperAdminUser,
  listWorkspaces,
  loadSessionForAuthUser,
  signInWithUserId,
  signOutSession,
  t,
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
import { mapMobileAuthError } from "./src/lib/authErrors";
import { getMobileFirebaseClients } from "./src/lib/firebase";
import { LoginScreen } from "./src/screens/LoginScreen";
import { TabNavigationShell } from "./src/screens/TabNavigationShell";
import { WorkspacePickerScreen } from "./src/screens/WorkspacePickerScreen";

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
        <Text style={styles.loadingText}>{t("loadingSession")}</Text>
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
        user={user}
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
    backgroundColor: "#ffffff",
    paddingTop: Platform.OS === "android" ? RNStatusBar.currentHeight ?? 0 : 0,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fafafa",
  },
  loadingText: {
    fontSize: 16,
    color: "#52525b",
  },
});
