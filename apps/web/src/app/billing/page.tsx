"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  BILLS_PAGE_SIZE,
  can,
  createBillTransaction,
  fetchBillsPage,
  findProductByBarcode,
  getProductPricing,
  searchProductsByPrefix,
  t,
  type Bill,
  type Product,
} from "@himalaya/shared";
import { AccessDenied } from "@/components/AccessDenied";
import { BillReceiptView } from "@/components/BillReceiptView";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import {
  EmptyState,
  ScrollList,
  Skeleton,
  SkeletonList,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";
import { usePagedList } from "@/lib/usePagedList";

interface CartLine {
  productId: string;
  name: string;
  barcode: string;
  price: number;
  quantity: number;
  availableStock: number;
}

const WebBarcodeScanner = dynamic(
  () => import("@/components/WebBarcodeScanner").then((m) => m.WebBarcodeScanner),
  { ssr: false, loading: () => <Skeleton className="h-24 w-full" /> }
);

function BillingContent() {
  const { user, workspace } = useAuth();

  const [chosenTab, setTab] = useState<"new" | "list">("new");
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
  const canSeePrices = can(user, "view_price");
  const canAccess =
    canSeePrices && can(user, "view_bills");
  const canCreateBill = canSeePrices && can(user, "create_bill");
  const tab = canCreateBill ? chosenTab : "list";

  const list = usePagedList<Bill>(
    workspace && canAccess && tab === "list" ? workspace.id : null,
    async (cursor) => {
      const res = await fetchBillsPage(getWebFirebaseClients(), {
        workspaceId: workspace!.id,
        pageSize: BILLS_PAGE_SIZE,
        cursor,
      });
      return { items: res.bills, hasMore: res.hasMore, lastDoc: res.lastDoc };
    },
    (err) => setFeedback({ type: "err", text: mapAuthError(err) })
  );
  const bills = list.items;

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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-headline">
          {t("billingTitle")}
        </h1>
        <div className="flex gap-2">
          {canCreateBill ? (
            <button
              type="button"
              onClick={() => setTab("new")}
              className={`min-h-12 rounded-xl px-4 py-2 text-base font-medium ${
                tab === "new"
                  ? "bg-accent text-white"
                  : "border border-field bg-surface text-ink"
              }`}
            >
              {t("newBillTab")}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setTab("list");
            }}
            className={`min-h-12 rounded-xl px-4 py-2 text-base font-medium ${
              tab === "list"
                ? "bg-accent text-white"
                : "border border-field bg-surface text-ink"
            }`}
          >
            {t("billsListTab")}
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2 text-sm ${
            feedback.type === "ok"
              ? "border-line bg-accent-soft text-ink"
              : "border-line bg-warn-soft text-warn"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {tab === "new" && canCreateBill ? (
        <div className="space-y-4">
          <WebBarcodeScanner onScan={(code) => void handleBarcodeScan(code)} />

          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2">
            <div className="relative">
              <input
                type="text"
                placeholder={t("billAddProductPlaceholder")}
                value={searchText}
                onChange={(e) => void handleSearchChange(e.target.value)}
                className="min-h-12 w-full rounded-xl border border-field px-4 py-4 text-base focus:border-accent focus:outline-none"
              />
              {matches.length > 0 ? (
                <div className="absolute z-20 mt-2 max-h-56 w-full overflow-auto rounded-xl border border-line bg-surface shadow-lg">
                  {matches.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => void addProductToCart(p)}
                      className="flex min-h-12 w-full items-center justify-between gap-2 px-4 py-2 text-left text-base hover:bg-accent-soft"
                    >
                      <span className="font-medium text-ink">
                        {p.name}
                      </span>
                      <span className="font-mono text-sm text-muted">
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
              className="min-h-12 w-full rounded-xl border border-field px-4 py-4 text-base focus:border-accent focus:outline-none"
            />
          </div>

          <section className="rounded-xl border border-line bg-surface p-6">
            <h2 className="text-heading">
              {t("billLinesTitle")}
            </h2>
            {cart.length === 0 ? (
              <p className="mt-4 text-sm text-muted">{t("billEmptyLines")}</p>
            ) : (
              <div className="mt-4 max-h-[40rem] divide-y divide-line overflow-y-auto">
                {cart.map((line) => (
                  <div
                    key={line.productId}
                    className="flex flex-wrap items-center justify-between gap-4 py-4"
                  >
                    <div>
                      <p className="text-sm font-medium text-ink">
                        {line.name}
                      </p>
                      <p className="text-xs text-muted">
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
                        className="min-h-12 w-20 rounded-xl border border-field px-4 py-2 text-base"
                      />
                      <button
                        type="button"
                        onClick={() => updateQuantity(line.productId, 0)}
                        className="min-h-12 rounded-xl border border-field px-4 py-2 text-base text-ink hover:bg-accent-soft"
                      >
                        {t("removeLineButton")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-4 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              {canSeePrices ? (
                <p className="text-xl font-bold text-ink">
                  {t("billTotalLabel")}: {runningTotal.toFixed(2)}
                </p>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinishBill()}
                className="min-h-12 w-full rounded-xl bg-accent px-6 py-4 text-base font-semibold text-white hover:bg-accent-strong disabled:opacity-50 sm:w-auto"
              >
                {saving ? t("finishingBillButton") : t("finishBillButton")}
              </button>
            </div>
          </section>
        </div>
      ) : (
        <section className="rounded-xl border border-line bg-surface p-6">
          {tab === "list" && list.loading ? (
            <SkeletonList />
          ) : bills.length === 0 ? (
            <EmptyState text={t("noBillsFound")} />
          ) : (
            <ScrollList
              hasMore={list.hasMore}
              loadingMore={list.loadingMore}
              onEndReached={list.loadMore}
            >
            <div className="divide-y divide-line">
              {bills.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {t("billNumberPrefix")}
                      {b.billNumber}
                      {b.customerName ? ` • ${b.customerName}` : ""}
                    </p>
                    <p className="text-xs text-muted">
                      {new Date(b.createdAt).toLocaleString()} •{" "}
                      {b.lines.length} items
                      {canSeePrices ? ` • ${b.total.toFixed(2)}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveBill(b)}
                    className="min-h-12 w-full rounded-xl border border-field px-4 py-2 text-base font-medium text-ink hover:bg-accent-soft sm:w-auto"
                  >
                    {t("reopenBillButton")}
                  </button>
                </div>
              ))}
            </div>
            </ScrollList>
          )}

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

