"use client";

import { useEffect, useState } from "react";
import {
  can,
  changeStock,
  createProduct,
  getProductPricing,
  subscribeProductByBarcode,
  t,
  type Product,
} from "@himalaya/shared";
import { AccessDenied } from "@/components/AccessDenied";
import {
  ProductFormModal,
  type ProductFormValues,
} from "@/components/ProductFormModal";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { WebBarcodeScanner } from "@/components/WebBarcodeScanner";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";

function ScanContent() {
  const { user, workspace } = useAuth();

  const [manualCode, setManualCode] = useState("");
  const [activeBarcode, setActiveBarcode] = useState<string | null>(null);
  const [product, setProduct] = useState<Product | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [loadingProduct, setLoadingProduct] = useState(false);

  const [amountText, setAmountText] = useState("1");
  const [noteText, setNoteText] = useState("");
  const [updatingStock, setUpdatingStock] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const canScan = can(user, "scan_product");
  const canSeePrice = can(user, "view_price");
  const canAdd = can(user, "add_stock");
  const canRemove = can(user, "remove_stock");
  const canCreate = can(user, "edit_product");

  useEffect(() => {
    if (!workspace || !canScan || !activeBarcode) return;
    const clients = getWebFirebaseClients();
    let active = true;
    let lastPricedId: string | null = null;

    const unsubscribe = subscribeProductByBarcode(
      clients,
      workspace.id,
      activeBarcode,
      async ({ product: found }) => {
        if (!active) return;
        setProduct(found);
        setLoadingProduct(false);

        if (found && canSeePrice && lastPricedId !== found.id) {
          lastPricedId = found.id;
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
        setFeedback({ type: "err", text: mapAuthError(err) });
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [workspace, canScan, activeBarcode, canSeePrice]);

  if (!user || !workspace) return null;
  if (!canScan) return <AccessDenied />;

  function triggerLookup(rawCode: string) {
    const clean = rawCode.trim();
    if (!clean) return;
    setFeedback(null);
    setLoadingProduct(true);
    setActiveBarcode(clean);
    setManualCode(clean);
  }

  async function handleStockChange(type: "add" | "remove") {
    if (!product || !workspace || !user) return;
    setFeedback(null);
    const amount = Number(amountText);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
      setFeedback({ type: "err", text: t("errorInvalidStockAmount") });
      return;
    }

    setUpdatingStock(true);
    try {
      const clients = getWebFirebaseClients();
      await changeStock(clients, {
        workspaceId: workspace.id,
        product,
        userId: user.id,
        type,
        amount,
        allowNegativeStock: workspace.allowNegativeStock,
        note: noteText,
      });
      setNoteText("");
      setFeedback({
        type: "ok",
        text: `${
          type === "add" ? t("stockAddedSuccess") : t("stockRemovedSuccess")
        }: ${amount} ${product.unit}`,
      });
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    } finally {
      setUpdatingStock(false);
    }
  }

  async function handleQuickCreate(
    values: ProductFormValues
  ): Promise<string | null> {
    if (!workspace || !user || !activeBarcode) return t("errorGenericAuth");
    try {
      const clients = getWebFirebaseClients();
      await createProduct(clients, {
        workspaceId: workspace.id,
        workspacePrefix: workspace.prefix,
        userId: user.id,
        name: values.name,
        price: values.price,
        unit: values.unit,
        barcode: activeBarcode,
        category: values.category,
        lowStockLevel: values.lowStockLevel,
        initialStock: values.initialStock,
        allowNegativeStock: workspace.allowNegativeStock,
      });
      setFeedback({ type: "ok", text: t("productCreatedSuccess") });
      return null;
    } catch (err) {
      return mapAuthError(err);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-11rem)] flex-col justify-between gap-4">
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">{t("navScan")}</h1>

        <WebBarcodeScanner onScan={triggerLookup} />

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            placeholder={t("scanCodeInputPlaceholder")}
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            className="min-h-[48px] flex-1 rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base focus:border-zinc-900 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => triggerLookup(manualCode)}
            className="min-h-[48px] rounded-xl bg-zinc-900 px-5 py-3 text-base font-semibold text-white hover:bg-zinc-700"
          >
            {t("lookupBarcodeButton")}
          </button>
        </div>

        {feedback ? (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-base ${
              feedback.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {feedback.text}
          </div>
        ) : null}
      </div>

      {loadingProduct ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 text-base text-zinc-500">
          {t("loadingText")}
        </div>
      ) : activeBarcode && !product ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4">
          <h2 className="text-lg font-semibold text-zinc-900">
            {t("productNotFoundTitle")}
          </h2>
          <p className="text-base text-zinc-600 break-all">
            {t("productNotFoundBody")}:{" "}
            <code className="font-mono">{activeBarcode}</code>
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            {canCreate ? (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="min-h-[48px] flex-1 rounded-xl bg-zinc-900 px-4 py-3 text-base font-semibold text-white hover:bg-zinc-700"
              >
                {t("createProductForBarcodeButton")}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setActiveBarcode(null);
                setProduct(null);
                setManualCode("");
              }}
              className="min-h-[48px] rounded-xl border border-zinc-300 px-4 py-3 text-base font-medium text-zinc-700 hover:bg-zinc-100"
            >
              {t("clearScanButton")}
            </button>
          </div>
        </div>
      ) : product ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-zinc-900">
                {product.name}
              </h2>
              <p className="font-mono text-sm text-zinc-500 break-all">
                {product.barcode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveBarcode(null);
                setProduct(null);
                setManualCode("");
                setFeedback(null);
              }}
              className="min-h-[44px] shrink-0 rounded-xl px-3 text-base font-medium text-zinc-600 underline"
            >
              {t("clearScanButton")}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-zinc-100 p-4">
              <p className="text-sm text-zinc-500">{t("stockLabel")}</p>
              <p className="mt-1 text-xl font-bold text-zinc-900">
                {product.stock} {product.unit}
              </p>
            </div>
            {canSeePrice ? (
              <div className="rounded-xl bg-zinc-100 p-4">
                <p className="text-sm text-zinc-500">
                  {t("productPriceLabel")}
                </p>
                <p className="mt-1 text-xl font-bold text-zinc-900">
                  {price !== null ? price.toFixed(2) : "—"}
                </p>
              </div>
            ) : null}
          </div>

          {typeof product.lowStockLevel === "number" &&
          product.stock <= product.lowStockLevel ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-base font-medium text-amber-900">
              {t("lowStockWarningBanner")} ({product.lowStockLevel}{" "}
              {product.unit})
            </div>
          ) : null}

          {canAdd || canRemove ? (
            <div className="space-y-4 border-t border-zinc-100 pt-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="scanQty"
                    className="block text-base font-medium text-zinc-700"
                  >
                    {t("stockAmountLabel")}
                  </label>
                  <input
                    id="scanQty"
                    type="number"
                    min="1"
                    value={amountText}
                    onChange={(e) => setAmountText(e.target.value)}
                    className="mt-1 min-h-[48px] w-full rounded-xl border border-zinc-300 px-4 py-3 text-base"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="scanNote"
                    className="block text-base font-medium text-zinc-700"
                  >
                    {t("stockNoteLabel")}
                  </label>
                  <input
                    id="scanNote"
                    type="text"
                    placeholder={t("stockNotePlaceholder")}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    className="mt-1 min-h-[48px] w-full rounded-xl border border-zinc-300 px-4 py-3 text-base"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {canAdd ? (
                  <button
                    type="button"
                    disabled={updatingStock}
                    onClick={() => void handleStockChange("add")}
                    className="min-h-[52px] rounded-xl bg-emerald-800 px-4 py-3 text-base font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {updatingStock
                      ? t("updatingStockButton")
                      : t("addStockButton")}
                  </button>
                ) : null}
                {canRemove ? (
                  <button
                    type="button"
                    disabled={updatingStock}
                    onClick={() => void handleStockChange("remove")}
                    className="min-h-[52px] rounded-xl bg-red-700 px-4 py-3 text-base font-semibold text-white hover:bg-red-600 disabled:opacity-50"
                  >
                    {updatingStock
                      ? t("updatingStockButton")
                      : t("removeStockButton")}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {createOpen && activeBarcode ? (
        <ProductFormModal
          editingProduct={{
            id: "",
            workspaceId: workspace.id,
            name: "",
            stock: 0,
            unit: "pcs",
            barcode: activeBarcode,
            archived: false,
            createdAt: "",
            updatedAt: "",
          }}
          initialPrice={0}
          canEditOpeningStock={canAdd}
          onClose={() => setCreateOpen(false)}
          onSubmit={handleQuickCreate}
        />
      ) : null}
    </div>
  );
}

export default function ScanPage() {
  return (
    <ProtectedLayout>
      <ScanContent />
    </ProtectedLayout>
  );
}

