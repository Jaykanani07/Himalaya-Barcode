import { useEffect, useRef, useState } from "react";
import {
  can,
  changeStock,
  getProductPricing,
  subscribeProductByBarcode,
  t,
  type Product,
  type User,
  type Workspace,
} from "@himalaya/shared";
import { CameraView, useCameraPermissions } from "expo-camera";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { CreateProductQuickModal } from "../components/CreateProductQuickModal";
import { mapMobileAuthError } from "../lib/authErrors";
import { getMobileFirebaseClients } from "../lib/firebase";

interface ScanScreenProps {
  user: User;
  workspace: Workspace;
  isOffline: boolean;
  onSnapshotCacheChange: (fromCache: boolean) => void;
}

export function ScanScreen({
  user,
  workspace,
  isOffline,
  onSnapshotCacheChange,
}: ScanScreenProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [manualCode, setManualCode] = useState("");
  const [activeBarcode, setActiveBarcode] = useState<string | null>(null);
  const [scanPaused, setScanPaused] = useState(false);

  const [product, setProduct] = useState<Product | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [loadingProduct, setLoadingProduct] = useState(false);

  const [amountText, setAmountText] = useState("1");
  const [noteText, setNoteText] = useState("");
  const [updatingStock, setUpdatingStock] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [createModalVisible, setCreateModalVisible] = useState(false);

  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanBlockedRef = useRef(false);

  const canSeePrice = can(user, "view_price");
  const canAdd = can(user, "add_stock");
  const canRemove = can(user, "remove_stock");
  const canCreate = can(user, "edit_product");

  useEffect(() => {
    return () => {
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!activeBarcode) {
      setProduct(null);
      setPrice(null);
      setLoadingProduct(false);
      onSnapshotCacheChange(false);
      return;
    }

    setLoadingProduct(true);
    setFeedback(null);
    const clients = getMobileFirebaseClients();
    let active = true;
    let lastPricedProductId: string | null = null;

    const unsubscribe = subscribeProductByBarcode(
      clients,
      workspace.id,
      activeBarcode,
      async ({ product: found, fromCache }) => {
        if (!active) return;
        onSnapshotCacheChange(fromCache);
        setProduct(found);
        setLoadingProduct(false);

        if (found && canSeePrice && lastPricedProductId !== found.id) {
          lastPricedProductId = found.id;
          try {
            const pricing = await getProductPricing(clients, found.id);
            if (active) setPrice(pricing?.price ?? null);
          } catch {
            if (active) setPrice(null);
          }
        } else if (!found) {
          setPrice(null);
        }
      },
      (err) => {
        if (!active) return;
        setLoadingProduct(false);
        setFeedback({ type: "err", text: mapMobileAuthError(err) });
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [activeBarcode, workspace.id, canSeePrice, onSnapshotCacheChange]);

  function triggerScan(rawCode: string) {
    const clean = rawCode.trim();
    if (!clean) return;

    scanBlockedRef.current = true;
    setScanPaused(true);
    setActiveBarcode(clean);
    setManualCode(clean);

    if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    pauseTimerRef.current = setTimeout(() => {
      scanBlockedRef.current = false;
      setScanPaused(false);
    }, 1000);
  }

  async function handleStockChange(type: "add" | "remove") {
    if (!product) return;
    setFeedback(null);

    const parsedAmount = Number(amountText);
    if (
      !Number.isFinite(parsedAmount) ||
      parsedAmount <= 0 ||
      parsedAmount > 100000
    ) {
      setFeedback({ type: "err", text: t("errorInvalidStockAmount") });
      return;
    }

    setUpdatingStock(true);
    try {
      const clients = getMobileFirebaseClients();
      const commitPromise = changeStock(clients, {
        workspaceId: workspace.id,
        product,
        userId: user.id,
        type,
        amount: parsedAmount,
        allowNegativeStock: workspace.allowNegativeStock,
        note: noteText,
      });

      if (isOffline) {
        // When offline, Firestore queues the writeBatch immediately in local cache.
        void commitPromise.catch((err) => {
          setFeedback({ type: "err", text: mapMobileAuthError(err) });
        });
        setFeedback({ type: "ok", text: t("offlineQueuedNotice") });
      } else {
        await commitPromise;
        setFeedback({
          type: "ok",
          text: `${
            type === "add" ? t("stockAddedSuccess") : t("stockRemovedSuccess")
          }: ${parsedAmount} ${product.unit}`,
        });
      }
      setNoteText("");
    } catch (err) {
      setFeedback({ type: "err", text: mapMobileAuthError(err) });
    } finally {
      setUpdatingStock(false);
    }
  }

  return (
    <View style={styles.container}>
      {!permission?.granted ? (
        <View style={styles.permissionCard}>
          <Text style={styles.hintText}>{t("cameraPermissionRequired")}</Text>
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
        <View style={styles.cameraCard}>
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{
              barcodeTypes: [
                "code128",
                "qr",
                "ean13",
                "ean8",
                "upc_a",
                "upc_e",
              ],
            }}
            onBarcodeScanned={(event) => {
              if (scanBlockedRef.current || !event?.data) return;
              triggerScan(event.data);
            }}
          />
          <Text style={styles.cameraHint}>
            {scanPaused ? t("scanPausedHint") : t("scanPromptHint")}
          </Text>
        </View>
      )}

      <View style={styles.lookupRow}>
        <TextInput
          style={styles.lookupInput}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder={t("scanCodeInputPlaceholder")}
          value={manualCode}
          onChangeText={setManualCode}
        />
        <Pressable
          style={styles.lookupButton}
          onPress={() => triggerScan(manualCode)}
        >
          <Text style={styles.lookupButtonText}>
            {t("lookupBarcodeButton")}
          </Text>
        </Pressable>
      </View>

      {feedback ? (
        <Text
          style={[
            styles.feedback,
            feedback.type === "ok" ? styles.feedbackOk : styles.feedbackErr,
          ]}
        >
          {feedback.text}
        </Text>
      ) : null}

      {loadingProduct ? (
        <View style={styles.card}>
          <Text style={styles.muted}>{t("loadingText")}</Text>
        </View>
      ) : activeBarcode && !product ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("productNotFoundTitle")}</Text>
          <Text style={styles.muted}>
            {t("productNotFoundBody")}: {activeBarcode}
          </Text>
          <View style={styles.rowActions}>
            {canCreate ? (
              <Pressable
                style={styles.primaryButton}
                onPress={() => setCreateModalVisible(true)}
              >
                <Text style={styles.primaryButtonText}>
                  {t("createProductForBarcodeButton")}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              style={styles.secondaryButton}
              onPress={() => {
                setActiveBarcode(null);
                setManualCode("");
              }}
            >
              <Text style={styles.secondaryButtonText}>
                {t("clearScanButton")}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : product ? (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.flexOne}>
              <Text style={styles.cardTitle}>{product.name}</Text>
              <Text style={styles.barcodeText}>{product.barcode}</Text>
            </View>
            <Pressable
              onPress={() => {
                setActiveBarcode(null);
                setManualCode("");
                setFeedback(null);
              }}
            >
              <Text style={styles.clearLink}>{t("clearScanButton")}</Text>
            </Pressable>
          </View>

          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>{t("stockLabel")}</Text>
              <Text style={styles.metricValue}>
                {product.stock} {product.unit}
              </Text>
            </View>
            {canSeePrice ? (
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>{t("productPriceLabel")}</Text>
                <Text style={styles.metricValue}>
                  {price !== null ? price.toFixed(2) : "—"}
                </Text>
              </View>
            ) : null}
          </View>

          {typeof product.lowStockLevel === "number" &&
          product.stock <= product.lowStockLevel ? (
            <Text style={styles.lowStockWarn}>
              {t("lowStockWarningBanner")} ({product.lowStockLevel}{" "}
              {product.unit})
            </Text>
          ) : null}

          {canAdd || canRemove ? (
            <View style={styles.stockControls}>
              <View style={styles.rowActions}>
                <View style={styles.qtyWrap}>
                  <Text style={styles.label}>{t("stockAmountLabel")}</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={amountText}
                    onChangeText={setAmountText}
                  />
                </View>
                <View style={styles.noteWrap}>
                  <Text style={styles.label}>{t("stockNoteLabel")}</Text>
                  <TextInput
                    style={styles.input}
                    placeholder={t("stockNotePlaceholder")}
                    value={noteText}
                    onChangeText={setNoteText}
                  />
                </View>
              </View>

              <View style={styles.rowActions}>
                {canAdd ? (
                  <Pressable
                    style={[
                      styles.addBtn,
                      updatingStock && styles.disabled,
                    ]}
                    disabled={updatingStock}
                    onPress={() => void handleStockChange("add")}
                  >
                    <Text style={styles.actionBtnText}>
                      {updatingStock
                        ? t("updatingStockButton")
                        : t("addStockButton")}
                    </Text>
                  </Pressable>
                ) : null}
                {canRemove ? (
                  <Pressable
                    style={[
                      styles.removeBtn,
                      updatingStock && styles.disabled,
                    ]}
                    disabled={updatingStock}
                    onPress={() => void handleStockChange("remove")}
                  >
                    <Text style={styles.actionBtnText}>
                      {updatingStock
                        ? t("updatingStockButton")
                        : t("removeStockButton")}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {activeBarcode ? (
        <CreateProductQuickModal
          visible={createModalVisible}
          initialBarcode={activeBarcode}
          user={user}
          workspace={workspace}
          onClose={() => setCreateModalVisible(false)}
          onCreated={() => {
            // Re-trigger lookup so newly created product immediately appears
            setActiveBarcode(activeBarcode);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: "space-between",
    gap: 12,
    paddingBottom: 16,
  },
  permissionCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e4e4e7",
    borderWidth: 1,
    borderRadius: 14,
    padding: 18,
    gap: 12,
    alignItems: "center",
  },
  hintText: {
    fontSize: 16,
    color: "#3f3f46",
    textAlign: "center",
  },
  cameraCard: {
    borderRadius: 14,
    overflow: "hidden",
    borderColor: "#e4e4e7",
    borderWidth: 1,
    backgroundColor: "#18181b",
  },
  camera: {
    height: 190,
    width: "100%",
  },
  cameraHint: {
    color: "#f4f4f5",
    fontSize: 14,
    textAlign: "center",
    paddingVertical: 8,
  },
  lookupRow: {
    flexDirection: "row",
    gap: 8,
  },
  lookupInput: {
    flex: 1,
    minHeight: 48,
    backgroundColor: "#ffffff",
    borderColor: "#d4d4d8",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: "#18181b",
  },
  lookupButton: {
    minHeight: 48,
    backgroundColor: "#18181b",
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  lookupButtonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
  feedback: {
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    borderWidth: 1,
  },
  feedbackOk: {
    backgroundColor: "#ecfdf5",
    borderColor: "#a7f3d0",
    color: "#065f46",
  },
  feedbackErr: {
    backgroundColor: "#fef2f2",
    borderColor: "#fecaca",
    color: "#b91c1c",
  },
  card: {
    backgroundColor: "#ffffff",
    borderColor: "#e4e4e7",
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  flexOne: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#18181b",
  },
  barcodeText: {
    fontSize: 14,
    color: "#52525b",
    marginTop: 2,
  },
  clearLink: {
    minHeight: 44,
    paddingHorizontal: 8,
    fontSize: 16,
    color: "#52525b",
    textDecorationLine: "underline",
  },
  muted: {
    fontSize: 16,
    color: "#52525b",
  },
  metricsRow: {
    flexDirection: "row",
    gap: 10,
  },
  metricBox: {
    flex: 1,
    backgroundColor: "#f4f4f5",
    borderRadius: 10,
    padding: 12,
  },
  metricLabel: {
    fontSize: 14,
    color: "#52525b",
  },
  metricValue: {
    fontSize: 20,
    fontWeight: "700",
    color: "#18181b",
    marginTop: 2,
  },
  lowStockWarn: {
    backgroundColor: "#fef3c7",
    borderColor: "#fde68a",
    borderWidth: 1,
    color: "#92400e",
    padding: 10,
    borderRadius: 10,
    fontSize: 15,
    fontWeight: "600",
  },
  stockControls: {
    gap: 12,
    borderTopColor: "#f4f4f5",
    borderTopWidth: 1,
    paddingTop: 12,
  },
  rowActions: {
    flexDirection: "row",
    gap: 10,
  },
  qtyWrap: {
    width: 96,
  },
  noteWrap: {
    flex: 1,
  },
  label: {
    fontSize: 15,
    fontWeight: "600",
    color: "#3f3f46",
    marginBottom: 6,
  },
  input: {
    minHeight: 48,
    backgroundColor: "#ffffff",
    borderColor: "#d4d4d8",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: "#18181b",
  },
  addBtn: {
    flex: 1,
    minHeight: 52,
    backgroundColor: "#065f46",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  removeBtn: {
    flex: 1,
    minHeight: 52,
    backgroundColor: "#b91c1c",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: {
    opacity: 0.5,
  },
  actionBtnText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "700",
  },
  primaryButton: {
    minHeight: 48,
    backgroundColor: "#18181b",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
  secondaryButton: {
    minHeight: 48,
    borderColor: "#d4d4d8",
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonText: {
    color: "#18181b",
    fontSize: 16,
    fontWeight: "500",
  },
});
