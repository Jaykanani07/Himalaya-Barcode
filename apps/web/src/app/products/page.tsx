"use client";

import { useEffect, useRef, useState } from "react";
import {
  PRODUCTS_PAGE_SIZE,
  can,
  canAny,
  createProduct,
  fetchPricesForProducts,
  setProductArchived,
  subscribeProductsPage,
  t,
  updateProduct,
  type Product,
} from "@himalaya/shared";
import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";
import { AccessDenied } from "@/components/AccessDenied";
import { BarcodeSvg } from "@/components/BarcodeSvg";
import {
  LabelPrintSheet,
  type LabelQueueItem,
} from "@/components/LabelPrintSheet";
import {
  ProductFormModal,
  type ProductFormValues,
} from "@/components/ProductFormModal";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";

function ProductsContent() {
  const { user, workspace } = useAuth();

  const [searchPrefix, setSearchPrefix] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [cursorStack, setCursorStack] = useState<
    Array<QueryDocumentSnapshot<DocumentData> | null>
  >([null]);

  const [products, setProducts] = useState<Product[]>([]);
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [hasMore, setHasMore] = useState(false);
  const [lastDoc, setLastDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [labelQueue, setLabelQueue] = useState<LabelQueueItem[]>([]);
  const fetchedPriceIdsRef = useRef<Set<string>>(new Set());

  const canViewProducts = canAny(user, ["edit_product", "scan_product"]);
  const canEditProducts = can(user, "edit_product");
  const canViewPrices = can(user, "view_price");
  const canAddStock = can(user, "add_stock");

  const currentCursor = cursorStack[cursorStack.length - 1] ?? null;

  useEffect(() => {
    if (!workspace || !canViewProducts) return;
    const clients = getWebFirebaseClients();
    let active = true;

    const unsubscribe = subscribeProductsPage(
      clients,
      {
        workspaceId: workspace.id,
        archived: showArchived,
        searchPrefix,
        pageSize: PRODUCTS_PAGE_SIZE,
        cursor: currentCursor,
      },
      async (res) => {
        if (!active) return;
        setProducts(res.products);
        setHasMore(res.hasMore);
        setLastDoc(res.lastDoc);
        setLoadingList(false);

        if (canViewPrices && res.products.length > 0) {
          const missingIds = res.products
            .map((p) => p.id)
            .filter((id) => !fetchedPriceIdsRef.current.has(id));
          if (missingIds.length > 0) {
            const priceMap = await fetchPricesForProducts(clients, missingIds);
            for (const id of missingIds) {
              fetchedPriceIdsRef.current.add(id);
            }
            if (active) {
              setPrices((prev) => ({ ...prev, ...priceMap }));
            }
          }
        } else if (!canViewPrices) {
          setPrices({});
        }
      },
      (err) => {
        if (!active) return;
        setFeedback({ type: "err", text: mapAuthError(err) });
        setLoadingList(false);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [
    workspace,
    canViewProducts,
    canViewPrices,
    showArchived,
    searchPrefix,
    currentCursor,
  ]);

  if (!user || !workspace) return null;
  if (!canViewProducts) return <AccessDenied />;

  function handleSearchChange(val: string) {
    setLoadingList(true);
    setSearchPrefix(val);
    setCursorStack([null]);
  }

  function handleToggleArchived(checked: boolean) {
    setLoadingList(true);
    setShowArchived(checked);
    setCursorStack([null]);
  }

  function handleNextPage() {
    if (!hasMore || !lastDoc) return;
    setLoadingList(true);
    setCursorStack((prev) => [...prev, lastDoc]);
  }

  function handlePrevPage() {
    if (cursorStack.length <= 1) return;
    setLoadingList(true);
    setCursorStack((prev) => prev.slice(0, -1));
  }

  function openCreateModal() {
    setEditingProduct(null);
    setModalOpen(true);
  }

  function openEditModal(product: Product) {
    setEditingProduct(product);
    setModalOpen(true);
  }

  async function handleSaveProduct(
    values: ProductFormValues
  ): Promise<string | null> {
    if (!workspace || !user) return t("errorGenericAuth");
    setFeedback(null);
    const clients = getWebFirebaseClients();
    try {
      if (editingProduct) {
        await updateProduct(clients, {
          workspaceId: workspace.id,
          productId: editingProduct.id,
          name: values.name,
          price: values.price,
          unit: values.unit,
          category: values.category,
          lowStockLevel: values.lowStockLevel,
        });
        setPrices((prev) => ({ ...prev, [editingProduct.id]: values.price }));
        setFeedback({ type: "ok", text: t("productUpdatedSuccess") });
      } else {
        await createProduct(clients, {
          workspaceId: workspace.id,
          workspacePrefix: workspace.prefix,
          userId: user.id,
          name: values.name,
          price: values.price,
          unit: values.unit,
          barcode: values.barcode,
          category: values.category,
          lowStockLevel: values.lowStockLevel,
          initialStock: values.initialStock,
          allowNegativeStock: workspace.allowNegativeStock,
        });
        setFeedback({ type: "ok", text: t("productCreatedSuccess") });
      }
      return null;
    } catch (err) {
      return mapAuthError(err);
    }
  }

  async function handleArchiveToggle(product: Product) {
    setFeedback(null);
    try {
      const clients = getWebFirebaseClients();
      await setProductArchived(clients, product.id, !product.archived);
      setFeedback({
        type: "ok",
        text: product.archived
          ? t("productUnarchivedSuccess")
          : t("productArchivedSuccess"),
      });
    } catch (err) {
      setFeedback({ type: "err", text: mapAuthError(err) });
    }
  }

  function handleQueueLabel(product: Product) {
    setLabelQueue((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, copies: i.copies + 1 } : i
        );
      }
      return [...prev, { product, copies: 1 }];
    });
  }

  function handleChangeLabelCopies(productId: string, copies: number) {
    setLabelQueue((prev) =>
      prev.map((i) => (i.product.id === productId ? { ...i, copies } : i))
    );
  }

  function handleRemoveLabelItem(productId: string) {
    setLabelQueue((prev) => prev.filter((i) => i.product.id !== productId));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("productsTitle")}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">{t("productsSubtitle")}</p>
        </div>

        {canEditProducts ? (
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[48px] w-full rounded-xl bg-zinc-900 px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-zinc-700 sm:w-auto"
          >
            {t("newProductButton")}
          </button>
        ) : null}
      </div>

      {feedback ? (
        <div
          role="status"
          className={`rounded-lg border px-4 py-2.5 text-sm print:hidden ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <input
          type="search"
          placeholder={t("searchProductsPlaceholder")}
          value={searchPrefix}
          onChange={(e) => handleSearchChange(e.target.value)}
          className="min-h-[48px] w-full rounded-xl border border-zinc-300 px-4 py-3 text-base focus:border-zinc-900 focus:outline-none sm:max-w-sm"
        />

        <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-base font-medium text-zinc-700">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => handleToggleArchived(e.target.checked)}
            className="h-5 w-5 rounded border-zinc-300"
          />
          {t("showArchivedLabel")}
        </label>
      </div>

      <section className="rounded-xl border border-zinc-200 bg-white p-5 print:hidden">
        {loadingList ? (
          <p className="text-sm text-zinc-500">{t("loadingText")}</p>
        ) : products.length === 0 ? (
          <p className="text-sm text-zinc-500">{t("noProductsFound")}</p>
        ) : (
          <div className="divide-y divide-zinc-100">
            {products.map((product) => (
              <div
                key={product.id}
                className="flex flex-wrap items-center justify-between gap-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-zinc-900">
                      {product.name}
                    </span>
                    {typeof product.lowStockLevel === "number" &&
                    product.stock <= product.lowStockLevel ? (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                        {t("lowStockBadge")}
                      </span>
                    ) : null}
                    {product.category ? (
                      <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600">
                        {product.category}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-4 text-xs text-zinc-600">
                    <span>
                      {t("stockLabel")}:{" "}
                      <strong className="text-zinc-900">
                        {product.stock} {product.unit}
                      </strong>
                    </span>
                    <span>
                      {t("productPriceLabel")}:{" "}
                      <strong className="text-zinc-900">
                        {canViewPrices
                          ? (prices[product.id] ?? 0).toFixed(2)
                          : t("priceHiddenLabel")}
                      </strong>
                    </span>
                    <span className="font-mono">
                      {t("barcodeLabel")}: {product.barcode}
                    </span>
                  </div>
                </div>

                <div className="shrink-0">
                  <BarcodeSvg value={product.barcode} height={32} width={1.2} />
                </div>

                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleQueueLabel(product)}
                    className="min-h-[44px] rounded-xl border border-zinc-300 px-4 py-2 text-base font-medium text-zinc-700 hover:bg-zinc-100"
                  >
                    {t("addToPrintQueueButton")}
                  </button>
                  {canEditProducts ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(product)}
                        className="min-h-[44px] rounded-xl border border-zinc-300 px-4 py-2 text-base font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        {t("editProductButton")}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleArchiveToggle(product)}
                        className="min-h-[44px] rounded-xl border border-zinc-300 px-4 py-2 text-base font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        {product.archived
                          ? t("unarchiveProductButton")
                          : t("archiveProductButton")}
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-4 text-base text-zinc-600">
          <span>
            {t("pageLabel")} {cursorStack.length}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={cursorStack.length <= 1}
              onClick={handlePrevPage}
              className="min-h-[44px] rounded-xl border border-zinc-300 px-4 py-2 text-base font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
            >
              {t("previousPageButton")}
            </button>
            <button
              type="button"
              disabled={!hasMore}
              onClick={handleNextPage}
              className="min-h-[44px] rounded-xl border border-zinc-300 px-4 py-2 text-base font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
            >
              {t("nextPageButton")}
            </button>
          </div>
        </div>
      </section>

      <LabelPrintSheet
        items={labelQueue}
        onChangeCopies={handleChangeLabelCopies}
        onRemoveItem={handleRemoveLabelItem}
        onClear={() => setLabelQueue([])}
      />

      {modalOpen ? (
        <ProductFormModal
          editingProduct={editingProduct}
          initialPrice={
            editingProduct ? prices[editingProduct.id] : undefined
          }
          canEditOpeningStock={canAddStock}
          onClose={() => setModalOpen(false)}
          onSubmit={handleSaveProduct}
        />
      ) : null}
    </div>
  );
}

export default function ProductsPage() {
  return (
    <ProtectedLayout>
      <ProductsContent />
    </ProtectedLayout>
  );
}

