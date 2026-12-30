import { useState } from "react";
import { getSharedCheckMessage, t, testWorkspaceRoundTrip } from "@himalaya/shared";
import { StatusBar } from "expo-status-bar";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { getMobileFirebaseClients } from "./src/lib/firebase";

export default function App() {
  const [status, setStatus] = useState<string>("");
  const [running, setRunning] = useState(false);

  const usingEmulators =
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS === "true";

  async function handleTest() {
    setRunning(true);
    setStatus(t("testWorkspaceRunning"));
    try {
      const { db } = getMobileFirebaseClients();
      const workspace = await testWorkspaceRoundTrip(
        db,
        "step3-mobile-workspace"
      );
      setStatus(
        `${t("testWorkspaceSuccess")}: ${workspace.name} (${workspace.id})`
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setStatus(`${t("testWorkspaceFailed")}: ${message}`);
    } finally {
      setRunning(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t("mobileWelcomeTitle")}</Text>
      <Text style={styles.subtitle}>{t("step2Ready")}</Text>
      <Text style={styles.badge}>{getSharedCheckMessage("mobile")}</Text>

      <Text style={styles.mode}>
        {usingEmulators ? t("firebaseEmulatorLabel") : t("firebaseLiveLabel")}
      </Text>
      <Pressable
        style={[styles.button, running && styles.buttonDisabled]}
        onPress={handleTest}
        disabled={running}
      >
        <Text style={styles.buttonText}>
          {running ? t("testWorkspaceRunning") : t("testWorkspaceButton")}
        </Text>
      </Pressable>
      {status ? <Text style={styles.status}>{status}</Text> : null}

      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: "600",
    marginBottom: 8,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    color: "#52525b",
    marginBottom: 12,
  },
  badge: {
    fontSize: 12,
    backgroundColor: "#f4f4f5",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  mode: {
    marginTop: 20,
    fontSize: 13,
    fontWeight: "500",
    color: "#3f3f46",
  },
  button: {
    marginTop: 12,
    backgroundColor: "#18181b",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "500",
  },
  status: {
    marginTop: 12,
    fontSize: 12,
    backgroundColor: "#f4f4f5",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    textAlign: "center",
  },
});
