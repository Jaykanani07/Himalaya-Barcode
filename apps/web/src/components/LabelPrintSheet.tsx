"use client";

import { t, type Product } from "@himalaya/shared";
import { BarcodeSvg } from "@/components/BarcodeSvg";

export interface LabelQueueItem {
  product: Product;
  copies: number;
}

interface LabelPrintSheetProps {
  items: LabelQueueItem[];
  onChangeCopies: (productId: string, copies: number) => void;
  onRemoveItem: (productId: string) => void;
  onClear: () => void;
}

export function LabelPrintSheet({
  items,
  onChangeCopies,
  onRemoveItem,
  onClear,
}: LabelPrintSheetProps) {
  if (items.length === 0) return null;

  const expandedLabels: Array<{ key: string; product: Product }> = [];
  for (const item of items) {
    const count = Math.max(1, Math.min(100, item.copies));
    for (let i = 0; i < count; i++) {
      expandedLabels.push({
        key: `${item.product.id}-${i}`,
        product: item.product,
      });
    }
  }

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 print:border-0 print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">
            {t("printSheetTitle")}
          </h2>
          <p className="text-xs text-zinc-500">
            {t("selectedLabelsCount")}: {expandedLabels.length}
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClear}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
          >
            {t("clearLabelsButton")}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-zinc-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
          >
            {t("printNowButton")}
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 print:hidden">
        {items.map((item) => (
          <div
            key={item.product.id}
            className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs"
          >
            <span className="font-medium text-zinc-800">
              {item.product.name}
            </span>
            <label className="flex items-center gap-1 text-zinc-500">
              {t("labelCopiesLabel")}:
              <input
                type="number"
                min="1"
                max="100"
                value={item.copies}
                onChange={(e) =>
                  onChangeCopies(
                    item.product.id,
                    Math.max(1, Number(e.target.value) || 1)
                  )
                }
                className="w-14 rounded border border-zinc-300 bg-white px-1.5 py-0.5 text-xs text-zinc-900"
              />
            </label>
            <button
              type="button"
              onClick={() => onRemoveItem(item.product.id)}
              className="text-zinc-500 hover:text-red-600"
              aria-label={t("cancelButton")}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 print:mt-0 print:grid-cols-3 print:gap-2">
        {expandedLabels.map(({ key, product }) => (
          <div
            key={key}
            className="flex flex-col items-center justify-center rounded border border-dashed border-zinc-300 bg-white p-2 text-center break-inside-avoid print:border-zinc-400"
          >
            <BarcodeSvg
              value={product.barcode}
              height={42}
              width={1.5}
              className="max-w-full"
            />
            <p className="mt-1 line-clamp-2 text-xs font-semibold text-zinc-900">
              {product.name}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

