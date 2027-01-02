import { useRef, useState } from "react";
import {
  normalizeWorkspaceId,
  parseWorkspaceQrPayload,
  t,
} from "@himalaya/shared";
import { CameraView, useCameraPermissions } from "expo-camera";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Tap } from "../components/ui";
import type { JoinedWorkspace } from "../lib/workspaceStorage";
import { colors } from "../theme";

interface QrJoinScreenProps {
  onJoined: (joined: JoinedWorkspace) => Promise<void> | void;
}

export function QrJoinScreen({ onJoined }: QrJoinScreenProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState<string | null>(null);
  const [showManual, setShowManual] = useState(false);
  const [manualInput, setManualInput] = useState("");
  const lastScanAtRef = useRef(0);

  async function handleQrScanned(data: string) {
    const now = Date.now();
    if (now - lastScanAtRef.current < 1500) return;
    lastScanAtRef.current = now;

    const payload = parseWorkspaceQrPayload(data);
    if (!payload) {
      setError(t("invalidWorkspaceQr"));
      return;
    }

    setError(null);
    await onJoined({
      workspaceId: payload.workspaceId,
      qrVersion: payload.qrVersion,
    });
  }

  async function handleManualContinue() {
    setError(null);
    const trimmed = manualInput.trim();
    if (!trimmed) {
      setError(t("errorMissingFields"));
      return;
    }

    const parsedQr = parseWorkspaceQrPayload(trimmed);
    if (parsedQr) {
      await onJoined({
        workspaceId: parsedQr.workspaceId,
        qrVersion: parsedQr.qrVersion,
      });
      return;
    }

    const cleanId = normalizeWorkspaceId(trimmed);
    if (!cleanId) {
      setError(t("invalidWorkspaceQr"));
      return;
    }

    await onJoined({
      workspaceId: cleanId,
      qrVersion: null,
    });
  }

  return (
    <View style={styles.container}>
      <Text style={styles.brand}>{t("appName")}</Text>
      <Text style={styles.title}>{t("mobileJoinTitle")}</Text>
      <Text style={styles.subtitle}>{t("mobileJoinSubtitle")}</Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {!permission?.granted ? (
        <View style={styles.permissionBox}>
          <Text style={styles.permissionText}>
            {t("cameraPermissionRequired")}
          </Text>
          <Tap
            style={styles.primaryButton}
            onPress={() => void requestPermission()}
          >
            <Text style={styles.primaryButtonText}>
              {t("grantCameraPermissionButton")}
            </Text>
          </Tap>
        </View>
      ) : (
        <View style={styles.cameraWrapper}>
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={(event) => {
              if (event?.data) {
                void handleQrScanned(event.data);
              }
            }}
          />
        </View>
      )}

      <Tap
        style={styles.linkButton}
        onPress={() => setShowManual((prev) => !prev)}
      >
        <Text style={styles.linkText}>{t("manualWorkspaceCodeToggle")}</Text>
      </Tap>

      {showManual ? (
        <View style={styles.manualBox}>
          <TextInput
            style={styles.input}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={t("manualWorkspaceCodeHint")}
            value={manualInput}
            onChangeText={setManualInput}
          />
          <Tap
            style={styles.primaryButton}
            onPress={() => void handleManualContinue()}
          >
            <Text style={styles.primaryButtonText}>{t("continueButton")}</Text>
          </Tap>
        </View>
      ) : null}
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
  brand: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    color: colors.muted,
    marginBottom: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.ink,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 14,
    color: colors.muted,
    marginBottom: 16,
  },
  error: {
    backgroundColor: "#fbeeeb",
    borderColor: colors.line,
    borderWidth: 1,
    color: colors.warn,
    padding: 8,
    borderRadius: 8,
    fontSize: 13,
    marginBottom: 16,
  },
  permissionBox: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    gap: 16,
  },
  permissionText: {
    fontSize: 14,
    color: colors.ink,
    textAlign: "center",
  },
  cameraWrapper: {
    height: 280,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#000000",
    borderWidth: 1,
    borderColor: colors.line,
  },
  camera: {
    flex: 1,
  },
  linkButton: {
    marginTop: 16,
    alignItems: "center",
    paddingVertical: 8,
  },
  linkText: {
    fontSize: 13,
    color: colors.ink,
    textDecorationLine: "underline",
  },
  manualBox: {
    marginTop: 8,
    gap: 8,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.field,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
    color: colors.ink,
  },
  primaryButton: {
    backgroundColor: colors.accent,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: "center",
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: 14,
    fontWeight: "600",
  },
});

