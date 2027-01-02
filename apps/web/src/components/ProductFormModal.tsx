"use client";

import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { t, type Product } from "@himalaya/shared";
import { Field, Modal, ModalActions, inputClass } from "@/components/ui";

export interface ProductFormValues {
  name: string;
  /** Undefined: leave the saved price unchanged. */
  price?: number;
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
  canViewPrice: boolean;
  canEditPrice: boolean;
  /** False when only the price may be changed. */
  canEditDetails: boolean;
  onClose: () => void;
  onSubmit: (values: ProductFormValues) => Promise<string | null>;
}

export function ProductFormModal({
  editingProduct,
  initialPrice,
  canEditOpeningStock,
  canViewPrice,
  canEditPrice,
  canEditDetails,
  onClose,
  onSubmit,
}: ProductFormModalProps) {
  const [name, setName] = useState(editingProduct?.name ?? "");
  const [price, setPrice] = useState(
    initialPrice !== undefined
      ? String(initialPrice)
      : editingProduct?.id
        ? ""
        : "0"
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

    const keepPrice = Boolean(editingProduct?.id) && price.trim() === "";
    const parsedPrice = keepPrice ? undefined : Number(price);
    if (
      parsedPrice !== undefined &&
      (!Number.isFinite(parsedPrice) || parsedPrice < 0)
    ) {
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

  const field = (
    label: string,
    value: string,
    set: (next: string) => void,
    props: InputHTMLAttributes<HTMLInputElement> = {}
  ) => (
    <Field label={label}>
      <input
        value={value}
        onChange={(e) => set(e.target.value)}
        className={inputClass}
        disabled={!canEditDetails}
        {...props}
      />
    </Field>
  );

  return (
    <Modal
      wide
      title={editingProduct?.id ? editingProduct.name : t("newProductButton")}
      onClose={onClose}
    >
      {localError ? (
        <p role="alert" className="mb-4 rounded-xl bg-warn-soft p-4 text-sm text-warn">
          {localError}
        </p>
      ) : null}
      <form onSubmit={handleSubmit} className="space-y-4">
        {field(t("productNameLabel"), name, setName, {
          placeholder: t("productNamePlaceholder"),
        })}
        <div className="grid gap-4 sm:grid-cols-2">
          {canViewPrice
            ? field(t("productPriceLabel"), price, setPrice, {
                type: "number",
                min: 0,
                step: "0.01",
                placeholder: t("productPricePlaceholder"),
                disabled: !canEditPrice,
              })
            : null}
          {field(t("productUnitLabel"), unit, setUnit, {
            placeholder: t("productUnitPlaceholder"),
          })}
          {field(t("productCategoryLabel"), category, setCategory, {
            placeholder: t("productCategoryPlaceholder"),
          })}
          {field(t("productLowStockLabel"), lowStockLevel, setLowStockLevel, {
            type: "number",
            min: 0,
          })}
          {editingProduct
            ? null
            : field(t("productBarcodeLabel"), barcode, setBarcode, {
                placeholder: t("productBarcodePlaceholder"),
              })}
          {!editingProduct && canEditOpeningStock
            ? field(t("productInitialStockLabel"), initialStock, setInitialStock, {
                type: "number",
                min: 0,
              })
            : null}
        </div>
        <ModalActions onCancel={onClose} busy={saving} submitLabel={t("saveProductButton")} />
      </form>
    </Modal>
  );
}

