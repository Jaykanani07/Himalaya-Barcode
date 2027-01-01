import { collection, doc, increment, writeBatch } from "firebase/firestore";
import type { FirebaseClients } from "./firebase";
import type { Product, StockHistory } from "./types";

export interface ChangeStockParams {
  workspaceId: string;
  product: Pick<Product, "id" | "name" | "stock">;
  userId: string;
  type: "add" | "remove";
  amount: number;
  allowNegativeStock: boolean;
  note?: string;
}

/**
 * Single Stock update module (Rule 5): applies atomic Firestore increment()
 * and writes a matching stockHistory entry in the exact same writeBatch.
 */
export async function changeStock(
  clients: FirebaseClients,
  params: ChangeStockParams
): Promise<StockHistory> {
  const { workspaceId, product, userId, type, amount, allowNegativeStock, note } =
    params;

  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
    throw new Error("INVALID_STOCK_AMOUNT");
  }

  const delta = type === "add" ? amount : -amount;
  const projectedAfter = product.stock + delta;

  if (!allowNegativeStock && projectedAfter < 0) {
    throw new Error("INSUFFICIENT_STOCK");
  }

  const now = new Date().toISOString();
  const productRef = doc(clients.db, "products", product.id);
  const historyRef = doc(collection(clients.db, "stockHistory"));

  const entry: StockHistory = {
    id: historyRef.id,
    workspaceId,
    productId: product.id,
    productName: product.name,
    userId,
    type,
    amount,
    stockBefore: product.stock,
    stockAfter: projectedAfter,
    ...(note?.trim() ? { note: note.trim() } : {}),
    createdAt: now,
  };

  const batch = writeBatch(clients.db);
  batch.update(productRef, {
    stock: increment(delta),
    lastHistoryId: historyRef.id,
    updatedAt: now,
  });
  batch.set(historyRef, entry);

  await batch.commit();
  return entry;
}

