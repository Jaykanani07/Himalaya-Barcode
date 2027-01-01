import { useState } from "react";
import { APP_NAME, t } from "@himalaya/shared";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

interface LoginScreenProps {
  externalError: string | null;
  onLogin: (loginId: string, password: string) => Promise<void>;
}

export function LoginScreen({ externalError, onLogin }: LoginScreenProps) {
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
      <Text style={styles.title}>{APP_NAME}</Text>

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
  title: {
    fontSize: 26,
    fontWeight: "700",
    color: "#18181b",
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    color: "#27272a",
    marginTop: 12,
    marginBottom: 8,
  },
  input: {
    minHeight: 48,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: "#18181b",
  },
  primaryButton: {
    marginTop: 24,
    minHeight: 48,
    backgroundColor: "#18181b",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: {
    opacity: 0.6,
  },
  primaryButtonText: {
    color: "#ffffff",
    fontWeight: "600",
    fontSize: 16,
  },
  error: {
    marginBottom: 8,
    backgroundColor: "#fef2f2",
    borderColor: "#fecaca",
    borderWidth: 1,
    color: "#b91c1c",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
});
