import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  startAfter,
  where,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import type { FirebaseClients } from "./firebase";
import { can } from "./permissions";
import type {
  Bill,
  BillLine,
  Product,
  ProductPricing,
  StockHistory,
  User,
  Workspace,
  WorkspaceCounter,
} from "./types";

export const BILLS_PAGE_SIZE = 25;
const MAX_BILL_ATTEMPTS = 4;

export interface CreateBillLineInput {
  productId: string;
  name: string;
  barcode?: string;
  price: number;
  quantity: number;
}

export interface CreateBillParams {
  workspace: Pick<Workspace, "id" | "allowNegativeStock">;
  user: Pick<User, "id" | "permissions" | "active">;
  customerName?: string;
  lines: CreateBillLineInput[];
}

export interface BillsPageResult {
  bills: Bill[];
  hasMore: boolean;
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
}

function mergeBillLines(
  lines: readonly CreateBillLineInput[]
): CreateBillLineInput[] {
  const byProduct = new Map<string, CreateBillLineInput>();
  for (const line of lines) {
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
      throw new Error("INVALID_BILL_QUANTITY");
    }
    const existing = byProduct.get(line.productId);
    if (existing) {
      existing.quantity += line.quantity;
    } else {
      byProduct.set(line.productId, { ...line });
    }
  }
  return Array.from(byProduct.values());
}

/**
 * Saves a bill, decrements every line's stock, writes matching stockHistory entries,
 * and increments counters/{workspaceId}.nextBillNumber in one atomic Firestore transaction.
 * If any line lacks stock, nothing is saved.
 */
export async function createBillTransaction(
  clients: FirebaseClients,
  params: CreateBillParams
): Promise<Bill> {
  const mergedLines = mergeBillLines(params.lines);
  if (mergedLines.length === 0) {
    throw new Error("EMPTY_BILL_LINES");
  }

  // A bill records prices, so its maker must be allowed to see them.
  if (!can(params.user, "view_price")) {
    throw new Error("BILL_NEEDS_PRICE_PERMISSION");
  }

  // Another till taking the same bill number or stock makes the rules reject this
  // write as permission-denied, which Firestore does not retry by itself.
  for (let attempt = 1; ; attempt++) {
    try {
      return await saveBill(clients, params, mergedLines);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code !== "permission-denied" || attempt >= MAX_BILL_ATTEMPTS) throw err;
      await new Promise((resolve) =>
        setTimeout(resolve, 200 * attempt + Math.random() * 300)
      );
    }
  }
}

async function saveBill(
  clients: FirebaseClients,
  params: CreateBillParams,
  mergedLines: CreateBillLineInput[]
): Promise<Bill> {
  const now = new Date().toISOString();
  const billRef = doc(collection(clients.db, "bills"));
  const counterRef = doc(clients.db, "counters", params.workspace.id);

  return runTransaction(clients.db, async (tx) => {
    const counterSnap = await tx.get(counterRef);
    if (!counterSnap.exists()) {
      throw new Error("COUNTER_NOT_FOUND");
    }

    const productDocs = await Promise.all(
      mergedLines.map((line) =>
        tx.get(doc(clients.db, "products", line.productId))
      )
    );

    const pricingDocs = await Promise.all(
      mergedLines.map((line) =>
        tx.get(
          doc(clients.db, "products", line.productId, "private", "pricing")
        )
      )
    );

    const resolvedLines: BillLine[] = [];
    const productUpdates: Array<{
      productRef: ReturnType<typeof doc>;
      historyRef: ReturnType<typeof doc>;
      nextStock: number;
      historyEntry: StockHistory;
    }> = [];

    for (let i = 0; i < mergedLines.length; i++) {
      const line = mergedLines[i];
      const prodSnap = productDocs[i];
      if (!prodSnap.exists()) {
        throw new Error(`PRODUCT_NOT_FOUND:${line.name}`);
      }
      const product = prodSnap.data() as Product;
      if (product.workspaceId !== params.workspace.id) {
        throw new Error("WORKSPACE_MISMATCH");
      }

      const nextStock = product.stock - line.quantity;
      if (!params.workspace.allowNegativeStock && nextStock < 0) {
        throw new Error(`INSUFFICIENT_STOCK:${product.name}`);
      }

      const pSnap = pricingDocs[i];
      const unitPrice = pSnap.exists()
        ? (pSnap.data() as ProductPricing).price
        : line.price;

      resolvedLines.push({
        productId: product.id,
        name: product.name,
        ...(product.barcode ? { barcode: product.barcode } : {}),
        price: unitPrice,
        quantity: line.quantity,
      });

      // firestore.rules expects this exact id for a bill line.
      const historyRef = doc(
        clients.db,
        "stockHistory",
        `${billRef.id}_${product.id}`
      );
      productUpdates.push({
        productRef: doc(clients.db, "products", product.id),
        historyRef,
        nextStock,
        historyEntry: {
          id: historyRef.id,
          workspaceId: params.workspace.id,
          productId: product.id,
          productName: product.name,
          userId: params.user.id,
          type: "bill",
          amount: line.quantity,
          stockBefore: product.stock,
          stockAfter: nextStock,
          billId: billRef.id,
          createdAt: now,
        },
      });
    }

    const counter = counterSnap.data() as WorkspaceCounter;
    const billNumber = counter.nextBillNumber;
    const tax = 0;
    const total = resolvedLines.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    const customerName = params.customerName?.trim();
    const bill: Bill = {
      id: billRef.id,
      workspaceId: params.workspace.id,
      billNumber,
      createdBy: params.user.id,
      createdAt: now,
      customerName: customerName || null,
      lines: resolvedLines,
      quantities: Object.fromEntries(
        resolvedLines.map((item) => [item.productId, item.quantity])
      ),
      tax,
      total,
    };

    for (const item of productUpdates) {
      tx.update(item.productRef, {
        stock: item.nextStock,
        lastHistoryId: item.historyRef.id,
        lastBillId: billRef.id,
        updatedAt: now,
      });
      tx.set(item.historyRef, item.historyEntry);
    }

    tx.set(billRef, bill);
    tx.update(counterRef, {
      nextBillNumber: billNumber + 1,
    });

    return bill;
  });
}

export async function fetchBillsPage(
  clients: FirebaseClients,
  options: {
    workspaceId: string;
    pageSize?: number;
    cursor?: QueryDocumentSnapshot<DocumentData> | null;
  }
): Promise<BillsPageResult> {
  const pageSize = options.pageSize ?? BILLS_PAGE_SIZE;
  const constraints: QueryConstraint[] = [
    where("workspaceId", "==", options.workspaceId),
    orderBy("createdAt", "desc"),
  ];
  if (options.cursor) {
    constraints.push(startAfter(options.cursor));
  }
  constraints.push(limit(pageSize + 1));

  const q = query(collection(clients.db, "bills"), ...constraints);
  const snap = await getDocs(q);
  const hasMore = snap.docs.length > pageSize;
  const visibleDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;

  return {
    bills: visibleDocs.map((d) => d.data() as Bill),
    hasMore,
    lastDoc: visibleDocs.length > 0 ? visibleDocs[visibleDocs.length - 1] : null,
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type ReceiptFormat = "standard" | "80mm" | "58mm";

/**
 * Generates printable HTML for a bill PDF (used by expo-print on mobile and browser print on web).
 * Supports standard A4/Letter PDF as well as 80mm and 58mm thermal receipt layouts.
 */
export function buildBillHtml(
  bill: Bill,
  shopName: string,
  showPrices: boolean,
  format: ReceiptFormat = "standard"
): string {
  const dateText = new Date(bill.createdAt).toLocaleString();
  const isThermal = format === "80mm" || format === "58mm";
  const maxWidth =
    format === "58mm" ? "58mm" : format === "80mm" ? "80mm" : "680px";
  const padding = isThermal ? "8px" : "24px";
  const fontSize = format === "58mm" ? "11px" : format === "80mm" ? "12px" : "13px";

  const rowsHtml = bill.lines
    .map((line) => {
      const lineTotal = (line.price * line.quantity).toFixed(2);
      return `
        <tr>
          <td>${escapeHtml(line.name)}</td>
          <td class="num">${line.quantity}</td>
          ${
            showPrices
              ? `<td class="num">${line.price.toFixed(2)}</td>
                 <td class="num">${lineTotal}</td>`
              : ""
          }
        </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Bill #${bill.billNumber}</title>
    <style>
      ${isThermal ? `@page { size: ${maxWidth} auto; margin: 2mm; }` : ""}
      body { font-family: Arial, Helvetica, sans-serif; color: #111827; padding: ${padding}; max-width: ${maxWidth}; margin: 0 auto; font-size: ${fontSize}; }
      h1 { font-size: ${isThermal ? "15px" : "20px"}; margin: 0 0 4px 0; }
      .meta { font-size: ${isThermal ? "10px" : "12px"}; color: #4b5563; margin-bottom: 12px; }
      table { width: 100%; border-collapse: collapse; margin-top: 8px; }
      th, td { border-bottom: 1px solid #e5e7eb; padding: ${isThermal ? "4px 2px" : "8px 6px"}; font-size: ${fontSize}; text-align: left; }
      th { background: #f9fafb; font-weight: 600; }
      .num { text-align: right; font-variant-numeric: tabular-nums; }
      .total-row { margin-top: 12px; text-align: right; font-size: ${isThermal ? "14px" : "16px"}; font-weight: 700; }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(shopName)}</h1>
    <div class="meta">
      <div><strong>Bill #:</strong> ${bill.billNumber}</div>
      <div><strong>Date:</strong> ${escapeHtml(dateText)}</div>
      ${
        bill.customerName
          ? `<div><strong>Customer:</strong> ${escapeHtml(bill.customerName)}</div>`
          : ""
      }
    </div>
    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th class="num">Qty</th>
          ${
            showPrices
              ? `<th class="num">Price</th><th class="num">Subtotal</th>`
              : ""
          }
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
    ${
      showPrices
        ? `<div class="total-row">Total: ${bill.total.toFixed(2)}</div>`
        : ""
    }
  </body>
</html>`;
}

