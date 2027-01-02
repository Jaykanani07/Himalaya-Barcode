import { useState } from "react";
import { APP_NAME, t } from "@himalaya/shared";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Tap } from "../components/ui";
import { colors } from "../theme";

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
      <View style={styles.mark} accessibilityElementsHidden>
        {[5, 2, 8, 2, 5].map((width, i) => (
          <View key={i} style={[styles.bar, { width }]} />
        ))}
      </View>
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

      <Tap
        style={[styles.primaryButton, submitting && styles.disabled]}
        disabled={submitting}
        onPress={() => void handleSubmit()}
      >
        <Text style={styles.primaryButtonText}>
          {submitting ? t("signingInButton") : t("signInButton")}
        </Text>
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.page,
    padding: 24,
    justifyContent: "center",
  },
  mark: {
    flexDirection: "row",
    gap: 4,
    height: 36,
    marginBottom: 16,
  },
  bar: {
    backgroundColor: colors.accent,
    height: "100%",
  },
  title: {
    fontSize: 26,
    fontWeight: "700",
    color: colors.ink,
    marginBottom: 24,
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.ink,
    marginTop: 16,
    marginBottom: 8,
  },
  input: {
    minHeight: 48,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.field,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 16,
    color: colors.ink,
  },
  primaryButton: {
    marginTop: 24,
    minHeight: 48,
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: {
    opacity: 0.6,
  },
  primaryButtonText: {
    color: colors.surface,
    fontWeight: "600",
    fontSize: 16,
  },
  error: {
    marginBottom: 8,
    backgroundColor: "#fbeeeb",
    borderColor: colors.line,
    borderWidth: 1,
    color: colors.warn,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 16,
  },
});
