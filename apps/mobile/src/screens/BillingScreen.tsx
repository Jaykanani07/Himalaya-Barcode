import { useEffect, useRef, useState } from "react";
import {
  BILLS_PAGE_SIZE,
  buildBillHtml,
  can,
  createBillTransaction,
  fetchBillsPage,
  findProductByBarcode,
  getProductPricing,
  t,
  type Bill,
  type ReceiptFormat,
  type User,
  type Workspace,
} from "@himalaya/shared";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Print from "expo-print";
import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { mapMobileAuthError } from "../lib/authErrors";
import { getMobileFirebaseClients } from "../lib/firebase";

interface CartLine {
  productId: string;
  name: string;
  barcode: string;
  price: number;
  quantity: number;
  availableStock: number;
}

interface BillingScreenProps {
  user: User;
  workspace: Workspace;
}

export function BillingScreen({ user, workspace }: BillingScreenProps) {
  const [subTab, setSubTab] = useState<"new" | "list">("new");
  const [permission, requestPermission] = useCameraPermissions();
  const [scanPaused, setScanPaused] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [activeBill, setActiveBill] = useState<Bill | null>(null);
  const [paperWidth, setPaperWidth] = useState<ReceiptFormat>("standard");
  const [bills, setBills] = useState<Bill[]>([]);
  const [loadingBills, setLoadingBills] = useState(false);
  const [cursorStack, setCursorStack] = useState<
    Array<QueryDocumentSnapshot<DocumentData> | null>
  >([null]);
  const [hasMore, setHasMore] = useState(false);
  const [lastDoc, setLastDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanBlockedRef = useRef(false);

  const canSeePrices = can(user, "view_price");
  const currentCursor = cursorStack[cursorStack.length - 1] ?? null;

  useEffect(() => {
    return () => {
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (subTab !== "list") return;
    let active = true;
    const clients = getMobileFirebaseClients();
    fetchBillsPage(clients, {
      workspaceId: workspace.id,
      pageSize: BILLS_PAGE_SIZE,
      cursor: currentCursor,
    })
      .then((res) => {
        if (!active) return;
        setBills(res.bills);
        setHasMore(res.hasMore);
        setLastDoc(res.lastDoc);
      })
      .catch((err) => {
        if (active) setFeedback({ type: "err", text: mapMobileAuthError(err) });
      })
      .finally(() => {
        if (active) setLoadingBills(false);
      });

    return () => {
      active = false;
    };
  }, [subTab, workspace.id, currentCursor]);

  async function addBarcodeToBill(rawCode: string) {
    const code = rawCode.trim();
    if (!code) return;

    setFeedback(null);
    const clients = getMobileFirebaseClients();
    try {
      const product = await findProductByBarcode(clients, workspace.id, code);
      if (!product) {
        setFeedback({
          type: "err",
          text: `${t("productNotFoundBody")}: ${code}`,
        });
        return;
      }

      let price = 0;
      if (canSeePrices) {
        const pricing = await getProductPricing(clients, product.id);
        price = pricing?.price ?? 0;
      }

      setCart((prev) => {
        const idx = prev.findIndex((l) => l.productId === product.id);
        if (idx >= 0) {
          return prev.map((l, i) =>
            i === idx ? { ...l, quantity: l.quantity + 1 } : l
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            barcode: product.barcode,
            price,
            quantity: 1,
            availableStock: product.stock,
          },
        ];
      });
      setManualCode("");
    } catch (err) {
      setFeedback({ type: "err", text: mapMobileAuthError(err) });
    }
  }

  function handleCameraScan(data: string) {
    if (scanBlockedRef.current) return;
    scanBlockedRef.current = true;
    setScanPaused(true);
    void addBarcodeToBill(data);

    if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    pauseTimerRef.current = setTimeout(() => {
      scanBlockedRef.current = false;
      setScanPaused(false);
    }, 1000);
  }

  function updateQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((l) =>
          l.productId === productId
            ? { ...l, quantity: l.quantity + delta }
            : l
        )
        .filter((l) => l.quantity > 0)
    );
  }

  async function handlePrintBill(bill: Bill) {
    const html = buildBillHtml(bill, workspace.name, canSeePrices, paperWidth);
    await Print.printAsync({ html });
  }

  async function handleFinishBill() {
    setFeedback(null);
    if (cart.length === 0) {
      setFeedback({ type: "err", text: t("errorEmptyBill") });
      return;
    }

    setSaving(true);
    try {
      const clients = getMobileFirebaseClients();
      const saved = await createBillTransaction(clients, {
        workspace,
        user,
        customerName,
        lines: cart.map((l) => ({
          productId: l.productId,
          name: l.name,
          barcode: l.barcode,
          price: l.price,
          quantity: l.quantity,
        })),
      });
      setCart([]);
      setCustomerName("");
      setActiveBill(saved);
      setFeedback({
        type: "ok",
        text: `${t("billSavedSuccess")}: ${t("billNumberPrefix")}${saved.billNumber}`,
      });
    } catch (err) {
      setFeedback({ type: "err", text: mapMobileAuthError(err) });
    } finally {
      setSaving(false);
    }
  }

  const runningTotal = cart.reduce(
    (sum, line) => sum + line.price * line.quantity,
    0
  );

  if (activeBill) {
    return (
      <View style={styles.container}>
        <Pressable
          style={styles.backBtn}
          onPress={() => setActiveBill(null)}
        >
          <Text style={styles.backBtnText}>{t("backToBillsButton")}</Text>
        </Pressable>

        <View style={styles.card}>
          <Text style={styles.title}>
            {t("billNumberPrefix")}
            {activeBill.billNumber}
          </Text>
          <Text style={styles.muted}>
            {new Date(activeBill.createdAt).toLocaleString()}
          </Text>
          {activeBill.customerName ? (
            <Text style={styles.muted}>{activeBill.customerName}</Text>
          ) : null}

          <View style={styles.linesBox}>
            {activeBill.lines.map((line) => (
              <View key={line.productId} style={styles.lineRow}>
                <Text style={styles.lineName}>
                  {line.name} × {line.quantity}
                </Text>
                {canSeePrices ? (
                  <Text style={styles.linePrice}>
                    {(line.price * line.quantity).toFixed(2)}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>

          {canSeePrices ? (
            <Text style={styles.totalText}>
              {t("billTotalLabel")}: {activeBill.total.toFixed(2)}
            </Text>
          ) : null}

          <View style={styles.subTabRow}>
            {(["standard", "80mm", "58mm"] as const).map((fmt) => {
              const selected = paperWidth === fmt;
              const label =
                fmt === "standard"
                  ? t("receiptStandardLabel")
                  : fmt === "80mm"
                    ? t("receipt80mmLabel")
                    : t("receipt58mmLabel");
              return (
                <Pressable
                  key={fmt}
                  style={[styles.subTab, selected && styles.subTabActive]}
                  onPress={() => setPaperWidth(fmt)}
                >
                  <Text
                    style={[
                      styles.subTabText,
                      selected && styles.subTabTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            style={styles.primaryButton}
            onPress={() => void handlePrintBill(activeBill)}
          >
            <Text style={styles.primaryButtonText}>{t("printPdfButton")}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.subTabRow}>
        <Pressable
          style={[styles.subTab, subTab === "new" && styles.subTabActive]}
          onPress={() => setSubTab("new")}
        >
          <Text
            style={[
              styles.subTabText,
              subTab === "new" && styles.subTabTextActive,
            ]}
          >
            {t("newBillTab")}
          </Text>
        </Pressable>
        <Pressable
          style={[styles.subTab, subTab === "list" && styles.subTabActive]}
          onPress={() => {
            setLoadingBills(true);
            setCursorStack([null]);
            setSubTab("list");
          }}
        >
          <Text
            style={[
              styles.subTabText,
              subTab === "list" && styles.subTabTextActive,
            ]}
          >
            {t("billsListTab")}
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

      {subTab === "new" ? (
        <>
          {!permission?.granted ? (
            <View style={styles.card}>
              <Text style={styles.muted}>{t("cameraPermissionRequired")}</Text>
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
                  barcodeTypes: ["code128", "qr", "ean13", "ean8"],
                }}
                onBarcodeScanned={(event) => {
                  if (event?.data) handleCameraScan(event.data);
                }}
              />
              <Text style={styles.cameraHint}>
                {scanPaused ? t("scanPausedHint") : t("scanPromptHint")}
              </Text>
            </View>
          )}

          <View style={styles.rowGap}>
            <TextInput
              style={[styles.input, styles.flexOne]}
              autoCapitalize="characters"
              placeholder={t("scanCodeInputPlaceholder")}
              value={manualCode}
              onChangeText={setManualCode}
            />
            <Pressable
              style={styles.lookupBtn}
              onPress={() => void addBarcodeToBill(manualCode)}
            >
              <Text style={styles.lookupBtnText}>
                {t("lookupBarcodeButton")}
              </Text>
            </Pressable>
          </View>

          <TextInput
            style={styles.input}
            placeholder={t("customerNamePlaceholder")}
            value={customerName}
            onChangeText={setCustomerName}
          />

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t("billLinesTitle")}</Text>
            {cart.length === 0 ? (
              <Text style={styles.muted}>{t("billEmptyLines")}</Text>
            ) : (
              cart.map((line) => (
                <View key={line.productId} style={styles.cartRow}>
                  <View style={styles.flexOne}>
                    <Text style={styles.lineName}>{line.name}</Text>
                    <Text style={styles.muted}>
                      {t("availableStockHint")}: {line.availableStock}
                      {canSeePrices ? ` • ${line.price.toFixed(2)}` : ""}
                    </Text>
                  </View>
                  <View style={styles.qtyControls}>
                    <Pressable
                      style={styles.qtyBtn}
                      onPress={() => updateQty(line.productId, -1)}
                    >
                      <Text style={styles.qtyBtnText}>-</Text>
                    </Pressable>
                    <Text style={styles.qtyText}>{line.quantity}</Text>
                    <Pressable
                      style={styles.qtyBtn}
                      onPress={() => updateQty(line.productId, 1)}
                    >
                      <Text style={styles.qtyBtnText}>+</Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}

            {canSeePrices && cart.length > 0 ? (
              <Text style={styles.totalText}>
                {t("billTotalLabel")}: {runningTotal.toFixed(2)}
              </Text>
            ) : null}

            <Pressable
              style={[styles.primaryButton, saving && styles.disabled]}
              disabled={saving}
              onPress={() => void handleFinishBill()}
            >
              <Text style={styles.primaryButtonText}>
                {saving ? t("finishingBillButton") : t("finishBillButton")}
              </Text>
            </Pressable>
          </View>
        </>
      ) : (
        <View style={styles.listWrap}>
          {loadingBills ? (
            <View style={styles.card}>
              <Text style={styles.muted}>{t("loadingText")}</Text>
            </View>
          ) : bills.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>{t("noBillsFound")}</Text>
            </View>
          ) : (
            bills.map((b) => (
              <View key={b.id} style={styles.billRowCard}>
                <View style={styles.flexOne}>
                  <Text style={styles.lineName}>
                    {t("billNumberPrefix")}
                    {b.billNumber}
                    {b.customerName ? ` • ${b.customerName}` : ""}
                  </Text>
                  <Text style={styles.muted}>
                    {new Date(b.createdAt).toLocaleString()} • {b.lines.length}{" "}
                    items
                    {canSeePrices ? ` • ${b.total.toFixed(2)}` : ""}
                  </Text>
                </View>
                <Pressable
                  style={styles.openBtn}
                  onPress={() => setActiveBill(b)}
                >
                  <Text style={styles.openBtnText}>{t("reopenBillButton")}</Text>
                </Pressable>
              </View>
            ))
          )}

          <View style={styles.pager}>
            <Text style={styles.muted}>
              {t("pageLabel")} {cursorStack.length}
            </Text>
            <View style={styles.rowGap}>
              <Pressable
                style={[
                  styles.openBtn,
                  cursorStack.length <= 1 && styles.disabled,
                ]}
                disabled={cursorStack.length <= 1}
                onPress={() => {
                  setLoadingBills(true);
                  setCursorStack((p) => p.slice(0, -1));
                }}
              >
                <Text style={styles.openBtnText}>
                  {t("previousPageButton")}
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.openBtn,
                  (!hasMore || !lastDoc) && styles.disabled,
                ]}
                disabled={!hasMore || !lastDoc}
                onPress={() => {
                  if (!lastDoc) return;
                  setLoadingBills(true);
                  setCursorStack((p) => [...p, lastDoc]);
                }}
              >
                <Text style={styles.openBtnText}>{t("nextPageButton")}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12, paddingBottom: 24 },
  subTabRow: { flexDirection: "row", gap: 8 },
  subTab: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#ffffff",
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: "center",
  },
  subTabActive: { backgroundColor: "#18181b", borderColor: "#18181b" },
  subTabText: { fontSize: 13, fontWeight: "600", color: "#3f3f46" },
  subTabTextActive: { color: "#ffffff" },
  feedback: { borderRadius: 8, padding: 10, fontSize: 13, borderWidth: 1 },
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
  cameraCard: {
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e4e4e7",
    backgroundColor: "#18181b",
  },
  camera: { height: 170, width: "100%" },
  cameraHint: {
    color: "#f4f4f5",
    fontSize: 12,
    textAlign: "center",
    paddingVertical: 7,
  },
  rowGap: { flexDirection: "row", gap: 8, alignItems: "center" },
  flexOne: { flex: 1 },
  input: {
    backgroundColor: "#ffffff",
    borderColor: "#d4d4d8",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: "#18181b",
  },
  lookupBtn: {
    backgroundColor: "#18181b",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  lookupBtnText: { color: "#ffffff", fontSize: 13, fontWeight: "600" },
  card: {
    backgroundColor: "#ffffff",
    borderColor: "#e4e4e7",
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  title: { fontSize: 19, fontWeight: "700", color: "#18181b" },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: "#18181b" },
  muted: { fontSize: 12, color: "#52525b" },
  cartRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#f4f4f5",
    paddingBottom: 8,
  },
  lineName: { fontSize: 14, fontWeight: "600", color: "#18181b" },
  linePrice: { fontSize: 14, fontWeight: "700", color: "#18181b" },
  qtyControls: { flexDirection: "row", alignItems: "center", gap: 8 },
  qtyBtn: {
    width: 30,
    height: 30,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    alignItems: "center",
    justifyContent: "center",
  },
  qtyBtnText: { fontSize: 16, fontWeight: "700", color: "#18181b" },
  qtyText: { fontSize: 14, fontWeight: "700", minWidth: 20, textAlign: "center" },
  totalText: {
    fontSize: 17,
    fontWeight: "700",
    color: "#18181b",
    textAlign: "right",
  },
  primaryButton: {
    backgroundColor: "#18181b",
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
  },
  primaryButtonText: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
  disabled: { opacity: 0.45 },
  backBtn: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#ffffff",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  backBtnText: { fontSize: 12, fontWeight: "600", color: "#18181b" },
  linesBox: { gap: 6, borderTopWidth: 1, borderTopColor: "#f4f4f5", paddingTop: 8 },
  lineRow: { flexDirection: "row", justifyContent: "space-between" },
  listWrap: { gap: 8 },
  billRowCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e4e4e7",
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  openBtn: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#ffffff",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  openBtnText: { fontSize: 12, fontWeight: "600", color: "#18181b" },
  pager: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
});

