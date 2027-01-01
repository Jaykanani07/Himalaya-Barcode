"use client";

import { useEffect, useState } from "react";
import {
  BILLS_PAGE_SIZE,
  can,
  canAny,
  createBillTransaction,
  fetchBillsPage,
  findProductByBarcode,
  getProductPricing,
  searchProductsByPrefix,
  t,
  type Bill,
  type Product,
} from "@himalaya/shared";
import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";
import { AccessDenied } from "@/components/AccessDenied";
import { BillReceiptView } from "@/components/BillReceiptView";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { WebBarcodeScanner } from "@/components/WebBarcodeScanner";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";

interface CartLine {
  productId: string;
  name: string;
  barcode: string;
  price: number;
  quantity: number;
  availableStock: number;
}

function BillingContent() {
  const { user, workspace } = useAuth();

  const [tab, setTab] = useState<"new" | "list">("new");
  const [searchText, setSearchText] = useState("");
  const [matches, setMatches] = useState<Product[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [activeBill, setActiveBill] = useState<Bill | null>(null);
  const [bills, setBills] = useState<Bill[]>([]);
  const [loadingBills, setLoadingBills] = useState(false);
  const [cursorStack, setCursorStack] = useState<
    Array<QueryDocumentSnapshot<DocumentData> | null>
  >([null]);
  const [hasMore, setHasMore] = useState(false);
  const [lastDoc, setLastDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const canAccess = canAny(user, ["create_bill", "view_all_history"]);
  const canCreateBill = can(user, "create_bill");
  const canSeePrices = can(user, "view_price");
  const currentCursor = cursorStack[cursorStack.length - 1] ?? null;

  useEffect(() => {
    if (!workspace || !canAccess || tab !== "list") return;
    let active = true;
    const clients = getWebFirebaseClients();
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
        if (active) setFeedback({ type: "err", text: mapAuthError(err) });
      })
      .finally(() => {
        if (active) setLoadingBills(false);
      });

    return () => {
      active = false;
    };
  }, [workspace, canAccess, tab, currentCursor]);

  if (!user || !workspace) return null;
  if (!canAccess) return <AccessDenied />;

  async function addProductToCart(product: Product) {
    if (!workspace) return;
    setFeedback(null);
    const clients = getWebFirebaseClients();
    let price = 0;
    if (canSeePrices) {
      const pricing = await getProductPricing(clients, product.id);
      price = pricing?.price ?? 0;
    }

    setCart((prev) => {
      const existing = prev.find((l) => l.productId === product.id);
      if (existing) {
        return prev.map((l) =>
          l.productId === product.id ? { ...l, quantity: l.quantity + 1 } : l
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
    setSearchText("");
    setMatches([]);
  }

  async function handleBarcodeScan(code: string) {
    if (!workspace) return;
    const clients = getWebFirebaseClients();
    try {
      const exact = await findProductByBarcode(
        clients,
        workspace.id,
        code.trim()
      );
      if (!exact) {
        setFeedback({
          type: "err",
          text: `${t("productNotFoundBody")}: ${code.trim()}`,
        });
        return;
      }
      await addProductToCart(exact);
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    }
  }

  async function handleSearchChange(text: string) {
    setSearchText(text);
    const trimmed = text.trim();
    if (!trimmed || !workspace) {
      setMatches([]);
      return;
    }
    const clients = getWebFirebaseClients();
    try {
      const exact = await findProductByBarcode(clients, workspace.id, trimmed);
      if (exact) {
        setMatches([exact]);
        return;
      }
      const list = await searchProductsByPrefix(clients, workspace.id, trimmed, 10);
      setMatches(list);
    } catch {
      setMatches([]);
    }
  }

  function updateQuantity(productId: string, qty: number) {
    if (qty <= 0) {
      setCart((prev) => prev.filter((l) => l.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((l) =>
        l.productId === productId ? { ...l, quantity: qty } : l
      )
    );
  }

  async function handleFinishBill() {
    if (!workspace || !user) return;
    setFeedback(null);
    if (cart.length === 0) {
      setFeedback({ type: "err", text: t("errorEmptyBill") });
      return;
    }

    setSaving(true);
    try {
      const clients = getWebFirebaseClients();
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
      setFeedback({ type: "err", text: mapAuthError(err) });
    } finally {
      setSaving(false);
    }
  }

  if (activeBill) {
    return (
      <BillReceiptView
        bill={activeBill}
        shopName={workspace.name}
        showPrices={canSeePrices}
        onClose={() => setActiveBill(null)}
      />
    );
  }

  const runningTotal = cart.reduce((sum, l) => sum + l.price * l.quantity, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("billingTitle")}
        </h1>
        <div className="flex gap-2">
          {canCreateBill ? (
            <button
              type="button"
              onClick={() => setTab("new")}
              className={`min-h-[44px] rounded-xl px-4 py-2 text-base font-medium ${
                tab === "new"
                  ? "bg-zinc-900 text-white"
                  : "border border-zinc-300 bg-white text-zinc-700"
              }`}
            >
              {t("newBillTab")}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setLoadingBills(true);
              setCursorStack([null]);
              setTab("list");
            }}
            className={`min-h-[44px] rounded-xl px-4 py-2 text-base font-medium ${
              tab === "list"
                ? "bg-zinc-900 text-white"
                : "border border-zinc-300 bg-white text-zinc-700"
            }`}
          >
            {t("billsListTab")}
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`rounded-lg border px-4 py-2.5 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {tab === "new" && canCreateBill ? (
        <div className="space-y-4">
          <WebBarcodeScanner onScan={(code) => void handleBarcodeScan(code)} />

          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:grid-cols-2">
            <div className="relative">
              <input
                type="text"
                placeholder={t("billAddProductPlaceholder")}
                value={searchText}
                onChange={(e) => void handleSearchChange(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-zinc-300 px-4 py-3 text-base focus:border-zinc-900 focus:outline-none"
              />
              {matches.length > 0 ? (
                <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-zinc-200 bg-white shadow-lg">
                  {matches.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => void addProductToCart(p)}
                      className="flex min-h-[44px] w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-base hover:bg-zinc-100"
                    >
                      <span className="font-medium text-zinc-900">
                        {p.name}
                      </span>
                      <span className="font-mono text-sm text-zinc-500">
                        {p.barcode} ({p.stock} {p.unit})
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <input
              type="text"
              placeholder={t("customerNamePlaceholder")}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-zinc-300 px-4 py-3 text-base focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <section className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-semibold text-zinc-900">
              {t("billLinesTitle")}
            </h2>
            {cart.length === 0 ? (
              <p className="mt-3 text-sm text-zinc-500">{t("billEmptyLines")}</p>
            ) : (
              <div className="mt-3 divide-y divide-zinc-100">
                {cart.map((line) => (
                  <div
                    key={line.productId}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-zinc-900">
                        {line.name}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {t("availableStockHint")}: {line.availableStock}
                        {canSeePrices ? ` • ${line.price.toFixed(2)}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        value={line.quantity}
                        onChange={(e) =>
                          updateQuantity(
                            line.productId,
                            Number(e.target.value) || 0
                          )
                        }
                        className="min-h-[44px] w-20 rounded-xl border border-zinc-300 px-3 py-2 text-base"
                      />
                      <button
                        type="button"
                        onClick={() => updateQuantity(line.productId, 0)}
                        className="min-h-[44px] rounded-xl border border-zinc-300 px-3 py-2 text-base text-zinc-700 hover:bg-zinc-100"
                      >
                        {t("removeLineButton")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-3 border-t border-zinc-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              {canSeePrices ? (
                <p className="text-xl font-bold text-zinc-900">
                  {t("billTotalLabel")}: {runningTotal.toFixed(2)}
                </p>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinishBill()}
                className="min-h-[48px] w-full rounded-xl bg-zinc-900 px-5 py-3 text-base font-semibold text-white hover:bg-zinc-700 disabled:opacity-50 sm:w-auto"
              >
                {saving ? t("finishingBillButton") : t("finishBillButton")}
              </button>
            </div>
          </section>
        </div>
      ) : (
        <section className="rounded-xl border border-zinc-200 bg-white p-5">
          {loadingBills ? (
            <p className="text-sm text-zinc-500">{t("loadingText")}</p>
          ) : bills.length === 0 ? (
            <p className="text-sm text-zinc-500">{t("noBillsFound")}</p>
          ) : (
            <div className="divide-y divide-zinc-100">
              {bills.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-zinc-900">
                      {t("billNumberPrefix")}
                      {b.billNumber}
                      {b.customerName ? ` • ${b.customerName}` : ""}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {new Date(b.createdAt).toLocaleString()} •{" "}
                      {b.lines.length} items
                      {canSeePrices ? ` • ${b.total.toFixed(2)}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveBill(b)}
                    className="min-h-[44px] w-full rounded-xl border border-zinc-300 px-4 py-2 text-base font-medium text-zinc-700 hover:bg-zinc-100 sm:w-auto"
                  >
                    {t("reopenBillButton")}
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-4 text-xs text-zinc-600">
            <span>
              {t("pageLabel")} {cursorStack.length}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={cursorStack.length <= 1}
                onClick={() => {
                  setLoadingBills(true);
                  setCursorStack((p) => p.slice(0, -1));
                }}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
              >
                {t("previousPageButton")}
              </button>
              <button
                type="button"
                disabled={!hasMore || !lastDoc}
                onClick={() => {
                  if (!lastDoc) return;
                  setLoadingBills(true);
                  setCursorStack((p) => [...p, lastDoc]);
                }}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
              >
                {t("nextPageButton")}
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export default function BillingPage() {
  return (
    <ProtectedLayout>
      <BillingContent />
    </ProtectedLayout>
  );
}

