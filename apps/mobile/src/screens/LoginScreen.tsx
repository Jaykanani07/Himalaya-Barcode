import { useState } from "react";
import { t } from "@himalaya/shared";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { JoinedWorkspace } from "../lib/workspaceStorage";

interface LoginScreenProps {
  joined: JoinedWorkspace;
  externalError: string | null;
  onLogin: (loginId: string, password: string) => Promise<void>;
  onChangeWorkspace: () => Promise<void> | void;
}

export function LoginScreen({
  joined,
  externalError,
  onLogin,
  onChangeWorkspace,
}: LoginScreenProps) {
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setLocalError(null);
    if (!loginId.trim() || !password) {
      setLocalError(t("errorMissingFields"));
      return;
    }

    setSubmitting(true);
    try {
      await onLogin(loginId, password);
    } finally {
      setSubmitting(false);
    }
  }

  const displayError = localError || externalError;

  return (
    <View style={styles.container}>
      <Text style={styles.brand}>{t("appName")}</Text>
      <Text style={styles.title}>{t("loginTitle")}</Text>
      <Text style={styles.workspaceBadge}>
        {t("joinedWorkspaceLabel")}: {joined.workspaceId}
        {joined.qrVersion !== null ? ` (v${joined.qrVersion})` : ""}
      </Text>

      {displayError ? <Text style={styles.error}>{displayError}</Text> : null}

      <Text style={styles.label}>{t("userIdLabel")}</Text>
      <TextInput
        style={styles.input}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={t("userIdPlaceholder")}
        value={loginId}
        onChangeText={setLoginId}
      />

      <Text style={styles.label}>{t("passwordLabel")}</Text>
      <TextInput
        style={styles.input}
        secureTextEntry
        placeholder={t("passwordPlaceholder")}
        value={password}
        onChangeText={setPassword}
      />

      <Pressable
        style={[styles.primaryButton, submitting && styles.disabled]}
        disabled={submitting}
        onPress={() => void handleSubmit()}
      >
        <Text style={styles.primaryButtonText}>
          {submitting ? t("signingInButton") : t("signInButton")}
        </Text>
      </Pressable>

      <Pressable
        style={styles.secondaryButton}
        onPress={() => void onChangeWorkspace()}
      >
        <Text style={styles.secondaryButtonText}>
          {t("changeWorkspaceButton")}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fafafa",
    padding: 20,
    justifyContent: "center",
  },
  brand: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    color: "#71717a",
    marginBottom: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: "#18181b",
  },
  workspaceBadge: {
    marginTop: 6,
    marginBottom: 16,
    alignSelf: "flex-start",
    backgroundColor: "#e4e4e7",
    color: "#18181b",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    fontSize: 12,
    fontWeight: "600",
  },
  error: {
    backgroundColor: "#fef2f2",
    borderColor: "#fecaca",
    borderWidth: 1,
    color: "#b91c1c",
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
    marginBottom: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: "#3f3f46",
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#ffffff",
    borderColor: "#d4d4d8",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#18181b",
    marginBottom: 14,
  },
  primaryButton: {
    backgroundColor: "#18181b",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 4,
  },
  disabled: {
    opacity: 0.5,
  },
  primaryButtonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "600",
  },
  secondaryButton: {
    marginTop: 12,
    borderColor: "#d4d4d8",
    borderWidth: 1,
    backgroundColor: "#ffffff",
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: "#18181b",
    fontSize: 14,
    fontWeight: "500",
  },
});

