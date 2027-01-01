"use client";

import { useState } from "react";
import { t, type Bill, type ReceiptFormat } from "@himalaya/shared";

interface BillReceiptViewProps {
  bill: Bill;
  shopName: string;
  showPrices: boolean;
  onClose: () => void;
}

export function BillReceiptView({
  bill,
  shopName,
  showPrices,
  onClose,
}: BillReceiptViewProps) {
  const [shareHint, setShareHint] = useState<string | null>(null);
  const [paperWidth, setPaperWidth] = useState<ReceiptFormat>("standard");

  async function handleShare() {
    setShareHint(null);
    const linesText = bill.lines
      .map((l) =>
        showPrices
          ? `${l.name} x ${l.quantity} = ${(l.price * l.quantity).toFixed(2)}`
          : `${l.name} x ${l.quantity}`
      )
      .join("\n");
    const summary = [
      shopName,
      `${t("billNumberPrefix")}${bill.billNumber}`,
      new Date(bill.createdAt).toLocaleString(),
      linesText,
      showPrices ? `${t("billTotalLabel")}: ${bill.total.toFixed(2)}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `${shopName} - ${t("billNumberPrefix")}${bill.billNumber}`,
          text: summary,
        });
        return;
      } catch {
        // User cancelled share sheet
        return;
      }
    }
    setShareHint(t("shareNotSupportedHint"));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
        >
          {t("backToBillsButton")}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t("receiptWidthLabel")}
            value={paperWidth}
            onChange={(e) => setPaperWidth(e.target.value as ReceiptFormat)}
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700"
          >
            <option value="standard">{t("receiptStandardLabel")}</option>
            <option value="80mm">{t("receipt80mmLabel")}</option>
            <option value="58mm">{t("receipt58mmLabel")}</option>
          </select>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100"
          >
            {t("shareBillButton")}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
          >
            {t("printPdfButton")}
          </button>
        </div>
      </div>

      {shareHint ? (
        <p className="rounded-lg bg-zinc-100 px-3 py-2 text-xs text-zinc-700 print:hidden">
          {shareHint}
        </p>
      ) : null}

      <div
        className={`mx-auto rounded-xl border border-zinc-200 bg-white p-6 print:border-0 print:p-0 ${
          paperWidth === "58mm"
            ? "max-w-[240px] text-xs"
            : paperWidth === "80mm"
              ? "max-w-[320px] text-xs"
              : "max-w-xl"
        }`}
      >
        <h2 className="text-xl font-bold text-zinc-900">{shopName}</h2>
        <div className="mt-2 space-y-0.5 text-xs text-zinc-600">
          <p>
            <strong>
              {t("billNumberPrefix")}
              {bill.billNumber}
            </strong>
          </p>
          <p>{new Date(bill.createdAt).toLocaleString()}</p>
          {bill.customerName ? <p>{bill.customerName}</p> : null}
        </div>

        <table className="mt-5 w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-zinc-200 text-zinc-600">
              <th className="py-2 text-left font-medium">
                {t("historyColProduct")}
              </th>
              <th className="py-2 text-right font-medium">
                {t("billQtyLabel")}
              </th>
              {showPrices ? (
                <>
                  <th className="py-2 text-right font-medium">
                    {t("productPriceLabel")}
                  </th>
                  <th className="py-2 text-right font-medium">
                    {t("billTotalLabel")}
                  </th>
                </>
              ) : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {bill.lines.map((line) => (
              <tr key={line.productId}>
                <td className="py-2 font-medium text-zinc-900">{line.name}</td>
                <td className="py-2 text-right font-mono">{line.quantity}</td>
                {showPrices ? (
                  <>
                    <td className="py-2 text-right font-mono">
                      {line.price.toFixed(2)}
                    </td>
                    <td className="py-2 text-right font-mono font-semibold">
                      {(line.price * line.quantity).toFixed(2)}
                    </td>
                  </>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>

        {showPrices ? (
          <div className="mt-4 border-t border-zinc-200 pt-3 text-right text-base font-bold text-zinc-900">
            {t("billTotalLabel")}: {bill.total.toFixed(2)}
          </div>
        ) : null}
      </div>
    </div>
  );
}

