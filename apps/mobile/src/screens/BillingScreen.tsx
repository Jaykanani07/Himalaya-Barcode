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
import {
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { mapMobileAuthError } from "../lib/authErrors";
import { getMobileFirebaseClients } from "../lib/firebase";
import { usePagedList } from "../lib/usePagedList";
import { ScrollList, SkeletonList, Tap } from "../components/ui";
import { colors } from "../theme";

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
  const [chosenTab, setSubTab] = useState<"new" | "list">("new");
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
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanBlockedRef = useRef(false);

  const canSeePrices = can(user, "view_price");
  const canCreate = canSeePrices && can(user, "create_bill");
  const subTab = canCreate ? chosenTab : "list";

  // Each visit to the list starts from the newest bill.
  const [visit, setVisit] = useState(0);
  const list = usePagedList<Bill>(
    subTab === "list" ? `${workspace.id}|${visit}` : null,
    async (cursor) => {
      const res = await fetchBillsPage(getMobileFirebaseClients(), {
        workspaceId: workspace.id,
        pageSize: BILLS_PAGE_SIZE,
        cursor,
      });
      return { items: res.bills, hasMore: res.hasMore, lastDoc: res.lastDoc };
    },
    (err) => setFeedback({ type: "err", text: mapMobileAuthError(err) })
  );
  const bills = list.items;

  useEffect(() => {
    return () => {
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    };
  }, []);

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
        <Tap
          style={styles.backBtn}
          onPress={() => setActiveBill(null)}
        >
          <Text style={styles.backBtnText}>{t("backToBillsButton")}</Text>
        </Tap>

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
                <Tap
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
                </Tap>
              );
            })}
          </View>

          <Tap
            style={styles.primaryButton}
            onPress={() => void handlePrintBill(activeBill)}
          >
            <Text style={styles.primaryButtonText}>{t("printPdfButton")}</Text>
          </Tap>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.subTabRow}>
        <Tap
          style={[styles.subTab, subTab === "new" && styles.subTabActive, !canCreate && styles.hidden]}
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
        </Tap>
        <Tap
          style={[styles.subTab, subTab === "list" && styles.subTabActive]}
          onPress={() => {
            setVisit((n) => n + 1);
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
        </Tap>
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
            <Tap
              style={styles.lookupBtn}
              onPress={() => void addBarcodeToBill(manualCode)}
            >
              <Text style={styles.lookupBtnText}>
                {t("lookupBarcodeButton")}
              </Text>
            </Tap>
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
                    <Tap
                      style={styles.qtyBtn}
                      onPress={() => updateQty(line.productId, -1)}
                    >
                      <Text style={styles.qtyBtnText}>-</Text>
                    </Tap>
                    <Text style={styles.qtyText}>{line.quantity}</Text>
                    <Tap
                      style={styles.qtyBtn}
                      onPress={() => updateQty(line.productId, 1)}
                    >
                      <Text style={styles.qtyBtnText}>+</Text>
                    </Tap>
                  </View>
                </View>
              ))
            )}

            {canSeePrices && cart.length > 0 ? (
              <Text style={styles.totalText}>
                {t("billTotalLabel")}: {runningTotal.toFixed(2)}
              </Text>
            ) : null}

            <Tap
              style={[styles.primaryButton, saving && styles.disabled]}
              disabled={saving}
              onPress={() => void handleFinishBill()}
            >
              <Text style={styles.primaryButtonText}>
                {saving ? t("finishingBillButton") : t("finishBillButton")}
              </Text>
            </Tap>
          </View>
        </>
      ) : (
        <View style={styles.listWrap}>
          {list.loading ? (
            <SkeletonList />
          ) : bills.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>{t("noBillsFound")}</Text>
            </View>
          ) : (
            <ScrollList
              hasMore={list.hasMore}
              loadingMore={list.loadingMore}
              onEndReached={list.loadMore}
            >
              {bills.map((b) => (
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
                <Tap
                  style={styles.openBtn}
                  onPress={() => setActiveBill(b)}
                >
                  <Text style={styles.openBtnText}>{t("reopenBillButton")}</Text>
                </Tap>
              </View>
              ))}
            </ScrollList>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16, paddingBottom: 24 },
  subTabRow: { flexDirection: "row", gap: 8 },
  hidden: { display: "none" },
  subTab: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.field,
    backgroundColor: colors.surface,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: "center",
  },
  subTabActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  subTabText: { fontSize: 13, fontWeight: "600", color: colors.ink },
  subTabTextActive: { color: colors.surface },
  feedback: { borderRadius: 8, padding: 8, fontSize: 13, borderWidth: 1 },
  feedbackOk: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.line,
    color: colors.accent,
  },
  feedbackErr: {
    backgroundColor: "#fbeeeb",
    borderColor: colors.line,
    color: colors.warn,
  },
  cameraCard: {
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.ink,
  },
  camera: { height: 170, width: "100%" },
  cameraHint: {
    color: colors.surface,
    fontSize: 12,
    textAlign: "center",
    paddingVertical: 8,
  },
  rowGap: { flexDirection: "row", gap: 8, alignItems: "center" },
  flexOne: { flex: 1 },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.field,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
    fontSize: 14,
    color: colors.ink,
  },
  lookupBtn: {
    backgroundColor: colors.accent,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  lookupBtnText: { color: colors.surface, fontSize: 13, fontWeight: "600" },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  title: { fontSize: 19, fontWeight: "700", color: colors.ink },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  muted: { fontSize: 12, color: colors.muted },
  cartRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingBottom: 8,
  },
  lineName: { fontSize: 14, fontWeight: "600", color: colors.ink },
  linePrice: { fontSize: 14, fontWeight: "700", color: colors.ink },
  qtyControls: { flexDirection: "row", alignItems: "center", gap: 8 },
  qtyBtn: {
    width: 30,
    height: 30,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.field,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyBtnText: { fontSize: 16, fontWeight: "700", color: colors.ink },
  qtyText: { fontSize: 14, fontWeight: "700", minWidth: 20, textAlign: "center" },
  totalText: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.ink,
    textAlign: "right",
  },
  primaryButton: {
    backgroundColor: colors.accent,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
  },
  primaryButtonText: { color: colors.surface, fontSize: 14, fontWeight: "600" },
  disabled: { opacity: 0.45 },
  backBtn: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: colors.field,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  backBtnText: { fontSize: 12, fontWeight: "600", color: colors.ink },
  linesBox: { gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8 },
  lineRow: { flexDirection: "row", justifyContent: "space-between" },
  listWrap: { gap: 8 },
  billRowCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 10,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  openBtn: {
    borderWidth: 1,
    borderColor: colors.field,
    backgroundColor: colors.surface,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  openBtnText: { fontSize: 12, fontWeight: "600", color: colors.ink },
  pager: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
});

