import { useEffect, useRef, useState } from "react";
import {
  loadSessionForAuthUser,
  signInWithWorkspaceId,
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
import {
  clearJoinedWorkspace,
  loadJoinedWorkspace,
  saveJoinedWorkspace,
  type JoinedWorkspace,
} from "./src/lib/workspaceStorage";
import { LoginScreen } from "./src/screens/LoginScreen";
import { QrJoinScreen } from "./src/screens/QrJoinScreen";
import { TabNavigationShell } from "./src/screens/TabNavigationShell";

export default function App() {
  const [joined, setJoined] = useState<JoinedWorkspace | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const authOpInFlightRef = useRef(false);

  useEffect(() => {
    let active = true;
    const clients = getMobileFirebaseClients();
    let unsubscribeAuth = () => {};

    (async () => {
      const savedJoined = await loadJoinedWorkspace();
      if (!active) return;
      setJoined(savedJoined);

      unsubscribeAuth = onAuthStateChanged(clients.auth, async (authUser) => {
        if (!active || authOpInFlightRef.current) return;

        if (!authUser) {
          setUser(null);
          setWorkspace(null);
          setInitializing(false);
          return;
        }

        try {
          const session = await loadSessionForAuthUser(clients, authUser);
          if (!active) return;

          if (!session) {
            setUser(null);
            setWorkspace(null);
          } else if (
            savedJoined?.qrVersion !== null &&
            savedJoined?.qrVersion !== undefined &&
            session.workspace.qrVersion > savedJoined.qrVersion
          ) {
            await signOutSession(clients);
            await clearJoinedWorkspace();
            setJoined(null);
            setUser(null);
            setWorkspace(null);
            setAuthError(t("staleWorkspaceQr"));
          } else {
            setUser(session.user);
            setWorkspace(session.workspace);
          }
        } catch (err) {
          if (active) {
            setUser(null);
            setWorkspace(null);
            setAuthError(mapMobileAuthError(err));
          }
        } finally {
          if (active) {
            setInitializing(false);
          }
        }
      });
    })();

    return () => {
      active = false;
      unsubscribeAuth();
    };
  }, []);

  async function handleJoined(next: JoinedWorkspace) {
    setAuthError(null);
    await saveJoinedWorkspace(next);
    setJoined(next);
  }

  async function handleLogin(loginId: string, password: string) {
    if (!joined) return;
    setAuthError(null);
    authOpInFlightRef.current = true;
    const clients = getMobileFirebaseClients();

    try {
      const session = await signInWithWorkspaceId(clients, {
        workspaceId: joined.workspaceId,
        loginId,
        password,
      });

      if (
        joined.qrVersion !== null &&
        session.workspace.qrVersion > joined.qrVersion
      ) {
        await signOutSession(clients);
        await clearJoinedWorkspace();
        setJoined(null);
        throw new Error("STALE_WORKSPACE_QR");
      }

      setUser(session.user);
      setWorkspace(session.workspace);
    } catch (err) {
      setUser(null);
      setWorkspace(null);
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
  }

  async function handleChangeWorkspace() {
    const clients = getMobileFirebaseClients();
    if (clients.auth.currentUser) {
      await signOutSession(clients);
    }
    await clearJoinedWorkspace();
    setUser(null);
    setWorkspace(null);
    setJoined(null);
    setAuthError(null);
  }

  let screen = null;
  if (initializing) {
    screen = (
      <View style={styles.center}>
        <Text style={styles.loadingText}>{t("loadingSession")}</Text>
      </View>
    );
  } else if (!joined) {
    screen = <QrJoinScreen onJoined={handleJoined} />;
  } else if (!user || !workspace) {
    screen = (
      <LoginScreen
        joined={joined}
        externalError={authError}
        onLogin={handleLogin}
        onChangeWorkspace={handleChangeWorkspace}
      />
    );
  } else {
    screen = (
      <TabNavigationShell
        user={user}
        workspace={workspace}
        onSignOut={handleSignOut}
        onChangeWorkspace={handleChangeWorkspace}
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
    fontSize: 14,
    color: "#52525b",
  },
});
