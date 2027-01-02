"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  can,
  createProduct,
  fetchPricesForProducts,
  setProductArchived,
  subscribeProductsPage,
  t,
  updateProduct,
  type Product,
} from "@himalaya/shared";
import { AccessDenied } from "@/components/AccessDenied";
import { BarcodeSvg } from "@/components/BarcodeSvg";
import type { LabelQueueItem } from "@/components/LabelPrintSheet";
import {
  ProductFormModal,
  type ProductFormValues,
} from "@/components/ProductFormModal";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { useToast } from "@/components/Toast";
import {
  Button,
  EmptyState,
  PageHeader,
  ScrollList,
  Skeleton,
  SkeletonList,
  inputClass,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";

const LabelPrintSheet = dynamic(
  () => import("@/components/LabelPrintSheet").then((m) => m.LabelPrintSheet),
  { ssr: false, loading: () => <Skeleton className="h-24 w-full" /> }
);

const BATCH = 15;

function ProductsContent() {
  const { user, workspace } = useAuth();

  const [searchPrefix, setSearchPrefix] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [limit, setLimit] = useState(BATCH);
  const [result, setResult] = useState<{
    key: string;
    limit: number;
    products: Product[];
    hasMore: boolean;
  }>({ key: "", limit: 0, products: [], hasMore: false });
  const [prices, setPrices] = useState<Record<string, number>>({});
  const toast = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [labelQueue, setLabelQueue] = useState<LabelQueueItem[]>([]);
  const fetchedPriceIdsRef = useRef<Set<string>>(new Set());

  const canViewProducts = can(user, "scan_product");
  const canCreate = can(user, "create_product");
  const canEdit = can(user, "edit_product");
  const canDelete = can(user, "delete_product");
  const canViewPrices = can(user, "view_price");
  const canEditPrices = can(user, "edit_price");
  const canAddStock = can(user, "add_stock");

  const queryKey = `${showArchived}|${searchPrefix}`;
  const loadingList = result.key !== queryKey;
  const products = loadingList ? [] : result.products;
  const workspaceId = workspace?.id;

  useEffect(() => {
    if (!workspaceId || !canViewProducts) return;
    const clients = getWebFirebaseClients();
    let active = true;

    const unsubscribe = subscribeProductsPage(
      clients,
      { workspaceId, archived: showArchived, searchPrefix, pageSize: limit },
      async (res) => {
        if (!active) return;
        setResult({ key: queryKey, limit, products: res.products, hasMore: res.hasMore });
        if (!canViewPrices) return;
        const missing = res.products
          .map((p) => p.id)
          .filter((id) => !fetchedPriceIdsRef.current.has(id));
        if (missing.length === 0) return;
        const priceMap = await fetchPricesForProducts(clients, missing);
        for (const id of missing) fetchedPriceIdsRef.current.add(id);
        if (active) setPrices((prev) => ({ ...prev, ...priceMap }));
      },
      (err) => {
        if (!active) return;
        setResult({ key: queryKey, limit, products: [], hasMore: false });
        toast("err", mapAuthError(err));
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [workspaceId, canViewProducts, canViewPrices, showArchived, searchPrefix, limit, queryKey, toast]);

  if (!user || !workspace) return null;
  if (!canViewProducts) return <AccessDenied />;

  function handleSearchChange(val: string) {
    setSearchPrefix(val);
    setLimit(BATCH);
  }

  function handleToggleArchived(checked: boolean) {
    setShowArchived(checked);
    setLimit(BATCH);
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
    const clients = getWebFirebaseClients();
    try {
      if (editingProduct) {
        await updateProduct(clients, {
          workspaceId: workspace.id,
          productId: editingProduct.id,
          name: values.name,
          price: canEditPrices ? values.price : undefined,
          priceOnly: !canEdit,
          unit: values.unit,
          category: values.category,
          lowStockLevel: values.lowStockLevel,
        });
        const { price } = values;
        if (price !== undefined) {
          setPrices((prev) => ({ ...prev, [editingProduct.id]: price }));
        }
        toast("ok", t("productUpdatedSuccess"));
      } else {
        await createProduct(clients, {
          workspaceId: workspace.id,
          workspacePrefix: workspace.prefix,
          userId: user.id,
          name: values.name,
          price: canEditPrices ? (values.price ?? 0) : undefined,
          unit: values.unit,
          barcode: values.barcode,
          category: values.category,
          lowStockLevel: values.lowStockLevel,
          initialStock: values.initialStock,
          allowNegativeStock: workspace.allowNegativeStock,
        });
        toast("ok", t("productCreatedSuccess"));
      }
      return null;
    } catch (err) {
      return mapAuthError(err);
    }
  }

  async function handleArchiveToggle(product: Product) {
    try {
      const clients = getWebFirebaseClients();
      await setProductArchived(clients, product.id, !product.archived);
      toast(
        "ok",
        product.archived ? t("productUnarchivedSuccess") : t("productArchivedSuccess")
      );
    } catch (err) {
      toast("err", mapAuthError(err));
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
      <div className="print:hidden">
        <PageHeader
          title={t("productsTitle")}
          subtitle={t("productsSubtitle")}
          action={
            canCreate ? (
              <Button onClick={openCreateModal}>+ {t("newProductButton")}</Button>
            ) : null
          }
        />
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <input
          type="search"
          placeholder={t("searchProductsPlaceholder")}
          aria-label={t("searchProductsPlaceholder")}
          value={searchPrefix}
          onChange={(e) => handleSearchChange(e.target.value)}
          className={`${inputClass} sm:max-w-md`}
        />
        <label className="flex min-h-12 cursor-pointer items-center gap-2 text-label">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => handleToggleArchived(e.target.checked)}
            className="h-4 w-4 accent-accent"
          />
          {t("showArchivedLabel")}
        </label>
      </div>

      <section className="rounded-2xl border border-line bg-surface px-4 print:hidden">
        {loadingList ? (
          <SkeletonList />
        ) : products.length === 0 ? (
          <EmptyState text={t("noProductsFound")} />
        ) : (
          <ScrollList
            hasMore={result.hasMore}
            loadingMore={result.limit !== limit}
            onEndReached={() => setLimit(result.limit + BATCH)}
          >
            <ul className="divide-y divide-line">
              {products.map((product) => {
                const low =
                  typeof product.lowStockLevel === "number" &&
                  product.stock <= product.lowStockLevel;
                return (
                  <li key={product.id} className="flex flex-wrap items-center gap-4 py-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-heading">{product.name}</span>
                        {low ? (
                          <span className="rounded-full bg-warn-soft px-2 text-xs font-semibold text-warn">
                            {t("lowStockBadge")}
                          </span>
                        ) : null}
                        {product.category ? (
                          <span className="rounded-full bg-page px-2 text-xs text-muted">
                            {product.category}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-4 text-sm text-muted">
                        <span>
                          {t("stockLabel")}:{" "}
                          <strong className={low ? "text-warn" : "text-ink"}>
                            {product.stock} {product.unit}
                          </strong>
                        </span>
                        {canViewPrices ? (
                          <span>
                            {t("productPriceLabel")}:{" "}
                            <strong className="tabular-nums text-ink">
                              {prices[product.id]?.toFixed(2) ?? "—"}
                            </strong>
                          </span>
                        ) : null}
                        <span className="font-mono">{product.barcode}</span>
                      </div>
                    </div>

                    <div className="hidden shrink-0 lg:block">
                      <BarcodeSvg value={product.barcode} height={32} width={1.2} />
                    </div>

                    <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                      <Button variant="ghost" onClick={() => handleQueueLabel(product)}>
                        {t("addToPrintQueueButton")}
                      </Button>
                      {canEdit || canEditPrices ? (
                        <Button variant="secondary" onClick={() => openEditModal(product)}>
                          {t("editProductButton")}
                        </Button>
                      ) : null}
                      {canDelete ? (
                        <Button variant="danger" onClick={() => void handleArchiveToggle(product)}>
                          {product.archived
                            ? t("unarchiveProductButton")
                            : t("archiveProductButton")}
                        </Button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </ScrollList>
        )}
      </section>

      {labelQueue.length > 0 ? (
        <LabelPrintSheet
          items={labelQueue}
          onChangeCopies={handleChangeLabelCopies}
          onRemoveItem={handleRemoveLabelItem}
          onClear={() => setLabelQueue([])}
        />
      ) : null}

      {modalOpen ? (
        <ProductFormModal
          editingProduct={editingProduct}
          initialPrice={
            editingProduct ? prices[editingProduct.id] : undefined
          }
          canEditOpeningStock={canAddStock}
          canViewPrice={canViewPrices}
          canEditPrice={canEditPrices}
          canEditDetails={editingProduct ? canEdit : canCreate}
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

