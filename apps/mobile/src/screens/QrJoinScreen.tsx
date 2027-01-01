import { useRef, useState } from "react";
import {
  normalizeWorkspaceId,
  parseWorkspaceQrPayload,
  t,
} from "@himalaya/shared";
import { CameraView, useCameraPermissions } from "expo-camera";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { JoinedWorkspace } from "../lib/workspaceStorage";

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
          <Pressable
            style={styles.primaryButton}
            onPress={() => void requestPermission()}
          >
            <Text style={styles.primaryButtonText}>
              {t("grantCameraPermissionButton")}
            </Text>
          </Pressable>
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

      <Pressable
        style={styles.linkButton}
        onPress={() => setShowManual((prev) => !prev)}
      >
        <Text style={styles.linkText}>{t("manualWorkspaceCodeToggle")}</Text>
      </Pressable>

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
          <Pressable
            style={styles.primaryButton}
            onPress={() => void handleManualContinue()}
          >
            <Text style={styles.primaryButtonText}>{t("continueButton")}</Text>
          </Pressable>
        </View>
      ) : null}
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
  subtitle: {
    marginTop: 4,
    fontSize: 14,
    color: "#52525b",
    marginBottom: 16,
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
  permissionBox: {
    backgroundColor: "#ffffff",
    borderColor: "#e4e4e7",
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    gap: 12,
  },
  permissionText: {
    fontSize: 14,
    color: "#3f3f46",
    textAlign: "center",
  },
  cameraWrapper: {
    height: 280,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#000000",
    borderWidth: 1,
    borderColor: "#e4e4e7",
  },
  camera: {
    flex: 1,
  },
  linkButton: {
    marginTop: 16,
    alignItems: "center",
    paddingVertical: 6,
  },
  linkText: {
    fontSize: 13,
    color: "#18181b",
    textDecorationLine: "underline",
  },
  manualBox: {
    marginTop: 10,
    gap: 10,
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
  },
  primaryButton: {
    backgroundColor: "#18181b",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
});

