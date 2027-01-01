"use client";

import { useState, type FormEvent } from "react";
import { t, type Product } from "@himalaya/shared";

export interface ProductFormValues {
  name: string;
  price: number;
  unit: string;
  barcode?: string;
  category?: string;
  lowStockLevel?: number;
  initialStock?: number;
}

interface ProductFormModalProps {
  editingProduct: Product | null;
  initialPrice: number | undefined;
  canEditOpeningStock: boolean;
  onClose: () => void;
  onSubmit: (values: ProductFormValues) => Promise<string | null>;
}

export function ProductFormModal({
  editingProduct,
  initialPrice,
  canEditOpeningStock,
  onClose,
  onSubmit,
}: ProductFormModalProps) {
  const [name, setName] = useState(editingProduct?.name ?? "");
  const [price, setPrice] = useState(
    initialPrice !== undefined ? String(initialPrice) : "0"
  );
  const [unit, setUnit] = useState(editingProduct?.unit ?? "pcs");
  const [barcode, setBarcode] = useState(editingProduct?.barcode ?? "");
  const [category, setCategory] = useState(editingProduct?.category ?? "");
  const [lowStockLevel, setLowStockLevel] = useState(
    editingProduct?.lowStockLevel !== undefined
      ? String(editingProduct.lowStockLevel)
      : ""
  );
  const [initialStock, setInitialStock] = useState("0");
  const [localError, setLocalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (!name.trim()) {
      setLocalError(t("errorMissingFields"));
      return;
    }

    const parsedPrice = Number(price);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setLocalError(t("errorInvalidProductPrice"));
      return;
    }

    const parsedLowStock =
      lowStockLevel.trim() === "" ? undefined : Number(lowStockLevel);
    const parsedInitialStock =
      !editingProduct && canEditOpeningStock ? Number(initialStock || "0") : 0;

    setSaving(true);
    const err = await onSubmit({
      name,
      price: parsedPrice,
      unit,
      barcode: editingProduct ? undefined : barcode.trim() || undefined,
      category: category.trim() || undefined,
      lowStockLevel: parsedLowStock,
      initialStock: parsedInitialStock,
    });
    setSaving(false);

    if (err) {
      setLocalError(err);
    } else {
      onClose();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 print:hidden">
      <div className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-6 shadow-lg">
        <h2 className="text-lg font-semibold text-zinc-900">
          {editingProduct ? editingProduct.name : t("newProductButton")}
        </h2>

        {localError ? (
          <p className="mt-3 rounded bg-red-50 px-3 py-2 text-xs text-red-700">
            {localError}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="prodName"
              className="block text-xs font-medium text-zinc-700"
            >
              {t("productNameLabel")}
            </label>
            <input
              id="prodName"
              type="text"
              placeholder={t("productNamePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="prodPrice"
                className="block text-xs font-medium text-zinc-700"
              >
                {t("productPriceLabel")}
              </label>
              <input
                id="prodPrice"
                type="number"
                min="0"
                step="0.01"
                placeholder={t("productPricePlaceholder")}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="prodUnit"
                className="block text-xs font-medium text-zinc-700"
              >
                {t("productUnitLabel")}
              </label>
              <input
                id="prodUnit"
                type="text"
                placeholder={t("productUnitPlaceholder")}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="prodCategory"
                className="block text-xs font-medium text-zinc-700"
              >
                {t("productCategoryLabel")}
              </label>
              <input
                id="prodCategory"
                type="text"
                placeholder={t("productCategoryPlaceholder")}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="prodLowStock"
                className="block text-xs font-medium text-zinc-700"
              >
                {t("productLowStockLabel")}
              </label>
              <input
                id="prodLowStock"
                type="number"
                min="0"
                value={lowStockLevel}
                onChange={(e) => setLowStockLevel(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="prodBarcode"
              className="block text-xs font-medium text-zinc-700"
            >
              {t("productBarcodeLabel")}
            </label>
            <input
              id="prodBarcode"
              type="text"
              disabled={Boolean(editingProduct)}
              placeholder={t("productBarcodePlaceholder")}
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm disabled:bg-zinc-100 disabled:text-zinc-500"
            />
            {editingProduct ? (
              <p className="mt-1 text-xs text-zinc-500">
                {t("productBarcodeReadOnlyHint")}
              </p>
            ) : null}
          </div>

          {!editingProduct && canEditOpeningStock ? (
            <div>
              <label
                htmlFor="prodInitialStock"
                className="block text-xs font-medium text-zinc-700"
              >
                {t("productInitialStockLabel")}
              </label>
              <input
                id="prodInitialStock"
                type="number"
                min="0"
                value={initialStock}
                onChange={(e) => setInitialStock(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
              />
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
            >
              {t("cancelButton")}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-zinc-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {saving
                ? t("savingProductButton")
                : editingProduct
                  ? t("saveProductButton")
                  : t("createProductButton")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

